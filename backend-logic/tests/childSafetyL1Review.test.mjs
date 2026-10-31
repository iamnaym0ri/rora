// CHILD-SAFETY-L1, the iMac review of 9f0b33fa (PS-SAFE-API-709 to 712), on
// mocks: original bytes are scanned and preserved before any transform; the
// evidence write is exactly-once under a lost response; a failed or ambiguous
// database step is recovered from the durable record (also after a restart and
// from the local spool); owner alerts are durable and truthful. The real SQL of
// the recovery functions is proven in tests/childSafetyL1Evidence.pgproof.mjs.
// The only images are generated solid-colour PNGs; every matcher answer is mocked.
import { describe, expect, test } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";

const { createKnownContentStage, __setKnownContentStageForTests } = await import("../mediaArch/knownContent/admissionStage.js");
const { createMatchHandler, recoverKnownContentMatches, putExactlyOnce, deliverKnownContentAlerts } = await import("../mediaArch/knownContent/matchHandling.js");
const { createKnownContentHealth } = await import("../mediaArch/knownContent/health.js");
const { openEvidence } = await import("../mediaArch/knownContent/evidenceSeal.js");
const { createManualCyberTiplineReporter } = await import("../mediaArch/knownContent/reporters/manualCyberTipline.js");
const { stageMediaUpload } = await import("../shared/stagedMediaUpload.js");
const { uploadOperatorMedia } = await import("../shared/operatorMediaUpload.js");

const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
const ENV = { RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: publicKey.export({ type: "spki", format: "pem" }), RORA_CHILD_SAFETY_ALERT_EMAIL: "owner@example.invalid" };
const silent = { info() {}, warn() {}, error() {} };
const MATCH = { status: "match", provider: "fake", matchRef: { classification: "csam", matchType: "exact", test: false, scannedSha256: "a".repeat(64), nearMatches: [] } };
const original = await sharp({ create: { width: 7, height: 5, channels: 3, background: "#c03070" } }).png({ compressionLevel: 0 }).toBuffer();

/** A fake evidence bucket with fault injection: lose responses, refuse, conflict, be unreachable. */
function fakeStorage() {
  const objects = new Map();
  const faults = { loseUploadResponse: false, uploadDown: false, downloadDown: false, conflictKeys: new Set() };
  const calls = [];
  const bucket = {
    async upload(key, bytes, opts) {
      calls.push(["upload", key, opts?.upsert]);
      if (faults.uploadDown) return { error: { message: "storage unavailable" } };
      if (faults.conflictKeys.has(key)) { objects.set(key, Buffer.from("other bytes")); return { error: { message: "The resource already exists" } }; }
      if (objects.has(key)) return { error: { message: "The resource already exists" } };
      objects.set(key, Buffer.from(bytes));
      return faults.loseUploadResponse ? { error: { message: "socket hang up" } } : { error: null };
    },
    async download(key) {
      calls.push(["download", key]);
      if (faults.downloadDown) return { data: null, error: { message: "unavailable" } };
      return objects.has(key) ? { data: new Blob([objects.get(key)]), error: null } : { data: null, error: { message: "not found" } };
    },
    // Supabase Storage semantics: one folder level; `search` is a name prefix.
    async list(prefix, { search = "" } = {}) { calls.push(["list", prefix]); return { data: [...objects.keys()].filter((k) => k.startsWith(`${prefix}/`)).map((k) => k.slice(prefix.length + 1)).filter((n) => !n.includes("/") && n.toLowerCase().startsWith(search.toLowerCase())).map((name) => ({ name })), error: null }; },
    async remove(keys) { for (const k of keys) objects.delete(k); calls.push(["remove", ...keys]); return { error: null }; },
  };
  return { objects, faults, calls, bucket, storage: { from: () => bucket, getBucket: async () => ({ data: { public: false }, error: null }) } };
}

