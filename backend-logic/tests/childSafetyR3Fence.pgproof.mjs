// Review R3-A and R3-B (iMac #1517, PS-SAFE-API-912 / PS-SAFE-API-906): every known matched digest is visible to
// admission before any older clearance is reused, and every real match a completed batch returned is retained.
// Migrations 01, 04 and 16 applied verbatim on the disposable PostgreSQL helper (postgres:17) beside the live-shaped
// base the L1 proofs share (tests/helpers/childSafetyL1Base.mjs). The REAL admission stage, match handler, fence and
// recovery run as service_role through tests/helpers/pgRestSubset.mjs with a Storage double (Supabase semantics: one
// folder level, write-once keys). A "fresh stage" is a second process: its in-process fence starts empty.
// Benign generated colour squares only; the matcher answers are mocks; no report leaves the fixture.
//
//   node tests/childSafetyR3Fence.pgproof.mjs
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { createPgRestSubset } from "./helpers/pgRestSubset.mjs";
import { applyChildSafetyL1Base } from "./helpers/childSafetyL1Base.mjs";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";
const files = await import("./helpers/benignMediaFiles.mjs");
const { createKnownContentStage } = await import("../mediaArch/knownContent/admissionStage.js");
const { createKnownContentHealth } = await import("../mediaArch/knownContent/health.js");
const { createMatchHandler, recoverKnownContentMatches, EVIDENCE_BUCKET, PENDING_PREFIX } = await import("../mediaArch/knownContent/matchHandling.js");
const { createManualCyberTiplineReporter } = await import("../mediaArch/knownContent/reporters/manualCyberTipline.js");
const { MATCH_STATUS } = await import("../mediaArch/knownContent/contract.js");

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r/g, "");
const m01 = read("../scripts/sql/PLATFORM_SWEEP_2026-10-28_01_known_content_evidence.sql");
const m04 = read("../scripts/sql/PLATFORM_SWEEP_2026-10-28_04_known_content_pending.sql");
const m16 = read("../scripts/sql/PLATFORM_SWEEP_2026-10-30_16_known_content_verdicts.sql");
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const quiet = { warn() {}, error() {}, info() {} };

const db = await startDisposablePostgres("cs-r3-fence", { dataTmpfsMb: 128, image: "postgres:17" });
let checks = 0;
const check = async (label, fn) => { await fn(); checks += 1; process.stdout.write(`PASS ${label}\n`); };
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const count = async (sql, params = []) => Number((await one(sql, params)).n);
const isBlocked = (e) => e?.code === "invalid_media_bytes" && e?.knownContent === "blocked";
const spools = [];
const tmpSpool = async () => { const d = await fs.mkdtemp(path.join(os.tmpdir(), "r3-fence-spool-")); spools.push(d); return d; };

