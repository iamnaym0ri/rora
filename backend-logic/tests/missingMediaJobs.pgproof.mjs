// PS-SAFE-API-002 (the iMac's review of bd51af75): migration 08 on a disposable
// PostgreSQL 17, called through the API's runtime role (service_role,
// BYPASSRLS as live), plus the REAL recovery sweep (mediaReviewRecovery.js)
// driven against the real function over repeated bounded ticks. Synthetic rows
// only.
//
//   node tests/missingMediaJobs.pgproof.mjs        (docker, image postgres:17)

import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "proof-not-a-key";
const { recreateMissingMediaJobs } = await import("../moderationArch/moderation/mediaReviewRecovery.js");

const MIGRATION = readFileSync(new URL("../scripts/sql/PLATFORM_SWEEP_2026-10-29_08_missing_media_jobs.sql", import.meta.url), "utf8");
const ROLLBACK = readFileSync(new URL("../scripts/sql/PLATFORM_SWEEP_2026-10-29_08_missing_media_jobs.rollback.sql", import.meta.url), "utf8");
const box = await startDisposablePostgres("missing-media-jobs", { image: "postgres:17" });
const db = new pg.Client({ connectionString: box.connectionString });
const checks = []; let failures = 0;
const FN = "held_subjects_missing_media_jobs_v1";
try {
  await db.connect();
  const rows = async (t, p = []) => (await db.query(t, p)).rows;
  async function check(name, run) {
    await db.query("SAVEPOINT c");
    try { await run(); await db.query("ROLLBACK TO SAVEPOINT c"); checks.push({ name, ok: true }); process.stdout.write(`PASS ${name}\n`); }
    catch (e) { await db.query("ROLLBACK TO SAVEPOINT c"); failures += 1; checks.push({ name, ok: false, message: e.message }); process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
  }
  await db.query(`DO $$ BEGIN CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; END $$;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    CREATE TABLE public.moderation_subject_state (id bigserial PRIMARY KEY, subject_type text NOT NULL, subject_id text NOT NULL,
      decision_state text NOT NULL, metadata jsonb DEFAULT '{}', UNIQUE (subject_type, subject_id));
    CREATE TABLE public.moderation_media_jobs (id bigserial PRIMARY KEY, subject_type text NOT NULL, subject_id text NOT NULL, media_url text NOT NULL,
      status text NOT NULL DEFAULT 'pending', UNIQUE (subject_type, subject_id, media_url));
    ALTER TABLE moderation_subject_state ENABLE ROW LEVEL SECURITY; ALTER TABLE moderation_media_jobs ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON moderation_subject_state, moderation_media_jobs FROM anon, authenticated;
    GRANT SELECT ON moderation_subject_state TO service_role; GRANT SELECT, INSERT ON moderation_media_jobs TO service_role;
    GRANT USAGE ON SEQUENCE moderation_media_jobs_id_seq TO service_role;`);
  const HELD = `'{"publicationGate":{"checks":{"media":{"required":true}}}}'::jsonb`;
  // A stable block of held subjects WITH jobs (p000..p005), held subjects
  // without (p006, p007, v000), and look-alikes that are not candidates.
  await db.query(`INSERT INTO moderation_subject_state(subject_type, subject_id, decision_state, metadata)
    SELECT 'post', 'p' || lpad(i::text, 3, '0'), 'pending_review', ${HELD} FROM generate_series(0, 7) i;
    INSERT INTO moderation_subject_state(subject_type, subject_id, decision_state, metadata) VALUES
      ('verse_post', 'v000', 'pending_review', ${HELD}),
      ('post', 'clean1', 'clean', ${HELD}),
      ('post', 'nomedia', 'pending_review', '{"publicationGate":{"checks":{"media":{"required":false}}}}'),
      ('post', 'nogate', 'pending_review', '{}'), ('post', 'nullmeta', 'pending_review', NULL);
    INSERT INTO moderation_media_jobs(subject_type, subject_id, media_url)
      SELECT 'post', 'p' || lpad(i::text, 3, '0'), 'https://x.test/' || i FROM generate_series(0, 5) i;`);
  await db.query(MIGRATION);
  await db.query("BEGIN");

  await check("D-066: the API role calls it; only held subjects with NO job, in keyset order", async () => {
    await db.query("SET LOCAL ROLE service_role");
    assert.deepEqual(await rows(`SELECT * FROM ${FN}(NULL, NULL, 200)`),
      [{ subject_type: "post", subject_id: "p006" }, { subject_type: "post", subject_id: "p007" }, { subject_type: "verse_post", subject_id: "v000" }]);
    await db.query("RESET ROLE");
  });
  await check("keyset: strictly after the cursor; the limit applies after the 'no job' filter", async () => {
    await db.query("SET LOCAL ROLE service_role");
    assert.deepEqual(await rows(`SELECT * FROM ${FN}(NULL, NULL, 1)`), [{ subject_type: "post", subject_id: "p006" }],
      "six held-with-job subjects come first in order, yet the first page is the first MISSING one");
    assert.deepEqual(await rows(`SELECT * FROM ${FN}('post', 'p006', 1)`), [{ subject_type: "post", subject_id: "p007" }]);
    assert.deepEqual(await rows(`SELECT * FROM ${FN}('post', 'p007', 1)`), [{ subject_type: "verse_post", subject_id: "v000" }]);
    assert.deepEqual(await rows(`SELECT * FROM ${FN}('verse_post', 'v000', 1)`), []);
    assert.deepEqual(await rows(`SELECT * FROM ${FN}('post', NULL, 5)`), [{ subject_type: "post", subject_id: "p006" }, { subject_type: "post", subject_id: "p007" }, { subject_type: "verse_post", subject_id: "v000" }]);
    await db.query("RESET ROLE");
  });
  await check("bounded whatever the caller asks: NULL/0/negative -> 200, above 1000 -> 1000", async () => {
    await db.query(`INSERT INTO moderation_subject_state(subject_type, subject_id, decision_state, metadata)
      SELECT 'zz', lpad(i::text, 5, '0'), 'pending_review', ${HELD} FROM generate_series(1, 1100) i`);
    await db.query("SET LOCAL ROLE service_role");
    for (const [limit, expected] of [["NULL", 200], ["0", 200], ["-5", 200], ["5000", 1000], ["1000", 1000], ["7", 7]]) {
      const [{ n }] = await rows(`SELECT count(*)::int n FROM ${FN}(NULL, NULL, ${limit})`);
      assert.equal(n, expected, `limit ${limit}`);
    }
    await db.query("RESET ROLE");
  });
  await check("the REAL sweep over the real function: repeated bounded ticks reach every missing subject past persistent failures", async () => {
    // Four more missing subjects that will keep failing, ordered BEFORE p006.
    await db.query(`INSERT INTO moderation_subject_state(subject_type, subject_id, decision_state, metadata)
      SELECT 'post', 'f' || i, 'pending_review', ${HELD} FROM generate_series(1, 4) i`);
    await db.query("SET LOCAL ROLE service_role");
    const adapter = { rpc: async (name, args) => {
      assert.equal(name, FN);
      const r = await db.query(`SELECT * FROM ${FN}($1, $2, $3)`, [args.p_after_type, args.p_after_id, args.p_limit]);
      return { data: r.rows, error: null };
    } };
    const normalize = async (type, id) => ({ subject_type: type, subject_id: id });
    const queue = async (s) => {
      if (String(s.subject_id).startsWith("f")) throw Object.assign(new Error("x"), { code: "enqueue_failed" });
      await db.query(`INSERT INTO moderation_media_jobs(subject_type, subject_id, media_url) VALUES ($1, $2, 'https://x.test/r')`, [s.subject_type, s.subject_id]);
    };
    const cursor = { after: null, page: 0 };
    const tick = () => recreateMissingMediaJobs({ db: adapter, normalize, queue, pageSize: 2, maxPages: 2, cursor }).catch((e) => ({ error: e.code, recreated: e.recreated }));
    const t1 = await tick(); // f1..f4 fail; the cursor moves past them
    assert.deepEqual(t1, { error: "missing_media_jobs_not_recreated", recreated: 0 });
    assert.deepEqual(cursor.after, { subjectType: "post", subjectId: "f4" });
    const t2 = await tick(); // p006, p007 (page 1) and v000 (page 2); the end of the set resets the cursor
    assert.deepEqual(t2, { checked: 3, recreated: 3 });
    assert.equal(cursor.after, null);
    const t3 = await tick(); // the next cycle retries the failing ones from the start (still reported)
    assert.deepEqual(t3, { error: "missing_media_jobs_not_recreated", recreated: 0 });
    const [{ n }] = await rows(`SELECT count(*)::int n FROM moderation_media_jobs WHERE subject_id IN ('p006','p007','v000')`);
    assert.equal(n, 3, "every non-failing missing subject has its job");
    assert.deepEqual((await rows(`SELECT subject_id FROM ${FN}(NULL, NULL, 200)`)).map((r) => r.subject_id), ["f1", "f2", "f3", "f4"], "only the failing ones remain, retried next cycle");
    await db.query("RESET ROLE");
  });
  await check("anon and authenticated cannot execute it; it is STABLE and SECURITY INVOKER; it runs in a READ ONLY transaction", async () => {
    for (const role of ["anon", "authenticated"]) {
      await db.query("SAVEPOINT r");
      let error = null;
      try { await db.query(`SET LOCAL ROLE ${role}`); await db.query(`SELECT * FROM ${FN}(NULL, NULL, 1)`); } catch (e) { error = e; }
      await db.query("ROLLBACK TO SAVEPOINT r");
      assert.match(String(error?.message), /permission denied for function/, role);
    }
    const [meta] = await rows(`SELECT p.provolatile, p.prosecdef, p.proconfig, has_function_privilege('service_role', p.oid, 'EXECUTE') svc,
      has_function_privilege('anon', p.oid, 'EXECUTE') anon FROM pg_proc p WHERE p.proname = $1`, [FN]);
    assert.deepEqual([meta.provolatile, meta.prosecdef, meta.svc, meta.anon], ["s", false, true, false]);
    assert.deepEqual(meta.proconfig, ["search_path=public, pg_temp"]);
  });
  await db.query("ROLLBACK");
  await db.query("BEGIN TRANSACTION READ ONLY; SET LOCAL ROLE service_role;");
  try {
    await db.query(`SELECT * FROM ${FN}(NULL, NULL, 10)`);
    checks.push({ name: "callable inside BEGIN TRANSACTION READ ONLY (writes nothing)", ok: true }); process.stdout.write("PASS callable inside BEGIN TRANSACTION READ ONLY (writes nothing)\n");
  } catch (e) { failures += 1; checks.push({ name: "read only", ok: false, message: e.message }); process.stdout.write(`FAIL read only ${e.message}\n`); }
  await db.query("ROLLBACK");
  // Rollback: drops the function; no row of either table changes.
  const before = await rows(`SELECT (SELECT count(*) FROM moderation_subject_state)::int s, (SELECT count(*) FROM moderation_media_jobs)::int j`);
  await db.query(ROLLBACK);
  const after = await rows(`SELECT (SELECT count(*) FROM moderation_subject_state)::int s, (SELECT count(*) FROM moderation_media_jobs)::int j,
    (SELECT count(*) FROM pg_proc WHERE proname = $1)::int f`, [FN]);
  if (after[0].f === 0 && after[0].s === before[0].s && after[0].j === before[0].j) {
    checks.push({ name: "rollback drops the function and changes no row", ok: true }); process.stdout.write("PASS rollback drops the function and changes no row\n");
  } else { failures += 1; checks.push({ name: "rollback", ok: false }); process.stdout.write("FAIL rollback\n"); }
} finally { await db.end().catch(() => {}); box.stop(); }
const receipt = { proof: "missingMediaJobs.pgproof", image: "postgres:17", at: new Date().toISOString(), passed: checks.filter((c) => c.ok).length, failed: failures, checks };
if (process.env.PROOF_RECEIPT) writeFileSync(process.env.PROOF_RECEIPT, JSON.stringify(receipt, null, 1) + "\n");
process.stdout.write(`${receipt.passed} passed, ${failures} failed\n`);
process.exitCode = failures ? 1 : 0;