/** A fake database with the recovery functions' semantics (the real SQL is in the pgproof). */
function fakeDb(store) {
  const evidence = new Map();
  const alerts = new Map();
  const pending = new Map();
  const state = { failRecord: 0, ambiguousRecord: 0, pendingDown: false, failIndex: 0, calls: [] };
  const indexed = new Map();
  let alertId = 0;
  const rpc = async (name, args) => {
    state.calls.push([name, structuredClone(args)]);
    if (name === "known_content_match_status_v1") {
      const e = evidence.get(args.p_evidence_id);
      return { data: [e ? { recorded: true, case_reference: e.case, bytes_preserved: e.bytesPreserved, vendor_test: e.vendorTest, suspended: e.suspended } : { recorded: false }], error: null };
    }
    if (name === "record_known_content_match_v1") {
      if (state.failRecord > 0) { state.failRecord--; return { data: null, error: { code: "57P01", message: "terminating connection" } }; }
      const id = args.p_evidence_id;
      if (!evidence.has(id)) {
        const vendorTest = Boolean(args.p_match.vendorTest);
        evidence.set(id, { case: vendorTest ? null : `RORA-${crypto.randomUUID()}`, bytesPreserved: Boolean(args.p_evidence.bytesPreserved), vendorTest, suspended: !vendorTest && Boolean(args.p_uploader), payload: args });
        alerts.set(++alertId, { alert_id: alertId, evidence_id: id, kind: vendorTest ? "vendor_test" : "match", attempts: 0, sent: false, failed: false });
      }
      if (state.ambiguousRecord > 0) { state.ambiguousRecord--; return { data: null, error: { code: "08006", message: "connection lost after commit" } }; }
      const e = evidence.get(id);
      return { data: [{ case_reference: e.case, suspended: e.suspended }], error: null };
    }
    if (name === "mark_known_content_bytes_preserved_v1") {
      const e = evidence.get(args.p_evidence_id);
      if (e.payload.p_evidence.envelope?.contentCiphertextSha256 !== args.p_ciphertext_sha256) return { data: null, error: { message: "evidence_digest_mismatch" } };
      e.bytesPreserved = true; return { data: true, error: null };
    }
    if (name === "claim_known_content_alerts_v1") {
      const due = [...alerts.values()].filter((a) => !a.sent && !a.failed).slice(0, args.p_limit);
      for (const a of due) a.attempts++;
      return { data: due.map((a) => { const e = evidence.get(a.evidence_id); return { ...a, case_reference: e.case, detected_at: e.payload.p_evidence.occurredAt, provider: e.payload.p_match.provider, bytes_preserved: e.bytesPreserved, suspended: e.suspended }; }), error: null };
    }
    if (name === "finish_known_content_alert_v1") {
      const a = alerts.get(args.p_alert_id);
      if (args.p_sent) a.sent = true; else { a.lastFailure = args.p_failure; if (a.attempts >= 8) a.failed = true; }
      return { data: a.sent ? "sent" : a.failed ? "failed" : "pending", error: null };
    }
    // Migration 04 (owner decision: no volume): write-once hold, digest-checked clear.
    if (name.endsWith("_known_content_pending_v1") || name === "read_known_content_pending_seal_v1") {
      if (state.pendingDown) return { data: null, error: { code: "57P01", message: "terminating connection" } };
      const id = args.p_evidence_id;
      if (name === "hold_known_content_pending_v1") {
        const existing = pending.get(id);
        if (existing) return { data: JSON.stringify(existing.operation) === JSON.stringify(args.p_operation) && existing.seal_sha256 === args.p_seal_sha256 ? "held" : "conflict", error: null };
        const ciphertext = args.p_seal_base64 ? Buffer.from(args.p_seal_base64, "base64") : null;
        if (ciphertext && sha(ciphertext) !== args.p_seal_sha256) return { data: null, error: { code: "23514", message: "check violation" } };
        pending.set(id, { operation: structuredClone(args.p_operation), seal_sha256: args.p_seal_sha256, ciphertext });
        return { data: "held", error: null };
      }
      if (name === "list_known_content_pending_v1") return { data: [...pending.entries()].slice(0, args.p_limit).map(([evidence_id, p]) => ({ evidence_id, operation: p.operation, seal_sha256: p.seal_sha256, has_ciphertext: Boolean(p.ciphertext) })), error: null };
      if (name === "read_known_content_pending_seal_v1") return { data: pending.get(id)?.ciphertext?.toString("base64") ?? null, error: null };
      if (name === "clear_known_content_pending_v1") {
        const p = pending.get(id);
        if (!p) return { data: true, error: null };
        const e = evidence.get(id);
        if (p.seal_sha256 && args.p_stored_sha256 !== p.seal_sha256) return { data: null, error: { message: "evidence_digest_mismatch" } };
        if (!e || (p.seal_sha256 && !(e.bytesPreserved && e.payload.p_evidence.envelope?.contentCiphertextSha256 === p.seal_sha256))) return { data: null, error: { message: "known_content_pending_unsettled" } };
        pending.delete(id); return { data: true, error: null };
      }
    }
    // Review R3 (migration 16): the matched-part digests of a RECORDED match.
    if (name === "index_known_content_matched_digests_v1") {
      if (state.failIndex > 0) { state.failIndex--; return { data: null, error: { code: "57P01", message: "terminating connection" } }; }
      if (!evidence.has(args.p_evidence_id)) return { data: null, error: { code: "P0002", message: "known_content_evidence_not_recorded" } };
      const set = indexed.get(args.p_evidence_id) || new Set();
      for (const d of args.p_sha256s) set.add(d);
      indexed.set(args.p_evidence_id, set);
      return { data: set.size, error: null };
    }
    if (name === "revoke_user_sessions") return { data: 1, error: null };
    return { data: null, error: { message: `unexpected rpc ${name}` } };
  };
  return { evidence, alerts, pending, indexed, state, db: { rpc, storage: store.storage } };
}

