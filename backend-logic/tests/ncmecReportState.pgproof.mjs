// Migration 44 (round 2.2.6 S-03) on a disposable PostgreSQL 17: the per-case automated CyberTipline report state.
// child_safety_cases is built from the LIVE catalog shape (columns, NOT NULL, defaults, the existing CHECKs; read
// 7 Nov 2026, evidence/round-226/catalog-s03-results.json). Synthetic rows only.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const migration = read("../scripts/sql/PLATFORM_SWEEP_2026-11-07_44_ncmec_report_state.sql");
const rollback = read("../scripts/sql/PLATFORM_SWEEP_2026-11-07_44_ncmec_report_state.rollback.sql");
const box = await startDisposablePostgres("ncmec-report-state", { image: "postgres:17" });
const db = new pg.Client({ connectionString: box.connectionString });
let checks = 0;
const check = async (name, fn) => { await fn(); checks += 1; process.stdout.write(`PASS ${name}\n`); };
const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];
// Autocommit: a refused statement changes nothing; a refused multi-statement script is rolled back.
const refused = async (sql, args, pattern) => {
  let error; try { await db.query(sql, args); } catch (e) { error = e; }
  await db.query("ROLLBACK").catch(() => {}); assert.match(String(error?.message || ""), pattern);
};
const ref = (n) => `RORA-00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
try {
  await db.connect();
  await db.query(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE TABLE public.child_safety_cases (
      case_reference text PRIMARY KEY CHECK (case_reference ~ '^RORA-[0-9a-f-]{36}$'),
      subject_type text NOT NULL, subject_id text NOT NULL,
      state text NOT NULL DEFAULT 'open' CHECK (state = ANY (ARRAY['open','assessing','awaiting_external_report','resolved','closed_no_escalation'])),
      opened_at timestamptz NOT NULL DEFAULT now(), opened_by uuid, assigned_to uuid, assessment_ref text,
      external_report_status text NOT NULL DEFAULT 'not_reported' CHECK (external_report_status = ANY (ARRAY['not_reported','reported','acknowledged'])),
      external_report_reference text, external_reported_at timestamptz, acknowledgment_reference text, acknowledged_at timestamptz,
      reported_by uuid, resolved_at timestamptz, resolution text, updated_at timestamptz NOT NULL DEFAULT now(),
      origin text CHECK (origin IS NULL OR origin = ANY (ARRAY['human_review','user_report','specialist_match','specialist_priority','legacy_automated'])),
      resolved_by uuid, acknowledged_by uuid,
      CONSTRAINT child_safety_cases_reported_has_evidence CHECK (external_report_status = 'not_reported' OR (external_report_reference IS NOT NULL AND external_reported_at IS NOT NULL)),
      CONSTRAINT child_safety_cases_resolved_has_time CHECK (state <> ALL (ARRAY['resolved','closed_no_escalation']) OR resolved_at IS NOT NULL));
    ALTER TABLE public.child_safety_cases ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON public.child_safety_cases FROM PUBLIC, anon, authenticated; GRANT SELECT ON public.child_safety_cases TO service_role;`);
  const seed = async (n, over = {}) => db.query(`INSERT INTO child_safety_cases (case_reference, subject_type, subject_id, state, origin, external_report_status, external_report_reference, external_reported_at, resolved_at)
      VALUES ($1,'upload_admission',$2,$3,$4,$5,$6,$7,$8)`, [ref(n), String(n), over.state || "awaiting_external_report", over.origin === undefined ? "specialist_match" : over.origin,
    over.reported ? "reported" : "not_reported", over.reported ? "hand-filed-1" : null, over.reported ? "2026-11-01T00:00:00Z" : null,
    ["resolved", "closed_no_escalation"].includes(over.state) ? "2026-11-02T00:00:00Z" : null]);
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) await seed(n);
  await seed(20, { origin: "user_report" }); await seed(21, { reported: true }); await seed(22, { state: "resolved" });
  const before = (await db.query("SELECT to_jsonb(c) r FROM child_safety_cases c ORDER BY 1")).rows;

  await check("applies: columns NULL/'{}', every existing row unchanged; re-applying is refused", async () => {
    await db.query(migration);
    const after = (await db.query("SELECT to_jsonb(c) - ARRAY['ncmec_report_state','ncmec_environment','ncmec_report_id','ncmec_claim_token','ncmec_lease_until','ncmec_detail','ncmec_updated_at'] r FROM child_safety_cases c ORDER BY 1")).rows;
    assert.deepEqual(after, before);
    assert.equal((await one("SELECT count(*)::int n FROM child_safety_cases WHERE ncmec_report_state IS NULL AND ncmec_detail='{}'::jsonb")).n, before.length);
    await refused(migration, [], /migration_44_already_applied/);
  });
  const claim = async (n, env = "production", lease = 600) => (await one("SELECT claim_ncmec_report_v1($1,$2,$3) v", [ref(n), env, lease])).v;
  const advance = (n, token, state, reportId = null, detail = {}) => db.query("SELECT advance_ncmec_report_v1($1,$2,$3,$4,$5) v", [ref(n), token, state, reportId, detail]);

  await check("claim: only an open, unreported known-content case; a second claim during the lease gets nothing", async () => {
    const c = await claim(1);
    assert.equal(c.state, "claimed"); assert.equal(c.reclaimed, false); assert.ok(c.token);
    assert.equal(await claim(1), null, "live lease");
    for (const n of [20, 21, 22]) assert.equal(await claim(n), null, `not eligible ${n}`);
    assert.equal(await claim(999), null, "unknown case");
    await refused("SELECT claim_ncmec_report_v1($1,'staging',600)", [ref(2)], /ncmec_environment_invalid/);
  });

  await check("advance: the happy path to a finished PRODUCTION report records the NCMEC report id on the case", async () => {
    const { token } = await claim(2);
    await advance(2, token, "opened", "NCMEC-REPORT-2", { openedAt: "x" });
    await advance(2, token, "uploaded", null, { fileId: "F-1" });
    await advance(2, token, "described", "NCMEC-REPORT-2");
    await advance(2, token, "finished", "NCMEC-REPORT-2");
    const row = await one("SELECT * FROM child_safety_cases WHERE case_reference=$1", [ref(2)]);
    assert.equal(row.ncmec_report_state, "finished"); assert.equal(row.ncmec_claim_token, null); assert.equal(row.ncmec_lease_until, null);
    assert.equal(row.external_report_status, "reported"); assert.equal(row.external_report_reference, "NCMEC-REPORT-2"); assert.ok(row.external_reported_at);
    assert.equal(row.state, "awaiting_external_report"); assert.deepEqual(row.ncmec_detail, { openedAt: "x", fileId: "F-1" });
    assert.equal(await claim(2), null, "a finished case is never claimed again");
  });

  await check("a finished TEST-environment report changes nothing about the case's real reporting", async () => {
    const { token } = await claim(3, "test");
    for (const [s, r] of [["opened", "T-3"], ["uploaded", null], ["described", null], ["finished", null]]) await advance(3, token, s, r);
    const row = await one("SELECT * FROM child_safety_cases WHERE case_reference=$1", [ref(3)]);
    assert.equal(row.ncmec_report_state, "finished"); assert.equal(row.ncmec_environment, "test");
    assert.equal(row.external_report_status, "not_reported"); assert.equal(row.external_report_reference, null);
  });

  await check("fencing: a wrong token, an invalid transition, a skipped step, a changed or missing report id are refused", async () => {
    const { token } = await claim(4);
    await refused("SELECT advance_ncmec_report_v1($1,gen_random_uuid(),'opened','R4')", [ref(4)], /ncmec_claim_lost/);
    await refused("SELECT advance_ncmec_report_v1($1,$2,'uploaded')", [ref(4), token], /ncmec_transition_invalid/);
    await refused("SELECT advance_ncmec_report_v1($1,$2,'opened',NULL)", [ref(4), token], /ncmec_report_id_required/);
    await advance(4, token, "opened", "R4");
    await refused("SELECT advance_ncmec_report_v1($1,$2,'uploaded','OTHER')", [ref(4), token], /ncmec_report_id_mismatch/);
    await refused("SELECT advance_ncmec_report_v1($1,$2,'opened','R4')", [ref(4), token], /ncmec_transition_invalid/);
    await advance(4, token, "manual", null, { failure: "fixture" });
    await refused("SELECT advance_ncmec_report_v1($1,$2,'uploaded')", [ref(4), token], /ncmec_claim_lost/);
    assert.equal((await one("SELECT ncmec_report_state s FROM child_safety_cases WHERE case_reference=$1", [ref(4)])).s, "manual");
    assert.equal(await claim(4), null, "manual is terminal");
  });

  await check("crash recovery: an expired lease is listed and reclaimed ONCE with the stored state, report id and detail", async () => {
    const first = await claim(5, "production", 30);
    await advance(5, first.token, "opened", "R5", { publiclyAvailable: false });
    await db.query("UPDATE child_safety_cases SET ncmec_lease_until=clock_timestamp()-interval '1 second' WHERE case_reference=$1", [ref(5)]);
    assert.deepEqual((await db.query("SELECT * FROM list_stale_ncmec_reports_v1(10)")).rows, [{ case_reference: ref(5), ncmec_report_state: "opened", ncmec_environment: "production" }]);
    assert.equal(await claim(5, "test"), null, "another environment never reclaims it");
    const again = await claim(5);
    assert.equal(again.reclaimed, true); assert.equal(again.state, "opened"); assert.equal(again.reportId, "R5"); assert.deepEqual(again.detail, { publiclyAvailable: false });
    assert.notEqual(again.token, first.token);
    assert.equal(await claim(5), null, "only one reclaim while its lease lives");
    await refused("SELECT advance_ncmec_report_v1($1,$2,'manual')", [ref(5), first.token], /ncmec_claim_lost/);
  });

  await check("a report recorded by hand meanwhile is never overwritten by an automated finish", async () => {
    const { token } = await claim(6);
    for (const [s, r] of [["opened", "R6"], ["uploaded", null], ["described", null]]) await advance(6, token, s, r);
    await db.query("UPDATE child_safety_cases SET external_report_status='reported', external_report_reference='hand-6', external_reported_at=now() WHERE case_reference=$1", [ref(6)]);
    await advance(6, token, "finished", null);
    const row = await one("SELECT * FROM child_safety_cases WHERE case_reference=$1", [ref(6)]);
    assert.equal(row.external_report_reference, "hand-6"); assert.equal(row.ncmec_report_id, "R6");
  });

  await check("two claims at the same moment from two connections: exactly one wins", async () => {
    const a = new pg.Client({ connectionString: box.connectionString }), b = new pg.Client({ connectionString: box.connectionString });
    await a.connect(); await b.connect();
    try {
      const results = await Promise.all([a, b].map((c) => c.query("SELECT claim_ncmec_report_v1($1,'production',600) v", [ref(7)]).then((r) => r.rows[0].v)));
      assert.equal(results.filter(Boolean).length, 1);
    } finally { await a.end(); await b.end(); }
  });

  await check("constraints: a state without an environment, an unknown state, a detail that is not an object are refused", async () => {
    await refused("UPDATE child_safety_cases SET ncmec_report_state='claimed' WHERE case_reference=$1", [ref(8)], /ncmec_environment_check/);
    await refused("UPDATE child_safety_cases SET ncmec_report_state='sent', ncmec_environment='test' WHERE case_reference=$1", [ref(8)], /ncmec_state_check/);
    await refused("UPDATE child_safety_cases SET ncmec_detail='[]' WHERE case_reference=$1", [ref(8)], /ncmec_detail_check/);
  });

  await check("D-066-style runtime: service_role executes the functions; anon and authenticated cannot", async () => {
    for (const role of ["anon", "authenticated"]) {
      for (const fn of ["claim_ncmec_report_v1(text,text,integer)", "advance_ncmec_report_v1(text,uuid,text,text,jsonb,integer)", "list_stale_ncmec_reports_v1(integer)"]) {
        assert.equal((await one("SELECT has_function_privilege($1,$2,'EXECUTE') ok", [role, fn])).ok, false, `${role} ${fn}`);
      }
    }
    await db.query("BEGIN"); await db.query("SET LOCAL ROLE service_role");
    const c = (await one("SELECT claim_ncmec_report_v1($1,'production',600) v", [ref(8)])).v;
    const listed = (await db.query("SELECT * FROM list_stale_ncmec_reports_v1(5)")).rowCount;
    const readable = (await one("SELECT ncmec_report_state s FROM child_safety_cases WHERE case_reference=$1", [ref(8)])).s;
    await db.query("ROLLBACK");
    assert.ok(c?.token); assert.equal(listed, 0); assert.equal(readable, "claimed");
  });

  await check("rollback drops the functions only; every column, state and report id stays", async () => {
    const kept = (await db.query("SELECT case_reference, ncmec_report_state, ncmec_report_id, external_report_reference FROM child_safety_cases ORDER BY 1")).rows;
    await db.query(rollback);
    assert.equal((await one("SELECT count(*)::int n FROM pg_proc WHERE proname LIKE '%ncmec%'")).n, 0);
    assert.deepEqual((await db.query("SELECT case_reference, ncmec_report_state, ncmec_report_id, external_report_reference FROM child_safety_cases ORDER BY 1")).rows, kept);
    assert.ok(kept.some((r) => r.ncmec_report_id === "NCMEC-REPORT-2"));
  });
  process.stdout.write(`${JSON.stringify({ pass: true, checks })}\n`);
} finally {
  await db.end().catch(() => {});
  await box.stop();
}
