// CS-6 item 3 (PS-SAFE-API-912): pipeline L1 remembers verdicts by the server's sha256 of the exact bytes
// (migration PLATFORM_SWEEP 16). Benign generated images and PDFs only; the matcher is a fake.
import { describe, expect, test } from "vitest";
import crypto from "node:crypto";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";

const files = await import("./helpers/benignMediaFiles.mjs");
const { createKnownContentStage, CLEARANCE_MAX_AGE_SECONDS } = await import("../mediaArch/knownContent/admissionStage.js");
const { createKnownContentHealth } = await import("../mediaArch/knownContent/health.js");
const { MATCH_STATUS } = await import("../mediaArch/knownContent/contract.js");

const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const { publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
const ENV = { RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: publicKey.export({ type: "spki", format: "pem" }), RORA_CHILD_SAFETY_ALERT_EMAIL: "owner@example.invalid" };
const quiet = { warn() {}, error() {}, info() {} };
const EMPTY_PENDING = Object.freeze({ list: async () => ({ data: [], error: null }), download: async () => ({ data: null, error: { message: "absent" } }) });

/** The three migration-16 functions, modelled in memory (the SQL is proved in childSafetyCs6VerdictCache.pgproof.mjs). */
function cacheDb({ prior = new Set(), failing = new Set(), clock = () => Date.now() } = {}) {
  const clearances = new Map(); // `${owner}|${matchers}|${sha}` -> time
  const calls = [];
  return {
    calls, clearances,
    // Review R3-A: reuse needs the evidence bucket's pending folder readable; here it holds no outstanding record.
    storage: { getBucket: async () => ({ data: { public: false }, error: null }), from: () => EMPTY_PENDING },
    async rpc(name, args) {
      calls.push([name, args]);
      if (failing.has(name)) return { data: null, error: { code: "PGRST202", message: "missing" } };
      if (name === "known_content_evidence_store_ready_v1") return { data: true, error: null };
      if (name === "known_content_prior_match_v1") return { data: prior.has(args.p_sha256), error: null };
      if (name === "known_content_clearances_v1") {
        const out = args.p_sha256s.filter((d) => {
          const at = clearances.get(`${args.p_owner}|${args.p_matchers}|${d}`);
          return at != null && clock() - at < args.p_max_age_seconds * 1000 && !prior.has(d);
        });
        return { data: out, error: null };
      }
      if (name === "record_known_content_clearances_v1") {
        for (const d of args.p_sha256s) clearances.set(`${args.p_owner}|${args.p_matchers}|${d}`, clock());
        return { data: args.p_sha256s.length, error: null };
      }
      return { data: null, error: { message: `unexpected ${name}` } };
    },
  };
}
function stage(db, { answer = () => MATCH_STATUS.NO_MATCH, matchers = ["arachnid_shield"] } = {}) {
  const calls = [], matches = [];
  const enabled = matchers.map((id) => ({ id, enabled: true, match: async (bytes) => { calls.push(sha(bytes)); return { status: answer(bytes), provider: id, matchRef: answer(bytes) === MATCH_STATUS.MATCH ? { classification: "fixture" } : null, ...(answer(bytes) === MATCH_STATUS.ERROR ? { reason: "http_503" } : {}) }; } }));
  const s = createKnownContentStage({ env: ENV, db, log: quiet, registry: { enabled, all: enabled, describe: () => [] },
    handleMatch: async (args) => { matches.push(args); }, health: createKnownContentHealth({ env: ENV, send: async () => ({ sent: true }) }) });
  return { stage: s, calls, matches };
}
const admit = (s, bytes, owner = 7, mime = "image/jpeg", mediaClass = "image") => s.admit({ bytes, mime, mediaClass, uploaderUserId: owner, context: { folder: "main/messages" } });
const isBlocked = (e) => e.code === "invalid_media_bytes" && e.knownContent === "blocked";
const isHeld = (e) => e.code === "media_upload_transient" && e.knownContent === "held";

describe("same owner, same bytes, same matchers: the clearance is reused", () => {
  test("a repeat upload asks no matcher; another owner, another matcher set or an old clearance is scanned", async () => {
    let now = Date.now();
    const db = cacheDb({ clock: () => now });
    const t = stage(db);
    const img = await files.square({ r: 10, g: 200, b: 30 });
    await admit(t.stage, img);
    expect(t.calls).toEqual([sha(img)]);
    const again = await admit(t.stage, img);
    expect(t.calls).toHaveLength(1);
    expect(again).toMatchObject({ scanned: true, reused: 1 });
    await admit(t.stage, img, 8);
    expect(t.calls).toHaveLength(2);
    const t2 = stage(db, { matchers: ["arachnid_shield", "photodna"] });
    await admit(t2.stage, img);
    expect(t2.calls).toHaveLength(2, "a new matcher set reuses nothing");
    now += (CLEARANCE_MAX_AGE_SECONDS + 1) * 1000;
    await admit(t.stage, img);
    expect(t.calls).toHaveLength(3);
  });

  test("a PDF upload again: no matcher call, and its parts still go back for L2", async () => {
    const db = cacheDb();
    const t = stage(db);
    const pdf = await files.pdf({ drawn: { r: 20, g: 160, b: 60 }, pages: 2 });
    const first = await admit(t.stage, pdf, 7, "application/pdf", "pdf");
    const scanned = t.calls.length;
    expect(scanned).toBeGreaterThanOrEqual(3);
    const second = await admit(t.stage, pdf, 7, "application/pdf", "pdf");
    expect(t.calls).toHaveLength(scanned);
    expect(second.scanParts.map((p) => sha(p.bytes))).toEqual(first.scanParts.map((p) => sha(p.bytes)));
  }, 60_000);
});

describe("a known match is blocked at once and still handled", () => {
  test("bytes already sealed as a match: no matcher is asked, match handling runs for this upload, the generic refusal", async () => {
    const img = await files.square({ r: 1, g: 2, b: 3 });
    const db = cacheDb({ prior: new Set([sha(img)]) });
    const t = stage(db);
    await expect(admit(t.stage, img, 9)).rejects.toSatisfy(isBlocked);
    expect(t.calls).toEqual([]);
    expect(t.matches).toHaveLength(1);
    expect(t.matches[0]).toMatchObject({ uploaderUserId: 9, context: { priorMatch: true }, matches: [{ provider: "rora_prior_match" }] });
    expect(t.matches[0].bytes.equals(img)).toBe(true);
  });

  test("a clearance never outlives a match: the same bytes matched since are refused, and a match records no clearance", async () => {
    const img = await files.square({ r: 4, g: 5, b: 6 });
    const prior = new Set();
    const db = cacheDb({ prior });
    const t = stage(db);
    await admit(t.stage, img);
    prior.add(sha(img));
    await expect(admit(t.stage, img)).rejects.toSatisfy(isBlocked);
    const marked = await files.square({ r: 230, g: 20, b: 230 });
    const t2 = stage(cacheDb(), { answer: (b) => (sha(b) === sha(marked) ? MATCH_STATUS.MATCH : MATCH_STATUS.NO_MATCH) });
    await expect(admit(t2.stage, marked)).rejects.toSatisfy(isBlocked);
  });
});

describe("the cache can only skip work, never a check that has not passed", () => {
  test("an error or hold records no clearance; the next upload is scanned again", async () => {
    let down = true;
    const db = cacheDb();
    const t = stage(db, { answer: () => (down ? MATCH_STATUS.ERROR : MATCH_STATUS.NO_MATCH) });
    const img = await files.square({ r: 7, g: 8, b: 9 });
    await expect(admit(t.stage, img)).rejects.toSatisfy(isHeld);
    expect(db.clearances.size).toBe(0);
    down = false;
    await admit(t.stage, img);
    expect(t.calls).toHaveLength(2);
  });

  test("failing cache calls mean scan: prior-match, clearance and record failures change nothing but the work done", async () => {
    const db = cacheDb({ failing: new Set(["known_content_prior_match_v1", "known_content_clearances_v1", "record_known_content_clearances_v1"]) });
    const t = stage(db);
    const img = await files.square({ r: 11, g: 12, b: 13 });
    await admit(t.stage, img);
    await admit(t.stage, img);
    expect(t.calls).toHaveLength(2);
  });

  test("a cached clearance never bypasses readiness: with the alert route unset, the upload is held and nothing is read", async () => {
    const db = cacheDb();
    const enabled = [{ id: "arachnid_shield", enabled: true, match: async () => ({ status: MATCH_STATUS.NO_MATCH, provider: "arachnid_shield", matchRef: null }) }];
    const s = createKnownContentStage({ env: { ...ENV, RORA_CHILD_SAFETY_ALERT_EMAIL: "" }, db, log: quiet, registry: { enabled, all: enabled, describe: () => [] },
      handleMatch: async () => {}, health: createKnownContentHealth({ env: ENV, send: async () => ({ sent: true }) }) });
    await expect(s.admit({ bytes: await files.square({ r: 1, g: 1, b: 1 }), mime: "image/jpeg", mediaClass: "image", uploaderUserId: 7 })).rejects.toSatisfy(isHeld);
    expect(db.calls.filter(([n]) => n.startsWith("known_content_"))).toEqual([]);
  });
});