try {
  await applyChildSafetyL1Base(db);
  const owners = Array.from({ length: 16 }, (_, i) => 80 + i);
  await db.query(`INSERT INTO rora (id, username, name, email, password, email_enc, email_verified, created_via, created_at, last_login_at, birth_date, age_band, is_minor)
    SELECT id, 'fixture_' || id, 'Fixture', 'f' || id || '@example.invalid', 'hash', 'enc:f', true, 'email', now(), now(), '1990-01-01', 'adult', false FROM unnest($1::int[]) id`, [owners]);
  await db.query(m01);
  await db.query(m04);
  await db.query(m16);

  const runtime = new pg.Client({ connectionString: db.connectionString });
  await runtime.connect();
  await runtime.query("SET ROLE service_role");
  const rest = createPgRestSubset(runtime);

  // Storage: write-once keys, one folder level for list, explicit faults.
  const objects = new Map();
  const faults = { uploadDown: false, listDown: false };
  const storage = {
    getBucket: async () => ({ data: { public: false }, error: null }),
    from: (bucket) => ({
      upload: async (key, body) => {
        if (faults.uploadDown) return { error: { message: "storage unavailable" } };
        if (objects.has(`${bucket}/${key}`)) return { error: { message: "The resource already exists" } };
        objects.set(`${bucket}/${key}`, Buffer.from(body)); return { error: null };
      },
      download: async (key) => (objects.has(`${bucket}/${key}`) ? { data: new Blob([objects.get(`${bucket}/${key}`)]), error: null } : { data: null, error: { message: "not found" } }),
      list: async (prefix) => (faults.listDown ? { data: null, error: { message: "storage unavailable" } }
        : { data: [...objects.keys()].filter((k) => k.startsWith(`${bucket}/${prefix}/`)).map((k) => k.slice(`${bucket}/${prefix}/`.length)).filter((n) => !n.includes("/")).map((name) => ({ name })), error: null }),
      remove: async (keys) => { for (const k of keys) objects.delete(`${bucket}/${k}`); return { error: null }; },
    }),
  };
  const healthy = { rpc: (n, a) => rest.rpc(n, a), storage };
  const pendingRecords = () => [...objects.keys()].filter((k) => k.startsWith(`${EVIDENCE_BUCKET}/${PENDING_PREFIX}/`));

  const { publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
  const env = { RORA_CHILD_SAFETY_EVIDENCE_PUBLIC_KEY: publicKey.export({ type: "spki", format: "pem" }), RORA_CHILD_SAFETY_ALERT_EMAIL: "owner@example.invalid" };
  const send = async () => ({ sent: true });

  // The mocked matcher: a digest in `real` is a match, in `test` the vendor's test classification, else no match.
  const real = new Set(), test = new Set(), asked = [];
  const matcher = { id: "arachnid_shield", enabled: true, match: async (bytes) => {
    const d = sha(bytes); asked.push(d);
    if (real.has(d) || test.has(d)) return { status: MATCH_STATUS.MATCH, provider: "arachnid_shield", matchRef: { classification: test.has(d) ? "test" : "csam", matchType: "exact", test: test.has(d), scannedSha256: d, nearMatches: [] } };
    return { status: MATCH_STATUS.NO_MATCH, provider: "arachnid_shield", matchRef: null };
  } };
  const handled = [];
  // A stage = one process. `handlerDb` is what match handling writes through (faults model failing statements).
  function stageFor({ handlerDb = healthy, spoolDir, parts = [], gate = null } = {}) {
    const handler = createMatchHandler({ env, db: handlerDb, reporter: createManualCyberTiplineReporter(), send, log: quiet, endStreams: () => {}, spoolDir });
    return createKnownContentStage({ env, db: healthy, log: quiet, spoolDir, registry: { enabled: [matcher], all: [matcher], describe: () => [] },
      health: createKnownContentHealth({ env, send }),
      handleMatch: async (args) => { if (gate) { gate.reached(); await gate.open; } const r = await handler(args); handled.push({ args, r }); return r; },
      extractParts: async () => ({ outcome: "parts", parts: parts.map((bytes, index) => ({ bytes, mime: "image/jpeg", kind: "pdf_image", index })) }) });
  }
  const image = (owner, bytes, extra = {}) => ({ bytes, mime: "image/jpeg", mediaClass: "image", uploaderUserId: owner, context: { folder: `main/messages/1/${owner}` }, ...extra });
  const container = (label) => Buffer.from(`%PDF-1.7\n% benign fixture container ${label}; its parts are injected\n%%EOF\n`);
  const pdfUpload = (owner, bytes) => ({ bytes, mime: "application/pdf", mediaClass: "pdf", uploaderUserId: owner, context: { folder: `main/messages/1/${owner}` } });
  /** Clear `img` for `owner` (a real scan), then prove the clearance is reused by a fresh stage. */
  async function clearFor(owner, img, spoolDir) {
    const before = asked.length;
    await stageFor({ spoolDir }).admit(image(owner, img));
    assert.equal(asked.length, before + 1);
    const again = await stageFor({ spoolDir }).admit(image(owner, img));
    assert.equal(again.reused, 1, "the clearance is reused while nothing is known about these bytes");
    assert.equal(asked.length, before + 1);
  }
  /** A fresh process blocks the owner's repeat AND a forward from that owner, asking no matcher, and handles both. */
  async function blockedEverywhere(owner, forwarder, img, spoolDir) {
    const before = asked.length, h = handled.length;
    await assert.rejects(stageFor({ spoolDir }).admit(image(owner, img)), isBlocked);
    await assert.rejects(stageFor({ spoolDir }).admit(image(forwarder, img, { reuseFrom: { ownerId: owner } })), isBlocked);
    assert.equal(asked.length, before, "a known match asks no matcher");
    assert.equal(handled.length, h + 2, "both uploads went through match handling");
    assert.ok(handled.slice(-2).every(({ args }) => args.context.priorMatch === true));
  }
  const failing = (names) => ({ rpc: (n, a) => (names.includes(n) ? Promise.resolve({ data: null, error: { code: "57P01", message: "terminating connection" } }) : rest.rpc(n, a)), storage });

  await check("R3-A (the reviewer's case, real SQL): the matched-digest INSERT fails (57014), the match is recorded; the handler holds it in the database fallback, so a FRESH process with healthy reads blocks the owner's repeat and a forward (no matcher asked, both handled); recovery indexes it and settles both copies; still blocked", async () => {
    const spool = await tmpSpool();
    const img = await files.square({ r: 42, g: 185, b: 92 });
    await clearFor(81, img, spool);
    real.add(sha(img));
    await db.query(`CREATE FUNCTION public.fixture_reject_index() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION USING ERRCODE='57014', MESSAGE='fixture index statement cancelled'; END $$;
      CREATE TRIGGER fixture_index_failure BEFORE INSERT ON public.known_content_matched_digests FOR EACH ROW EXECUTE FUNCTION public.fixture_reject_index();`);
    const pdf = container("A");
    await assert.rejects(stageFor({ spoolDir: spool, parts: [img] }).admit(pdfUpload(80, pdf)), isBlocked);
    await db.query("DROP TRIGGER fixture_index_failure ON public.known_content_matched_digests; DROP FUNCTION public.fixture_reject_index()");
    const { r } = handled.at(-1);
    assert.deepEqual({ durable: r.steps.durable, recorded: r.steps.recorded, indexed: r.steps.indexed, fenced: r.steps.fenced }, { durable: "bucket", recorded: true, indexed: false, fenced: "database" });
    assert.equal(await count("SELECT count(*) n FROM known_content_matched_digests WHERE evidence_id = $1", [r.evidenceId]), 0, "the index write did fail");
    const held = await one("SELECT operation -> 'p_evidence' -> 'matchedSha256s' m, seal_ciphertext IS NULL no_bytes FROM child_safety_known_content_pending WHERE evidence_id = $1", [r.evidenceId]);
    assert.deepEqual(held, { m: [sha(img)], no_bytes: true }, "the operation is held; the ciphertext is already in Storage");
    assert.equal((await one("SELECT known_content_prior_match_v1($1) m", [sha(img)])).m, true);
    assert.deepEqual((await db.query("SELECT * FROM known_content_clearances_v1(81, $1::text[], 'v1:arachnid_shield', 86400) d", [[sha(img)]])).rows, [], "the database voids the clearance");
    await blockedEverywhere(81, 82, img, spool);
    await recoverKnownContentMatches({ db: healthy, env, send, log: quiet, spoolDir: spool });
    assert.equal(await count("SELECT count(*) n FROM known_content_matched_digests WHERE evidence_id = $1 AND sha256 = $2 AND NOT vendor_test", [r.evidenceId, sha(img)]), 1);
    assert.equal(await count("SELECT count(*) n FROM child_safety_known_content_pending WHERE evidence_id = $1", [r.evidenceId]), 0);
    assert.equal(objects.has(`${EVIDENCE_BUCKET}/${PENDING_PREFIX}/${r.evidenceId}.record.json`), false);
    const status = (await rest.rpc("known_content_match_status_v1", { p_evidence_id: r.evidenceId })).data[0];
    assert.deepEqual({ recorded: status.recorded, preserved: status.bytes_preserved }, { recorded: true, preserved: true }, "whole-original evidence preserved");
    await blockedEverywhere(81, 82, img, spool);
  });

  await check("R3-A (no database write succeeds): record, index and fallback hold all fail; only the bucket record exists; a FRESH process with healthy reads reads it before any reuse and blocks the repeat and the forward; an unreadable pending folder means no reuse (scanned); recovery records, indexes and removes it", async () => {
    const spool = await tmpSpool();
    const img = await files.square({ r: 17, g: 99, b: 201 });
    const other = await files.square({ r: 200, g: 201, b: 17 });
    await clearFor(83, img, spool);
    await clearFor(83, other, spool);
    real.add(sha(img));
    const down = failing(["record_known_content_match_v1", "known_content_match_status_v1", "index_known_content_matched_digests_v1", "hold_known_content_pending_v1"]);
    await assert.rejects(stageFor({ handlerDb: down, spoolDir: spool, parts: [img] }).admit(pdfUpload(80, container("B"))), isBlocked);
    const { r } = handled.at(-1);
    assert.deepEqual({ durable: r.steps.durable, recorded: r.steps.recorded, fenced: r.steps.fenced }, { durable: "bucket", recorded: false, fenced: null });
    assert.equal((await one("SELECT known_content_prior_match_v1($1) m", [sha(img)])).m, false, "the database knows nothing of it");
    assert.ok(objects.has(`${EVIDENCE_BUCKET}/${PENDING_PREFIX}/${r.evidenceId}.record.json`));
    await blockedEverywhere(83, 84, img, spool);
    // Unrelated cleared bytes: reused only when the pending folder could be read.
    faults.listDown = true;
    const before = asked.length;
    const scanned = await stageFor({ spoolDir: spool }).admit(image(83, other));
    assert.equal(asked.length, before + 1, "an unreadable folder: the upload is scanned");
    assert.equal(scanned.reused, undefined);
    faults.listDown = false;
    assert.equal((await stageFor({ spoolDir: spool }).admit(image(83, other))).reused, 1);
    await recoverKnownContentMatches({ db: healthy, env, send, log: quiet, spoolDir: spool });
    assert.equal(await count("SELECT count(*) n FROM known_content_matched_digests WHERE evidence_id = $1 AND sha256 = $2", [r.evidenceId, sha(img)]), 1);
    assert.equal(objects.has(`${EVIDENCE_BUCKET}/${PENDING_PREFIX}/${r.evidenceId}.record.json`), false);
    await blockedEverywhere(83, 84, img, spool);
  });

  await check("R3-A (Storage and the database down): only the local spool holds the record; a FRESH process on the same host reads it before any reuse and blocks; recovery moves it, records and indexes it", async () => {
    const spool = await tmpSpool();
    const img = await files.square({ r: 120, g: 30, b: 160 });
    await clearFor(85, img, spool);
    real.add(sha(img));
    faults.uploadDown = true;
    const down = failing(["record_known_content_match_v1", "known_content_match_status_v1", "index_known_content_matched_digests_v1", "hold_known_content_pending_v1"]);
    await assert.rejects(stageFor({ handlerDb: down, spoolDir: spool, parts: [img] }).admit(pdfUpload(80, container("C"))), isBlocked);
    faults.uploadDown = false;
    const { r } = handled.at(-1);
    assert.equal(r.steps.durable, "spool");
    assert.ok((await fs.readdir(spool)).includes(`${r.evidenceId}.record.json`));
    await blockedEverywhere(85, 86, img, spool);
    await recoverKnownContentMatches({ db: healthy, env, send, log: quiet, spoolDir: spool });
    assert.equal(await count("SELECT count(*) n FROM known_content_matched_digests WHERE evidence_id = $1 AND sha256 = $2", [r.evidenceId, sha(img)]), 1);
    assert.equal((await rest.rpc("known_content_match_status_v1", { p_evidence_id: r.evidenceId })).data[0].bytes_preserved, true);
    assert.deepEqual((await fs.readdir(spool)).filter((n) => n.startsWith(r.evidenceId)), []);
    await blockedEverywhere(85, 86, img, spool);
  });

  await check("R3-B (the reviewer's case, real SQL): two parts of one completed batch match; BOTH digests are in the operation and the index, no later batch is sent; a FRESH process blocks each part's earlier clearance for its owner and a forward", async () => {
    const spool = await tmpSpool();
    const a = await files.square({ r: 42, g: 186, b: 92 }), b = await files.square({ r: 23, g: 111, b: 211 });
    const later = await Promise.all([[5, 5, 5], [6, 6, 6], [7, 7, 7], [8, 8, 8]].map(([r, g, bl]) => files.square({ r: r * 30, g: g * 20, b: bl * 10 })));
    await clearFor(87, a, spool);
    await clearFor(87, b, spool);
    real.add(sha(a)); real.add(sha(b));
    const before = asked.length;
    await assert.rejects(stageFor({ spoolDir: spool, parts: [a, b, later[0], later[1], later[2], later[3]] }).admit(pdfUpload(80, container("D"))), isBlocked);
    const sent = asked.slice(before);
    assert.equal(sent.length, 4, "one batch of four");
    assert.ok(!sent.includes(sha(later[2])) && !sent.includes(sha(later[3])), "no batch after the match");
    const { args, r } = handled.at(-1);
    assert.deepEqual(args.matchedSha256s.slice().sort(), [sha(a), sha(b)].sort());
    assert.deepEqual(r.steps.indexed, true);
    assert.deepEqual((await db.query("SELECT sha256 FROM known_content_matched_digests WHERE evidence_id = $1 AND NOT vendor_test ORDER BY sha256", [r.evidenceId])).rows.map((x) => x.sha256), [sha(a), sha(b)].sort());
    await blockedEverywhere(87, 88, a, spool);
    await blockedEverywhere(87, 88, b, spool);
  });

  await check("R3-B mixed (vendor test first, real second, one batch): the upload is a REAL match (sealed, case, suspension); only the real part is indexed and fenced; the vendor test part's clearance is still reused (a test image never counts)", async () => {
    const spool = await tmpSpool();
    const t = await files.square({ r: 250, g: 5, b: 5 }), x = await files.square({ r: 5, g: 250, b: 5 });
    await clearFor(89, t, spool);
    await clearFor(89, x, spool);
    test.add(sha(t)); real.add(sha(x));
    const s = stageFor({ spoolDir: spool, parts: [t, x] });
    await assert.rejects(s.admit(pdfUpload(80, container("E"))), isBlocked);
    const { args, r } = handled.at(-1);
    assert.equal(r.vendorTest, false);
    assert.ok(r.caseReference, "a reportable case");
    assert.equal(args.context.part.index, 1, "the lead part is the real match");
    assert.deepEqual(args.matchedSha256s, [sha(x)]);
    assert.equal((await rest.rpc("known_content_match_status_v1", { p_evidence_id: r.evidenceId })).data[0].bytes_preserved, true);
    assert.deepEqual((await db.query("SELECT sha256 FROM known_content_matched_digests WHERE evidence_id = $1", [r.evidenceId])).rows.map((y) => y.sha256), [sha(x)]);
    await blockedEverywhere(89, 90, x, spool);
    // The same process too (its fence holds only the real part and the container).
    assert.equal((await s.admit(image(89, t))).reused, 1);
    assert.equal((await stageFor({ spoolDir: spool }).admit(image(89, t))).reused, 1);
  });

  await check("vendor tests only (two test parts): blocked and recorded as a test; nothing indexed, held or fenced; both clearances still reused", async () => {
    const spool = await tmpSpool();
    const t1 = await files.square({ r: 1, g: 90, b: 250 }), t2 = await files.square({ r: 90, g: 1, b: 250 });
    await clearFor(91, t1, spool);
    await clearFor(91, t2, spool);
    test.add(sha(t1)); test.add(sha(t2));
    const s = stageFor({ spoolDir: spool, parts: [t1, t2] });
    await assert.rejects(s.admit(pdfUpload(80, container("F"))), isBlocked);
    const { args, r } = handled.at(-1);
    assert.equal(r.vendorTest, true);
    assert.deepEqual(args.matchedSha256s, []);
    assert.equal(await count("SELECT count(*) n FROM known_content_matched_digests WHERE evidence_id = $1", [r.evidenceId]), 0);
    assert.equal(await count("SELECT count(*) n FROM child_safety_known_content_pending WHERE evidence_id = $1", [r.evidenceId]), 0);
    for (const d of [t1, t2]) {
      assert.equal((await s.admit(image(91, d))).reused, 1);
      assert.equal((await stageFor({ spoolDir: spool }).admit(image(91, d))).reused, 1);
    }
  });

  await check("in process: the stage fences the matched digests BEFORE match handling, so the same bytes arriving while handling is still running are blocked, not reused", async () => {
    const spool = await tmpSpool();
    const img = await files.square({ r: 77, g: 77, b: 230 });
    await clearFor(93, img, spool);
    real.add(sha(img));
    let open, reached;
    const atGate = new Promise((resolve) => { reached = resolve; });
    const gate = { open: new Promise((resolve) => { open = resolve; }), reached: () => reached() };
    const s = stageFor({ spoolDir: spool, parts: [img], gate });
    const first = s.admit(pdfUpload(80, container("G")));
    await atGate; // match handling for the first upload has started and is waiting
    const before = asked.length;
    const second = s.admit(image(93, img));
    open();
    await assert.rejects(first, isBlocked);
    await assert.rejects(second, isBlocked);
    assert.equal(asked.length, before, "the concurrent upload asked no matcher");
  });

  await check("nothing outstanding: every test's records are settled by recovery; the pending folder and the fallback are empty; unrelated cleared bytes are reused by a fresh process", async () => {
    const spool = await tmpSpool();
    await recoverKnownContentMatches({ db: healthy, env, send, log: quiet, spoolDir: spool });
    assert.deepEqual(pendingRecords(), []);
    assert.equal(await count("SELECT count(*) n FROM child_safety_known_content_pending"), 0);
    const img = await files.square({ r: 3, g: 140, b: 140 });
    await clearFor(95, img, spool);
  });

  await runtime.end();
  process.stdout.write(`childSafetyR3Fence.pgproof: ${checks} checks passed\n`);
} finally {
  db.stop();
  for (const d of spools) await fs.rm(d, { recursive: true, force: true });
}