const mails = () => { const sent = []; return { sent, send: async (m) => { sent.push(m); return { sent: true }; } }; };
async function tmpSpool() { return fs.mkdtemp(path.join(os.tmpdir(), "l1-spool-")); }

function stageWithMatcher({ answer = MATCH, handleMatch, seen }) {
  return createKnownContentStage({
    env: ENV,
    db: { storage: { getBucket: async () => ({ data: { public: false }, error: null }) }, rpc: async (name) => ({ data: name === "known_content_evidence_store_ready_v1" ? true : null, error: null }) },
    registry: { enabled: [{ id: "fake", enabled: true, match: async (bytes) => { seen.push(Buffer.from(bytes)); return { ...answer, provider: "fake" }; } }], describe: () => [] },
    handleMatch: handleMatch || (async () => {}),
    health: createKnownContentHealth({ env: ENV, send: async () => ({ sent: true }) }),
    log: silent,
  });
}

describe("PS-SAFE-API-709: the original bytes are scanned and preserved, before any transform", () => {
  test("shared staging: the matcher sees the exact original; on a match the transformer and storage never run; the sealed evidence opens to the original", async () => {
    const seen = [];
    const store = fakeStorage();
    const fake = fakeDb(store);
    const handler = createMatchHandler({ env: ENV, db: fake.db, reporter: createManualCyberTiplineReporter(), send: mails().send, log: silent, endStreams: () => {}, spoolDir: await tmpSpool() });
    __setKnownContentStageForTests(stageWithMatcher({ seen, handleMatch: handler }));
    const touched = [];
    const client = { storage: { getBucket: async () => { touched.push("getBucket"); return { data: { public: false } }; }, from: () => ({ upload: async () => { touched.push("upload"); return { error: null }; } }) },
      rpc: async (n) => { touched.push(n); return { data: null, error: null }; } };
    const file = { buffer: original, originalname: "colour-original.png", mimetype: "image/png" };
    await expect(stageMediaUpload({ file, bucket: "rora-media", folder: "shell/posts/7", ownerId: 7 }, client)).rejects.toMatchObject({ code: "invalid_media_bytes" });
    expect(seen).toHaveLength(1);
    expect(sha(seen[0])).toBe(sha(original));
    expect(file.buffer).toBe(original);
    expect(file.originalname).toBe("colour-original.png");
    expect(touched).toEqual([]);
    const sealKeyName = [...store.objects.keys()].find((k) => k.endsWith(".seal"));
    const evidenceRow = [...fake.evidence.values()][0];
    const opened = openEvidence({ envelope: evidenceRow.payload.p_evidence.envelope, contentCiphertext: store.objects.get(sealKeyName), privateKey });
    expect(opened.content.equals(original)).toBe(true);
    expect(opened.facts.originalName).toBe("colour-original.png");
    __setKnownContentStageForTests(null);
  });

  test("shared staging: a hold never runs the transformer either; a clear runs it after the check", async () => {
    const seen = [];
    __setKnownContentStageForTests(stageWithMatcher({ seen, answer: { status: "error", reason: "timeout" } }));
    const file = { buffer: original, originalname: "a.png", mimetype: "image/png" };
    await expect(stageMediaUpload({ file, bucket: "rora-media", folder: "shell/posts/7", ownerId: 7 }, { storage: {} })).rejects.toMatchObject({ code: "media_upload_transient" });
    expect(file.buffer).toBe(original);
    __setKnownContentStageForTests(stageWithMatcher({ seen, answer: { status: "no_match" } }));
    const order = [];
    const client = { storage: { getBucket: async () => { order.push("getBucket"); return { data: { public: false } }; }, from: () => ({ upload: async () => { order.push("upload"); return { error: null }; } }) },
      rpc: async (n, a) => { order.push(n); return n === "reserve_media_upload_v1" ? { data: { id: "s", object_id: "o", object_key: a.p_key, status: "reserved" } } : { error: null }; } };
    const cleared = { buffer: original, originalname: "b.png", mimetype: "image/png" };
    const result = await stageMediaUpload({ file: cleared, bucket: "rora-media", folder: "shell/posts/7", ownerId: 7 }, client);
    expect(sha(seen.at(-1))).toBe(sha(original));
    expect(cleared.buffer).not.toBe(original);
    expect(result.sha256).toBe(sha(cleared.buffer));
    expect(order).toEqual(["getBucket", "reserve_media_upload_v1", "upload", "finish_media_upload_v1"]);
    __setKnownContentStageForTests(null);
  });

  test("operator import: the original is checked first; a match leaves storage and the bytes untouched", async () => {
    const seen = [];
    __setKnownContentStageForTests(stageWithMatcher({ seen }));
    const touched = [];
    const client = { storage: { getBucket: async () => { touched.push("getBucket"); return { data: { public: false } }; }, from: () => ({ upload: async () => { touched.push("upload"); return { error: null }; } }) },
      from: () => ({ insert: async () => { touched.push("insert"); return { error: null }; } }) };
    const file = { buffer: original, originalname: "imp.png", mimetype: "image/png" };
    await expect(uploadOperatorMedia({ file, bucket: "rora-media", folder: "imports" }, client)).rejects.toMatchObject({ code: "invalid_media_bytes" });
    expect(sha(seen[0])).toBe(sha(original));
    expect(file.buffer).toBe(original);
    expect(touched).toEqual([]);
    __setKnownContentStageForTests(null);
  });
});

