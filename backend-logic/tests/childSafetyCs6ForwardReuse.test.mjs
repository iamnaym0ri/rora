// CS-6 item 4 (PS-SAFE-API-912; coordinator decision 31 Oct 2026): a Main DM forward of a released source the
// forwarder can see keeps its own object but is not scanned again. L1 reuses the source owner's (derived)
// clearance for the exact stored bytes; L2 reuses the source owner's completed screening answers (copied to the
// forwarder). Benign generated images and PDFs only; the matcher is a fake; nothing real is read or written.
import fs from "node:fs";
import crypto from "node:crypto";
import { describe, expect, test } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";

const files = await import("./helpers/benignMediaFiles.mjs");
const { createKnownContentStage, __setKnownContentStageForTests, CLEARANCE_MAX_AGE_SECONDS } = await import("../mediaArch/knownContent/admissionStage.js");
const { createKnownContentHealth } = await import("../mediaArch/knownContent/health.js");
const { MATCH_STATUS } = await import("../mediaArch/knownContent/contract.js");
const { stageMediaUpload } = await import("../shared/stagedMediaUpload.js");
const { verifiedForwardSource, copySourceScreening, SCREENING_REUSE_TTL_SECONDS } = await import("../shared/forwardVerdictReuse.js");

const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const { publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
const ENV = { RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: publicKey.export({ type: "spki", format: "pem" }), RORA_CHILD_SAFETY_ALERT_EMAIL: "owner@example.invalid" };
const quiet = { warn() {}, error() {}, info() {} };
const EMPTY_PENDING = Object.freeze({ list: async () => ({ data: [], error: null }), download: async () => ({ data: null, error: { message: "absent" } }) });
const SOURCE = 7, FORWARDER = 8;

/** Migration 16's three functions in memory (proved on Postgres in childSafetyCs6VerdictCache.pgproof.mjs). */
function cacheDb({ prior = new Set(), clock = () => Date.now() } = {}) {
  const clearances = new Map();
  const calls = [];
  return {
    calls, clearances,
    // Review R3-A: reuse needs the evidence bucket's pending folder readable; here it holds no outstanding record.
    storage: { getBucket: async () => ({ data: { public: false }, error: null }), from: () => EMPTY_PENDING },
    async rpc(name, args) {
      calls.push([name, args]);
      if (name === "known_content_evidence_store_ready_v1") return { data: true, error: null };
      if (name === "known_content_prior_match_v1") return { data: prior.has(args.p_sha256), error: null };
      if (name === "known_content_clearances_v1") {
        const age = Math.min(args.p_max_age_seconds, 7 * 24 * 3600);
        return { data: args.p_sha256s.filter((d) => {
          const at = clearances.get(`${args.p_owner}|${args.p_matchers}|${d}`);
          return at != null && clock() - at < age * 1000 && !prior.has(d);
        }), error: null };
      }
      if (name === "record_known_content_clearances_v1") {
        for (const d of args.p_sha256s) clearances.set(`${args.p_owner}|${args.p_matchers}|${d}`, clock());
        return { data: args.p_sha256s.length, error: null };
      }
      return { data: null, error: { message: `unexpected ${name}` } };
    },
  };
}
function stage(db, { env = ENV } = {}) {
  const asked = [], matches = [];
  const matcher = { id: "arachnid_shield", enabled: true, match: async (bytes) => { asked.push(sha(bytes)); return { status: MATCH_STATUS.NO_MATCH, provider: "arachnid_shield", matchRef: null }; } };
  const s = createKnownContentStage({ env, db, log: quiet, registry: { enabled: [matcher], all: [matcher], describe: () => [] },
    handleMatch: async (args) => { matches.push(args); }, health: createKnownContentHealth({ env: ENV, send: async () => ({ sent: true }) }) });
  return { stage: s, asked, matches };
}
// A benign generated gradient with seeded noise: a JPEG the safe decoder can't reproduce byte for byte (a flat
// square is a fixed point of decode and re-encode, so it can't tell a copy from a second decode).
async function texture(seed, size = 96) {
  const { default: sharp } = await import("sharp");
  const raw = Buffer.alloc(size * size * 3);
  let x = seed >>> 0;
  for (let i = 0; i < raw.length; i++) { x = (x * 1664525 + 1013904223) >>> 0; raw[i] = ((i % (size * 3)) + (x >>> 24)) & 255; }
  return sharp(raw, { raw: { width: size, height: size, channels: 3 } }).jpeg({ quality: 90 }).toBuffer();
}
const clearedKey = (db, owner, digest) => [...db.clearances.keys()].some((k) => k.startsWith(`${owner}|`) && k.endsWith(`|${digest}`));

describe("L1: the stage reuses the source owner's clearance for a proven forward copy", () => {
  test("a hit asks no matcher and records nothing for the forwarder; a miss is checked and remembered for the forwarder", async () => {
    const db = cacheDb();
    const t = stage(db);
    const img = await files.square({ r: 30, g: 140, b: 90 });
    await t.stage.recordDerivedClearance({ ownerId: SOURCE, sha256: sha(img) });
    const out = await t.stage.admit({ bytes: img, mime: "image/jpeg", mediaClass: "image", uploaderUserId: FORWARDER, reuseFrom: { ownerId: SOURCE } });
    expect(out).toMatchObject({ scanned: true, reused: 1, reusedFrom: "released_source" });
    expect(out.fresh).toBeUndefined();
    expect(t.asked).toEqual([]);
    expect(clearedKey(db, FORWARDER, sha(img))).toBe(false);
    const other = await files.square({ r: 31, g: 141, b: 91 });
    const miss = await t.stage.admit({ bytes: other, mime: "image/jpeg", mediaClass: "image", uploaderUserId: FORWARDER, reuseFrom: { ownerId: SOURCE } });
    expect(miss).toMatchObject({ scanned: true, fresh: true });
    expect(t.asked).toEqual([sha(other)]);
    expect(clearedKey(db, FORWARDER, sha(other))).toBe(true);
  });

  test("the clearance window, a prior match and readiness all come first", async () => {
    let now = Date.now();
    const prior = new Set();
    const db = cacheDb({ prior, clock: () => now });
    const t = stage(db);
    const img = await files.square({ r: 50, g: 60, b: 70 });
    await t.stage.recordDerivedClearance({ ownerId: SOURCE, sha256: sha(img) });
    now += (CLEARANCE_MAX_AGE_SECONDS + 1) * 1000;
    await t.stage.admit({ bytes: img, mime: "image/jpeg", mediaClass: "image", uploaderUserId: FORWARDER, reuseFrom: { ownerId: SOURCE } });
    expect(t.asked).toEqual([sha(img)], "past the window the forward is checked against today's lists");
    prior.add(sha(img));
    await expect(t.stage.admit({ bytes: img, mime: "image/jpeg", mediaClass: "image", uploaderUserId: FORWARDER, reuseFrom: { ownerId: SOURCE } }))
      .rejects.toMatchObject({ code: "invalid_media_bytes", knownContent: "blocked" });
    expect(t.matches).toHaveLength(1);
    expect(t.matches[0]).toMatchObject({ uploaderUserId: FORWARDER, context: { priorMatch: true } });
    const held = stage(cacheDb(), { env: { ...ENV, RORA_CHILD_SAFETY_ALERT_EMAIL: "" } });
    await expect(held.stage.admit({ bytes: img, mime: "image/jpeg", mediaClass: "image", uploaderUserId: FORWARDER, reuseFrom: { ownerId: SOURCE } }))
      .rejects.toMatchObject({ code: "media_upload_transient", knownContent: "held" });
  });

  test("only a single image: a PDF forward is checked with its parts as today; a malformed derived digest is ignored", async () => {
    const db = cacheDb();
    const t = stage(db);
    const pdf = await files.pdf({ drawn: { r: 20, g: 160, b: 60 } });
    await t.stage.recordDerivedClearance({ ownerId: SOURCE, sha256: sha(pdf) });
    await t.stage.admit({ bytes: pdf, mime: "application/pdf", mediaClass: "pdf", uploaderUserId: FORWARDER, reuseFrom: { ownerId: SOURCE } });
    expect(t.asked.length).toBeGreaterThanOrEqual(1);
    const before = db.clearances.size;
    await t.stage.recordDerivedClearance({ ownerId: SOURCE, sha256: "not-a-digest" });
    expect(db.clearances.size).toBe(before);
  }, 60_000);
});

/** An in-memory Supabase client for stageMediaUpload: the stage RPCs and storage. */
function storageClient() {
  const calls = [], stages = new Map(), objects = new Map();
  let n = 0;
  return {
    calls, stages, objects,
    async rpc(name, args) {
      calls.push([name, args]);
      if (name === "reserve_media_upload_v1") {
        const row = { id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`, request_key: args.p_request_key, object_key: args.p_key, object_id: crypto.randomUUID(),
          bucket: args.p_bucket, status: "reserved", sha256: args.p_sha256, owner_user_id: args.p_owner };
        stages.set(row.id, row);
        return { data: row, error: null };
      }
      if (name === "finish_media_upload_v1") { stages.get(args.p_id).status = "stored"; return { data: null, error: null }; }
      return { data: null, error: null };
    },
    storage: {
      getBucket: async () => ({ data: { public: false }, error: null }),
      from: (bucket) => ({ async upload(key, bytes) { objects.set(key, Buffer.from(bytes)); calls.push(["upload", { bucket, key }]); return { error: null }; } }),
    },
  };
}
const upload = (client, bytes, ownerId, extra = {}) => stageMediaUpload({ file: { buffer: bytes, originalname: "a.jpg", mimetype: "image/jpeg" },
  bucket: "rora-media", folder: `main/messages/1/${ownerId}`, ownerId, ...extra }, client);

describe("staging: the derived clearance and the unchanged forward copy", () => {
  test("an upload checked now records a clearance for its stored (decoded) bytes; a forward of those bytes is stored unchanged and asks no matcher", async () => {
    const db = cacheDb();
    const t = stage(db);
    __setKnownContentStageForTests(t.stage);
    try {
      const original = await texture(11);
      const client = storageClient();
      const first = await upload(client, original, SOURCE);
      expect(first.sha256).not.toBe(sha(original), "the safe decoder re-encodes the image");
      expect(clearedKey(db, SOURCE, sha(original))).toBe(true);
      expect(clearedKey(db, SOURCE, first.sha256)).toBe(true, "the derived clearance for the stored bytes");
      const stored = client.objects.get(first.objectKey);
      expect(t.asked).toEqual([sha(original)]);
      const forward = await upload(client, stored, FORWARDER, { forwardCopy: { sourceOwnerId: SOURCE, sha256: sha(stored) } });
      expect(t.asked).toHaveLength(1, "no matcher call for the forward");
      expect(forward.sha256).toBe(first.sha256);
      expect(client.objects.get(forward.objectKey).equals(stored)).toBe(true, "stored unchanged (no second decode)");
      expect(clearedKey(db, FORWARDER, forward.sha256)).toBe(false, "the forwarder gets no clearance it didn't earn");
      // Control: the same stored bytes WITHOUT the proof are decoded again and come out different.
      const plain = await upload(storageClient(), stored, 9);
      expect(plain.sha256).not.toBe(sha(stored));
    } finally { __setKnownContentStageForTests(null); }
  });

  test("a forwardCopy whose digest doesn't match the bytes takes the ordinary path (decoded and checked)", async () => {
    const db = cacheDb();
    const t = stage(db);
    __setKnownContentStageForTests(t.stage);
    try {
      const bytes = await files.square({ r: 10, g: 220, b: 10 }, 96);
      await t.stage.recordDerivedClearance({ ownerId: SOURCE, sha256: sha(bytes) });
      const client = storageClient();
      const out = await upload(client, bytes, FORWARDER, { forwardCopy: { sourceOwnerId: SOURCE, sha256: "f".repeat(64) } });
      expect(t.asked).toEqual([sha(bytes)]);
      expect(out.sha256).not.toBe(sha(bytes));
    } finally { __setKnownContentStageForTests(null); }
  });

  test("a same-owner cache hit is not a fresh check: no derived clearance is recorded from it", async () => {
    const db = cacheDb();
    const t = stage(db);
    __setKnownContentStageForTests(t.stage);
    try {
      const bytes = await files.square({ r: 90, g: 90, b: 200 }, 96);
      const client = storageClient();
      const first = await upload(client, bytes, SOURCE);
      db.clearances.delete([...db.clearances.keys()].find((k) => k.endsWith(`|${first.sha256}`)));
      await upload(client, bytes, SOURCE);
      expect(t.asked).toHaveLength(1);
      expect(clearedKey(db, SOURCE, first.sha256)).toBe(false);
    } finally { __setKnownContentStageForTests(null); }
  });
});

/** media_upload_stages and media_screening_results through a PostgREST-shaped fake. */
function tableDb({ stages = [], screening = [], fail = new Set() } = {}) {
  const writes = [];
  const from = (name) => {
    const filters = [];
    let upsert = null;
    const rows = () => (name === "media_upload_stages" ? stages : screening).filter((r) => filters.every((f) => f(r)));
    const q = {
      select() { return q; },
      eq(c, v) { filters.push((r) => String(r[c]) === String(v)); return q; },
      in(c, vs) { filters.push((r) => vs.map(String).includes(String(r[c]))); return q; },
      gte(c, v) { filters.push((r) => String(r[c]) >= String(v)); return q; },
      async maybeSingle() { return fail.has(name) ? { data: null, error: { code: "08006" } } : { data: rows()[0] || null, error: null }; },
      upsert(list, opts) { upsert = { list, opts }; return q; },
      then(resolve, reject) {
        if (fail.has(name)) return Promise.resolve({ data: null, error: { code: "08006" } }).then(resolve, reject);
        if (upsert) { writes.push(upsert); return Promise.resolve({ data: null, error: null }).then(resolve, reject); }
        return Promise.resolve({ data: rows(), error: null }).then(resolve, reject);
      },
    };
    return q;
  };
  return { from, writes };
}

describe("the forward helpers", () => {
  test("verifiedForwardSource: only the source sender's published stored image with exactly these bytes", async () => {
    const img = await files.square({ r: 5, g: 6, b: 7 });
    const row = { bucket: "rora-media", object_key: "main/messages/1/7/a.jpg", owner_user_id: SOURCE, sha256: sha(img), status: "published" };
    const ask = (over = {}, rowOver = {}, opts = {}) => verifiedForwardSource({ bucket: "rora-media", objectKey: row.object_key, sourceUserId: SOURCE, bytes: img, mime: "image/jpeg", ...over },
      { db: tableDb({ stages: [{ ...row, ...rowOver }], ...opts }) });
    expect(await ask()).toEqual({ sourceOwnerId: SOURCE, sha256: sha(img) });
    expect(await ask({}, { owner_user_id: 99 })).toBeNull();
    expect(await ask({}, { sha256: "e".repeat(64) })).toBeNull();
    expect(await ask({}, { status: "stored" })).toBeNull();
    expect(await ask({ objectKey: "main/messages/1/7/other.jpg" })).toBeNull();
    expect(await ask({ mime: "application/pdf", bytes: await files.pdf({ drawn: { r: 1, g: 1, b: 1 } }) })).toBeNull();
    expect(await ask({}, {}, { fail: new Set(["media_upload_stages"]) })).toBeNull();
  });

  test("copySourceScreening: completed answers inside the reuse window, owner swapped, completion time kept, never overwriting", async () => {
    const now = Date.parse("2026-10-31T00:00:00Z");
    const d = "a".repeat(64);
    const base = { sha256: d, provider: "google_vision", model: "safe_search", rendition_version: "r1", status: "completed", signals: { adult: "VERY_UNLIKELY" }, coverage: null, submitted_at: "2026-10-20T00:00:00Z" };
    const screening = [
      { ...base, capability: "suitability.image", owner_user_id: SOURCE, completed_at: "2026-10-20T00:00:01Z" },
      { ...base, capability: "child_safety.known_image", owner_user_id: SOURCE, completed_at: "2026-09-01T00:00:00Z" },
      { ...base, capability: "suitability.image", owner_user_id: 55, completed_at: "2026-10-20T00:00:01Z" },
    ];
    const db = tableDb({ screening });
    expect(await copySourceScreening({ sourceOwnerId: SOURCE, forwarderId: FORWARDER, sha256s: [d] }, { db, now: () => now, log: quiet })).toBe(1);
    expect(db.writes).toHaveLength(1);
    expect(db.writes[0].opts).toEqual({ onConflict: "sha256,capability,provider,model,rendition_version,owner_user_id", ignoreDuplicates: true });
    expect(db.writes[0].list).toEqual([{ ...base, capability: "suitability.image", owner_user_id: FORWARDER, completed_at: "2026-10-20T00:00:01Z", error: null }]);
    expect(SCREENING_REUSE_TTL_SECONDS).toBe(30 * 24 * 3600);
    expect(await copySourceScreening({ sourceOwnerId: SOURCE, forwarderId: SOURCE, sha256s: [d] }, { db, now: () => now, log: quiet })).toBe(0);
    expect(await copySourceScreening({ sourceOwnerId: SOURCE, forwarderId: FORWARDER, sha256s: ["x"] }, { db, now: () => now, log: quiet })).toBe(0);
    expect(await copySourceScreening({ sourceOwnerId: SOURCE, forwarderId: FORWARDER, sha256s: [d] }, { db: tableDb({ fail: new Set(["media_screening_results"]) }), now: () => now, log: quiet })).toBe(0);
  });
});

describe("wiring (source)", () => {
  const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  test("the forward proves the source, then copies L2 answers before the forward is written", () => {
    const messaging = read("roraArch/services/messagingService.js");
    expect(messaging).toMatch(/async function restageForwardAttachment[\s\S]{0,2500}verifiedForwardSource\([\s\S]{0,600}forwardCopy/);
    expect(messaging).toMatch(/copySourceScreening\(\{ sourceOwnerId: Number\(source\.senderId\), forwarderId: userId[\s\S]{0,900}messagingModel\.addMessage\(/);
  });
  test("forwardCopy is set only by the Main DM forward (no request field reaches it)", () => {
    const allowed = new Set(["roraArch/services/messagingService.js", "shared/mediaUpload.js", "shared/stagedMediaUpload.js"]);
    const walk = (dir) => fs.readdirSync(new URL(`../${dir}`, import.meta.url), { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? (["node_modules", "tests", "priv-portal-dist", "uploads"].includes(e.name) ? [] : walk(`${dir}/${e.name}`)) : e.name.endsWith(".js") ? [`${dir}/${e.name}`] : []);
    const users = ["roraArch", "shared", "verseArch", "mediaArch", "moderationArch"].flatMap(walk).filter((f) => /forwardCopy/.test(read(f)));
    expect(users.sort()).toEqual([...allowed].sort());
  });
});
