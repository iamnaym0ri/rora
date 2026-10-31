// Review R3-A / R3-B (iMac #1517, PS-SAFE-API-912 / PS-SAFE-API-906): the known-match fence and the stage's reuse
// rule, on fakes. The real SQL, handler, stage and recovery are proved in childSafetyR3Fence.pgproof.mjs.
// Benign generated images only; the matcher is a fake.
import { describe, expect, test } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";

const files = await import("./helpers/benignMediaFiles.mjs");
const { createMatchFence, digestsOfMatchRecord, FENCE_MAX_RECORDS } = await import("../mediaArch/knownContent/matchFence.js");
const { createKnownContentStage } = await import("../mediaArch/knownContent/admissionStage.js");
const { createKnownContentHealth } = await import("../mediaArch/knownContent/health.js");
const { MATCH_STATUS } = await import("../mediaArch/knownContent/contract.js");

const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const D = (n) => n.toString(16).padStart(64, "0");
const { publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
const ENV = { RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: publicKey.export({ type: "spki", format: "pem" }), RORA_CHILD_SAFETY_ALERT_EMAIL: "owner@example.invalid" };
const quiet = { warn() {}, error() {}, info() {} };
const tmp = () => fs.mkdtemp(path.join(os.tmpdir(), "r3-fence-unit-"));
const record = (contentSha256, matchedSha256s = [], vendorTest = false) => ({ v: 1, vendorTest, operation: { p_match: { vendorTest }, p_evidence: { contentSha256, matchedSha256s } } });

/** A Storage double for the evidence bucket's pending folder. */
function bucketWith(records = {}, { listError = false, downloadError = false, many = false } = {}) {
  return { storage: { from: () => ({
    list: async () => (listError ? { data: null, error: { message: "down" } }
      : { data: many ? Array.from({ length: FENCE_MAX_RECORDS }, (_, i) => ({ name: `${i}.record.json` })) : Object.keys(records).map((name) => ({ name })), error: null }),
    download: async (key) => {
      const name = key.split("/").pop();
      if (downloadError || !(name in records)) return { data: null, error: { message: "not found" } };
      return { data: new Blob([typeof records[name] === "string" ? records[name] : JSON.stringify(records[name])]), error: null };
    },
  }) } };
}

describe("the fence: what a stored match record names", () => {
  test("the whole upload and every matched part, valid digests only; a vendor test record names nothing; no operation is unreadable", () => {
    expect(digestsOfMatchRecord(record(D(1), [D(2), D(3), "nope"]))).toEqual([D(1), D(2), D(3)]);
    expect(digestsOfMatchRecord(record(D(1), [D(2)], true))).toEqual([]);
    expect(digestsOfMatchRecord({ v: 1 })).toBeNull();
  });
});

describe("the fence: refresh is true only when every outstanding record was read", () => {
  test("bucket records and spool records join it; an empty folder and an absent spool are none outstanding", async () => {
    const spool = await tmp();
    await fs.writeFile(path.join(spool, "s1.record.json"), JSON.stringify(record(D(7), [D(8)])));
    const fence = createMatchFence({ db: bucketWith({ "b1.record.json": record(D(4), [D(5)]), "t.record.json": record(D(6), [], true) }), spoolDir: spool });
    expect(await fence.refresh()).toBe(true);
    for (const d of [D(4), D(5), D(7), D(8)]) expect(fence.has(d)).toBe(true);
    expect(fence.has(D(6))).toBe(false);
    expect(await createMatchFence({ db: bucketWith({}), spoolDir: path.join(spool, "absent") }).refresh()).toBe(true);
  });

  test("fails closed: a listing error, a full listing, an unreadable or malformed record, an unreadable spool, no Storage at all, or a saturated fence", async () => {
    const spool = await tmp();
    const none = path.join(spool, "absent");
    expect(await createMatchFence({ db: bucketWith({}, { listError: true }), spoolDir: none }).refresh()).toBe(false);
    expect(await createMatchFence({ db: bucketWith({}, { many: true }), spoolDir: none }).refresh()).toBe(false);
    expect(await createMatchFence({ db: bucketWith({ "x.record.json": record(D(1)) }, { downloadError: true }), spoolDir: none }).refresh()).toBe(false);
    expect(await createMatchFence({ db: bucketWith({ "x.record.json": "{not json" }), spoolDir: none }).refresh()).toBe(false);
    expect(await createMatchFence({ db: bucketWith({ "x.record.json": { v: 1 } }), spoolDir: none }).refresh()).toBe(false);
    const notDir = path.join(spool, "file");
    await fs.writeFile(notDir, "x");
    expect(await createMatchFence({ db: bucketWith({}), spoolDir: notDir }).refresh()).toBe(false);
    expect(await createMatchFence({ db: {}, spoolDir: none }).refresh()).toBe(false);
    const small = createMatchFence({ db: bucketWith({}), spoolDir: none, maxDigests: 2 });
    small.add([D(1), D(2), D(3)]);
    expect(small.saturated).toBe(true);
    expect(await small.refresh()).toBe(false);
  });

  test("a record that failed to read is read again next time (never remembered as read)", async () => {
    const records = { "x.record.json": record(D(9)) };
    let broken = true;
    const db = { storage: { from: () => ({ ...bucketWith(records).storage.from(), download: async (key) => (broken ? { data: null, error: { message: "down" } } : bucketWith(records).storage.from().download(key)) }) } };
    const fence = createMatchFence({ db, spoolDir: path.join(await tmp(), "absent") });
    expect(await fence.refresh()).toBe(false);
    broken = false;
    expect(await fence.refresh()).toBe(true);
    expect(fence.has(D(9))).toBe(true);
  });
});

/** Migration 16's functions in memory, plus an evidence-bucket pending folder. */
function cacheDb({ pending = {} } = {}) {
  const clearances = new Set();
  return {
    clearances,
    storage: { getBucket: async () => ({ data: { public: false }, error: null }), from: () => bucketWith(pending).storage.from() },
    async rpc(name, args) {
      if (name === "known_content_evidence_store_ready_v1") return { data: true, error: null };
      if (name === "known_content_prior_matches_v1" || name === "known_content_prior_match_v1") {
        return name === "known_content_prior_match_v1" ? { data: false, error: null } : { data: [], error: null };
      }
      if (name === "known_content_clearances_v1") return { data: args.p_sha256s.filter((d) => clearances.has(`${args.p_owner}|${d}`)), error: null };
      if (name === "record_known_content_clearances_v1") { for (const d of args.p_sha256s) clearances.add(`${args.p_owner}|${d}`); return { data: args.p_sha256s.length, error: null }; }
      return { data: null, error: { message: `unexpected ${name}` } };
    },
  };
}
function stageOn(db, { answer = () => MATCH_STATUS.NO_MATCH, parts = [] } = {}) {
  const asked = [], handled = [];
  const enabled = [{ id: "arachnid_shield", enabled: true, match: async (bytes) => { asked.push(sha(bytes)); const s = answer(bytes);
    return { status: s, provider: "arachnid_shield", matchRef: s === MATCH_STATUS.MATCH ? { classification: "fixture", test: answer.test?.(bytes) === true } : null }; } }];
  const stage = createKnownContentStage({ env: ENV, db, log: quiet, registry: { enabled, all: enabled, describe: () => [] },
    handleMatch: async (args) => { handled.push(args); }, health: createKnownContentHealth({ env: ENV, send: async () => ({ sent: true }) }),
    extractParts: async () => ({ outcome: "parts", parts: parts.map((bytes, index) => ({ bytes, mime: "image/jpeg", kind: "pdf_image", index })) }) });
  return { stage, asked, handled };
}
const img = (bytes, owner = 7, extra = {}) => ({ bytes, mime: "image/jpeg", mediaClass: "image", uploaderUserId: owner, ...extra });
const isBlocked = (e) => e.code === "invalid_media_bytes" && e.knownContent === "blocked";

describe("the stage: no clearance is reused unless every known match is visible", () => {
  test("a failed prior-match lookup means scan, even when the clearance lookup answers", async () => {
    const db = cacheDb();
    const square = await files.square({ r: 9, g: 99, b: 199 });
    await stageOn(db).stage.admit(img(square));
    const t = stageOn({ ...db, rpc: async (n, a) => (n.startsWith("known_content_prior_match") ? { data: null, error: { code: "57014" } } : db.rpc(n, a)) });
    const out = await t.stage.admit(img(square));
    expect(t.asked).toEqual([sha(square)]);
    expect(out.reused).toBeUndefined();
  });

  test("a pending record in the bucket naming these bytes makes the upload a known match (blocked unasked, handled), for the owner and for a forward", async () => {
    const square = await files.square({ r: 199, g: 9, b: 99 });
    const db = cacheDb();
    await stageOn(db).stage.admit(img(square));
    const fenced = cacheDb({ pending: { "e.record.json": record(D(1), [sha(square)]) } });
    for (const c of db.clearances) fenced.clearances.add(c);
    const t = stageOn(fenced);
    await expect(t.stage.admit(img(square))).rejects.toSatisfy(isBlocked);
    await expect(t.stage.admit(img(square, 8, { reuseFrom: { ownerId: 7 } }))).rejects.toSatisfy(isBlocked);
    expect(t.asked).toEqual([]);
    expect(t.handled.map((h) => h.context.priorMatch)).toEqual([true, true]);
  });

  test("R3-B: every match in the completed batch is passed on and fenced; vendor test parts are not; the lead is the first real match", async () => {
    const a = await files.square({ r: 1, g: 2, b: 250 }), b = await files.square({ r: 250, g: 2, b: 1 }), c = await files.square({ r: 2, g: 250, b: 1 });
    const answer = (bytes) => ([a, b, c].some((x) => x.equals(bytes)) ? MATCH_STATUS.MATCH : MATCH_STATUS.NO_MATCH);
    answer.test = (bytes) => a.equals(bytes);
    const db = cacheDb();
    const t = stageOn(db, { answer, parts: [a, b, c] });
    await expect(t.stage.admit({ bytes: Buffer.from("%PDF-1.7\n%benign\n%%EOF"), mime: "application/pdf", mediaClass: "pdf", uploaderUserId: 7 })).rejects.toSatisfy(isBlocked);
    expect(t.handled).toHaveLength(1);
    expect(t.handled[0].matchedSha256s.slice().sort()).toEqual([sha(b), sha(c)].sort());
    expect(t.handled[0].context.part.index).toBe(1);
    expect(t.handled[0].matches.map((m) => m.matchRef.test)).toEqual([false, true, false]);
    // In this process: b and c are known at once; a (vendor test) is scanned as any other bytes.
    await expect(t.stage.admit(img(b, 9))).rejects.toSatisfy(isBlocked);
    await expect(t.stage.admit(img(c, 9))).rejects.toSatisfy(isBlocked);
    const before = t.asked.length;
    await expect(t.stage.admit(img(a, 9))).rejects.toSatisfy(isBlocked); // still a vendor-test match from the matcher
    expect(t.asked.length).toBe(before + 1);
  });
});