describe("PS-SAFE-API-711: the evidence write is exactly-once under ambiguous responses", () => {
  test("committed but response lost: recovered by digest, one object, the locator kept", async () => {
    const store = fakeStorage(); store.faults.loseUploadResponse = true;
    expect(await putExactlyOnce(store.bucket, "known-content/x.seal", Buffer.from("ciphertext"))).toEqual({ state: "stored", recovered: true });
    expect([...store.objects.keys()]).toEqual(["known-content/x.seal"]);
    expect(store.calls.filter((c) => c[0] === "upload")).toEqual([["upload", "known-content/x.seal", false]]);
  });

  test("conflict: other bytes under the key are never overwritten; unavailable status is 'unknown'", async () => {
    const store = fakeStorage(); store.faults.conflictKeys.add("known-content/y.seal");
    expect((await putExactlyOnce(store.bucket, "known-content/y.seal", Buffer.from("ours"))).state).toBe("conflict");
    expect(store.objects.get("known-content/y.seal").toString()).toBe("other bytes");
    const down = fakeStorage(); down.faults.uploadDown = true; down.faults.downloadDown = true;
    expect((await putExactlyOnce(down.bucket, "known-content/z.seal", Buffer.from("ours"))).state).toBe("unknown");
  });

  test("in the handler: a lost response keeps bytesPreserved and the locator; the database row gets them", async () => {
    const store = fakeStorage(); store.faults.loseUploadResponse = true;
    const fake = fakeDb(store);
    const handler = createMatchHandler({ env: ENV, db: fake.db, reporter: createManualCyberTiplineReporter(), send: mails().send, log: silent, endStreams: () => {}, spoolDir: await tmpSpool() });
    const r = await handler({ bytes: original, mime: "image/png", mediaClass: "image", uploaderUserId: 7, matches: [MATCH], context: { folder: "shell/posts/7" } });
    expect(r.steps.bytesPreserved).toBe(true);
    const row = fake.evidence.get(r.evidenceId);
    expect(row.payload.p_evidence.objectKey).toBe(`known-content/${r.evidenceId}.seal`);
    expect(row.payload.p_evidence.bytesPreserved).toBe(true);
    expect(store.calls.filter((c) => c[0] === "upload" && c[1].endsWith(".seal"))).toHaveLength(1);
  });

  test("owner decision (no volume): Storage down at the match → the restricted database table holds the identical operation and the sealed ciphertext; no spool file; cleared only after a read-back digest check", async () => {
    const spool = await tmpSpool();
    const store = fakeStorage(); store.faults.uploadDown = true; store.faults.downloadDown = true;
    const fake = fakeDb(store);
    const handler = createMatchHandler({ env: ENV, db: fake.db, reporter: createManualCyberTiplineReporter(), send: mails().send, log: silent, endStreams: () => {}, spoolDir: spool });
    const r = await handler({ bytes: original, mime: "image/png", mediaClass: "image", uploaderUserId: 7, matches: [MATCH], context: { folder: "shell/posts/7" } });
    expect(r.steps).toMatchObject({ durable: "database", recorded: true, suspended: true, bytesPreserved: false });
    expect(await fs.readdir(spool)).toEqual([]);
    const held = fake.pending.get(r.evidenceId);
    expect(held.operation).toEqual(fake.evidence.get(r.evidenceId).payload);
    expect(sha(held.ciphertext)).toBe(held.seal_sha256);
    expect(held.seal_sha256).toBe(held.operation.p_evidence.envelope.contentCiphertextSha256);
    expect(held.ciphertext.includes(original.subarray(16, 48))).toBe(false);
    expect(JSON.stringify(held.operation).includes(original.toString("base64").slice(0, 40))).toBe(false);
    expect(sha(openEvidence({ envelope: held.operation.p_evidence.envelope, contentCiphertext: held.ciphertext, privateKey }).content)).toBe(sha(original));

    // Storage still down: recovery keeps the database copy (the only copy).
    await recoverKnownContentMatches({ db: fake.db, env: ENV, send: mails().send, log: silent, spoolDir: spool });
    expect(fake.pending.has(r.evidenceId)).toBe(true);
    expect(fake.evidence.get(r.evidenceId).bytesPreserved).toBe(false);

    // Storage back: the SAME ciphertext is stored, read back, digest-checked, marked, then the copy is cleared.
    store.faults.uploadDown = false; store.faults.downloadDown = false;
    await recoverKnownContentMatches({ db: fake.db, env: ENV, send: mails().send, log: silent, spoolDir: spool });
    expect(store.objects.get(`known-content/${r.evidenceId}.seal`).equals(held.ciphertext)).toBe(true);
    expect(fake.evidence.get(r.evidenceId).bytesPreserved).toBe(true);
    expect(fake.pending.has(r.evidenceId)).toBe(false);
    expect(fake.state.calls.filter(([n]) => n === "record_known_content_match_v1")).toHaveLength(1);
  });

  test("the database copy is never cleared on an unverified store: other bytes under the key (conflict) keep it and leave the evidence unmarked", async () => {
    const store = fakeStorage(); store.faults.uploadDown = true; store.faults.downloadDown = true;
    const fake = fakeDb(store);
    const handler = createMatchHandler({ env: ENV, db: fake.db, reporter: createManualCyberTiplineReporter(), send: mails().send, log: silent, endStreams: () => {}, spoolDir: await tmpSpool() });
    const r = await handler({ bytes: original, mime: "image/png", mediaClass: "image", uploaderUserId: 7, matches: [MATCH], context: { folder: "shell/posts/7" } });
    store.faults.uploadDown = false; store.faults.downloadDown = false;
    store.faults.conflictKeys.add(`known-content/${r.evidenceId}.seal`);
    await recoverKnownContentMatches({ db: fake.db, env: ENV, send: mails().send, log: silent, spoolDir: await tmpSpool() });
    expect(store.objects.get(`known-content/${r.evidenceId}.seal`).toString()).toBe("other bytes");
    expect(fake.pending.has(r.evidenceId)).toBe(true);
    expect(fake.evidence.get(r.evidenceId).bytesPreserved).toBe(false);
    expect(fake.state.calls.some(([n]) => n === "clear_known_content_pending_v1")).toBe(false);
  });

  test("Storage AND the database unreachable: the local spool is the last resort; a restart with Storage still down moves it into the database; Storage back moves the SAME ciphertext (no re-seal)", async () => {
    const spool = await tmpSpool();
    const store = fakeStorage(); store.faults.uploadDown = true; store.faults.downloadDown = true;
    const fake = fakeDb(store); fake.state.failRecord = 99; fake.state.pendingDown = true;
    const handler = createMatchHandler({ env: ENV, db: fake.db, reporter: createManualCyberTiplineReporter(), send: mails().send, log: silent, endStreams: () => {}, spoolDir: spool });
    const r = await handler({ bytes: original, mime: "image/png", mediaClass: "image", uploaderUserId: 7, matches: [MATCH], context: { folder: "shell/posts/7" } });
    expect(r.steps).toMatchObject({ durable: "spool", recorded: false, bytesPreserved: false });
    const spooledSeal = await fs.readFile(path.join(spool, `${r.evidenceId}.seal`));
    const stat = await fs.stat(path.join(spool, `${r.evidenceId}.record.json`));
    expect(stat.mode & 0o777).toBe(0o600);
    // "Restart" 1: the database is back, Storage is not. The spool moves into the database and the match is recorded.
    fake.state.pendingDown = false; fake.state.failRecord = 0;
    await recoverKnownContentMatches({ db: fake.db, env: ENV, send: mails().send, log: silent, spoolDir: spool });
    expect(await fs.readdir(spool)).toEqual([]);
    expect(fake.pending.get(r.evidenceId).ciphertext.equals(spooledSeal)).toBe(true);
    expect(fake.evidence.get(r.evidenceId)).toMatchObject({ suspended: true, bytesPreserved: false });
    // "Restart" 2: Storage is back.
    store.faults.uploadDown = false; store.faults.downloadDown = false;
    await recoverKnownContentMatches({ db: fake.db, env: ENV, send: mails().send, log: silent, spoolDir: spool });
    expect(store.objects.get(`known-content/${r.evidenceId}.seal`).equals(spooledSeal)).toBe(true);
    const row = fake.evidence.get(r.evidenceId);
    expect(row.bytesPreserved).toBe(true);
    expect(sha(spooledSeal)).toBe(row.payload.p_evidence.envelope.contentCiphertextSha256);
    expect(fake.pending.has(r.evidenceId)).toBe(false);
    expect(store.objects.has(`known-content/pending/${r.evidenceId}.record.json`)).toBe(false);
  });
});

describe("PS-SAFE-API-710: a failed or ambiguous record is recovered from the durable record", () => {
  test("both record calls fail: nothing published, the record (with its envelope) is durable, the alert says PENDING truthfully, no report on a null case", async () => {
    const store = fakeStorage();
    const fake = fakeDb(store); fake.state.failRecord = 99;
    const mail = mails();
    const reporterCalls = [];
    const handler = createMatchHandler({ env: ENV, db: fake.db, reporter: { id: "r", mode: "manual", file: async (c) => { reporterCalls.push(c); return { state: "report_pending" }; } }, send: mail.send, log: silent, endStreams: () => {}, spoolDir: await tmpSpool() });
    const r = await handler({ bytes: original, mime: "image/png", mediaClass: "image", uploaderUserId: 7, matches: [MATCH], context: { folder: "shell/posts/7" } });
    expect(r.steps).toMatchObject({ recorded: false, suspended: false, durable: "bucket", bytesPreserved: true });
    expect(reporterCalls).toEqual([]);
    const record = JSON.parse(store.objects.get(`known-content/pending/${r.evidenceId}.record.json`).toString());
    expect(record.operation.p_evidence.envelope.wrappedKey).toBeTruthy();
    expect(record.operation.p_evidence_id).toBe(r.evidenceId);
    expect(mail.sent).toHaveLength(1);
    expect(mail.sent[0].subject).toMatch(/recording pending/);
    expect(mail.sent[0].text).toMatch(/Case recorded: NO/);
    expect(mail.sent[0].text).toMatch(/Account suspended: NO/);
    expect(mail.sent[0].text).not.toMatch(/account suspended\./i);
    for (const leak of ["wrappedKey", "203.0", "colour", "facts"]) expect(mail.sent[0].text.includes(leak)).toBe(false);

    // Recovery replays the SAME operation: the case, the suspension and the outbox alert follow.
    fake.state.failRecord = 0;
    const recoveryMail = mails();
    await recoverKnownContentMatches({ db: fake.db, env: ENV, send: recoveryMail.send, log: silent, spoolDir: await tmpSpool() });
    const row = fake.evidence.get(r.evidenceId);
    expect(row).toMatchObject({ suspended: true, bytesPreserved: true });
    const replayed = fake.state.calls.filter(([n]) => n === "record_known_content_match_v1").at(-1)[1];
    expect(replayed).toEqual(record.operation);
    // Recovery found the record by listing the pending folder (Storage `list` is prefix-only).
    expect(store.calls.some(([op, prefix]) => op === "list" && prefix === "known-content/pending")).toBe(true);
    expect(store.objects.has(`known-content/pending/${r.evidenceId}.record.json`)).toBe(false);
    expect(recoveryMail.sent.map((m) => m.subject)).toEqual(["Child-safety match — report required"]);
    expect(recoveryMail.sent[0].text).toMatch(/Account suspended: yes/);
  });

  test("an ambiguous commit (error after commit) is resolved by status, never recorded twice", async () => {
    const store = fakeStorage();
    const fake = fakeDb(store); fake.state.ambiguousRecord = 1;
    const handler = createMatchHandler({ env: ENV, db: fake.db, reporter: createManualCyberTiplineReporter(), send: mails().send, log: silent, endStreams: () => {}, spoolDir: await tmpSpool() });
    const r = await handler({ bytes: original, mime: "image/png", mediaClass: "image", uploaderUserId: 7, matches: [MATCH], context: { folder: "shell/posts/7" } });
    expect(r.steps).toMatchObject({ recorded: true, suspended: true });
    expect(fake.state.calls.filter(([n]) => n === "record_known_content_match_v1")).toHaveLength(1);
    expect(fake.evidence.size).toBe(1);
    expect(r.caseReference).toMatch(/^RORA-/);
  });

  test("failure after the commit (alert delivery fails): the outbox keeps it pending and recovery delivers it", async () => {
    const store = fakeStorage();
    const fake = fakeDb(store);
    const handler = createMatchHandler({ env: ENV, db: fake.db, reporter: createManualCyberTiplineReporter(), send: async () => ({ sent: false }), log: silent, endStreams: () => {}, spoolDir: await tmpSpool() });
    const r = await handler({ bytes: original, mime: "image/png", mediaClass: "image", uploaderUserId: 7, matches: [MATCH], context: { folder: "shell/posts/7" } });
    expect(r.steps).toMatchObject({ recorded: true, alerted: false });
    const alert = [...fake.alerts.values()][0];
    expect(alert).toMatchObject({ sent: false, failed: false, lastFailure: "send_failed", attempts: 1 });
    const later = mails();
    await recoverKnownContentMatches({ db: fake.db, env: ENV, send: later.send, log: silent, spoolDir: await tmpSpool() });
    expect(later.sent).toHaveLength(1);
    expect([...fake.alerts.values()][0].sent).toBe(true);
  });
});

describe("PS-SAFE-API-712: alerts are mandatory, durable and alarmed", () => {
  test("no alert route at delivery time: the outbox records alert_route_absent, never a silent success", async () => {
    const store = fakeStorage();
    const fake = fakeDb(store);
    const handler = createMatchHandler({ env: ENV, db: fake.db, reporter: createManualCyberTiplineReporter(), send: mails().send, log: silent, endStreams: () => {}, spoolDir: await tmpSpool() });
    await handler({ bytes: original, mime: "image/png", mediaClass: "image", uploaderUserId: 7, matches: [MATCH], context: {} });
    for (const a of fake.alerts.values()) { a.sent = false; a.failed = false; }
    const out = await deliverKnownContentAlerts({ db: fake.db, env: {}, send: mails().send, log: silent });
    expect(out).toEqual({ delivered: 0, failed: 1 });
    expect([...fake.alerts.values()][0].lastFailure).toBe("alert_route_absent");
  });

  test("sustained 'not ready' holds raise one owner alarm, throttled, with no match information", async () => {
    const sent = [];
    let clock = 1_000_000;
    const health = createKnownContentHealth({ env: ENV, send: async (m) => { sent.push(m); return { sent: true }; }, now: () => clock });
    for (let i = 0; i < 4; i++) { health.recordNotReady("evidence_store_unavailable"); clock += 1000; }
    await new Promise((r) => setImmediate(r));
    expect(sent).toHaveLength(0);
    health.recordNotReady("evidence_store_unavailable");
    await new Promise((r) => setImmediate(r));
    expect(sent).toHaveLength(1);
    expect(sent[0].text).toMatch(/not ready \(evidence_store_unavailable\)/);
    expect(sent[0].text).not.toMatch(/match/i);
    for (let i = 0; i < 10; i++) health.recordNotReady("evidence_store_unavailable");
    await new Promise((r) => setImmediate(r));
    expect(sent).toHaveLength(1);
  });
});

describe("review R3 (iMac #1500): a match found on a PART indexes the part's own digest before its durable copy goes", () => {
  const PART = "b".repeat(64);
  const recordName = (id) => `known-content/pending/${id}.record.json`;
  const handlerFor = (fake, spool) => createMatchHandler({ env: ENV, db: fake.db, reporter: createManualCyberTiplineReporter(), send: mails().send, log: silent, endStreams: () => {}, spoolDir: spool });

  test("the operation carries the validated, server-computed part digests; they are indexed right after the record; then the bucket record goes", async () => {
    const store = fakeStorage();
    const fake = fakeDb(store);
    const r = await handlerFor(fake, await tmpSpool())({ bytes: original, mime: "application/pdf", mediaClass: "pdf", uploaderUserId: 7, matches: [MATCH],
      context: { folder: "verse/1/resources", part: { kind: "pdf_image", index: 0 } }, matchedSha256s: [PART, PART, "not-a-digest"] });
    expect(fake.evidence.get(r.evidenceId).payload.p_evidence.matchedSha256s).toEqual([PART]);
    const names = fake.state.calls.map(([n]) => n);
    expect(names.indexOf("index_known_content_matched_digests_v1")).toBeGreaterThan(names.indexOf("record_known_content_match_v1"));
    expect([...fake.indexed.get(r.evidenceId)]).toEqual([PART]);
    expect(store.objects.has(recordName(r.evidenceId))).toBe(false);
  });

  test("the index write fails: the bucket record is KEPT, and recovery indexes it before removing it (never recorded twice)", async () => {
    const store = fakeStorage();
    const fake = fakeDb(store);
    fake.state.failIndex = 1;
    const spool = await tmpSpool();
    const r = await handlerFor(fake, spool)({ bytes: original, mime: "application/pdf", mediaClass: "pdf", uploaderUserId: 7, matches: [MATCH], matchedSha256s: [PART] });
    expect(r.steps).toMatchObject({ recorded: true, indexed: false });
    expect(store.objects.has(recordName(r.evidenceId))).toBe(true);
    await recoverKnownContentMatches({ db: fake.db, env: ENV, send: mails().send, log: silent, spoolDir: spool });
    expect([...fake.indexed.get(r.evidenceId)]).toEqual([PART]);
    expect(store.objects.has(recordName(r.evidenceId))).toBe(false);
    expect(fake.state.calls.filter(([n]) => n === "record_known_content_match_v1")).toHaveLength(1);
  });

  test("database-held (Storage down): the pending copy is cleared only after the index holds the part digest", async () => {
    const store = fakeStorage(); store.faults.uploadDown = true; store.faults.downloadDown = true;
    const fake = fakeDb(store);
    fake.state.failIndex = 1;
    const spool = await tmpSpool();
    const r = await handlerFor(fake, spool)({ bytes: original, mime: "application/pdf", mediaClass: "pdf", uploaderUserId: 7, matches: [MATCH], matchedSha256s: [PART] });
    expect(r.steps).toMatchObject({ durable: "database", recorded: true, indexed: false });
    expect(fake.pending.get(r.evidenceId).operation.p_evidence.matchedSha256s).toEqual([PART]);
    store.faults.uploadDown = false; store.faults.downloadDown = false;
    await recoverKnownContentMatches({ db: fake.db, env: ENV, send: mails().send, log: silent, spoolDir: spool });
    expect([...fake.indexed.get(r.evidenceId)]).toEqual([PART]);
    expect(fake.pending.has(r.evidenceId)).toBe(false);
  });

  test("a match on the whole file (no part) indexes nothing and settles as before", async () => {
    const store = fakeStorage();
    const fake = fakeDb(store);
    const r = await handlerFor(fake, await tmpSpool())({ bytes: original, mime: "image/png", mediaClass: "image", uploaderUserId: 7, matches: [MATCH] });
    expect(fake.evidence.get(r.evidenceId).payload.p_evidence.matchedSha256s).toEqual([]);
    expect(fake.state.calls.some(([n]) => n === "index_known_content_matched_digests_v1")).toBe(false);
    expect(store.objects.has(recordName(r.evidenceId))).toBe(false);
  });
});
