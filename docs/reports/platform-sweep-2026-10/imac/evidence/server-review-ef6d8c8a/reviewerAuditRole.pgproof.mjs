// PLATFORM-SWEEP migration 14 (PS-OPS-INFRA-048): the read-only audit role, on a
// disposable PostgreSQL 17. The migration runs as a NON-superuser runner with
// CREATEROLE and BYPASSRLS, as on live (r048-audit-role-prereq-results.json).
// The audit role logs in by password only (scram line for it in pg_hba), so the
// proof also shows it cannot log in before the owner sets one. No production
// connection.
//
//   node tests/auditReaderRole.pgproof.mjs        (docker, image postgres:17)
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const SQL = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8").replace(/\r/g, "");
const MIGRATION = SQL("PLATFORM_SWEEP_2026-10-30_14_audit_reader_role.sql");
const ROLLBACK = SQL("PLATFORM_SWEEP_2026-10-30_14_audit_reader_role.rollback.sql");
const box = await startDisposablePostgres("audit-role", { image: "postgres:17" });
const url = (user, password) => `postgres://${user}${password ? `:${password}` : ""}@${box.host}:${box.port}/postgres`;
const admin = new pg.Client({ connectionString: box.connectionString });
const checks = []; let failures = 0;
async function step(name, run) {
  try { await run(); checks.push({ name, ok: true }); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; checks.push({ name, ok: false, message: e.message }); process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
}
async function as(user, password, fn) {
  const c = new pg.Client({ connectionString: url(user, password) });
  await c.connect();
  try { return await fn(c); } finally { await c.end().catch(() => {}); }
}
async function rejects(promise, code) {
  try { await promise; } catch (e) { assert.equal(e.code, code, `expected ${code}, got ${e.code}: ${e.message}`); return; }
  throw new Error(`expected an error ${code}`);
}
// Disposable-only credentials (this container is destroyed at the end).
const RUNNER_PW = "runner-proof-only";
const AUDIT_PW = "audit-proof-only";

try {
  await admin.connect();
  await admin.query(`CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE ROLE runner LOGIN NOSUPERUSER CREATEROLE BYPASSRLS PASSWORD '${RUNNER_PW}';
    GRANT CREATE ON DATABASE postgres TO runner; GRANT CREATE, USAGE ON SCHEMA public TO runner;
    CREATE TYPE public.job_kind AS ENUM ('image', 'video');`);
  // The scram line makes the audit role a password login, like a real cluster.
  const hbaPath = (await admin.query("SHOW hba_file")).rows[0].hba_file;
  writeFileSync(hbaPath, "host all rora_audit_ro 127.0.0.1/32 scram-sha-256\n" + readFileSync(hbaPath,"utf8"));
  await admin.query("SELECT pg_reload_conf()");

  await as("runner", RUNNER_PW, async (c) => {
    await c.query(`CREATE TABLE public.content_reports (id bigserial PRIMARY KEY, status text NOT NULL, reason_code text NOT NULL, body text, created_at timestamptz NOT NULL);
      ALTER TABLE public.content_reports ENABLE ROW LEVEL SECURITY; ALTER TABLE public.content_reports FORCE ROW LEVEL SECURITY;
      GRANT ALL ON public.content_reports TO service_role;
      CREATE TABLE public.moderation_media_jobs (id bigserial PRIMARY KEY, kind public.job_kind NOT NULL, done boolean NOT NULL, status text NOT NULL);
      INSERT INTO public.content_reports (status, reason_code, body, created_at)
        SELECT CASE WHEN g % 3 = 0 THEN 'open' ELSE 'resolved' END, CASE WHEN g % 2 = 0 THEN 'spam' ELSE 'other' END,
               'free text body ' || g || repeat('x', 80), now() - make_interval(days => g) FROM generate_series(1, 30) g;
      INSERT INTO public.moderation_media_jobs (kind, done, status)
        SELECT CASE WHEN g % 4 = 0 THEN 'video'::public.job_kind ELSE 'image'::public.job_kind END, g % 2 = 0, 'job-' || g FROM generate_series(1, 120) g;`);
  });

  await step("migration 14 applies as the non-superuser runner (CREATEROLE, BYPASSRLS)", async () => {
    await as("runner", RUNNER_PW, (c) => c.query(MIGRATION));
  });
  await step("the role: login, no superuser/createdb/createrole/replication/bypassrls, 3 connections, no password", async () => {
    const r = (await admin.query(`SELECT rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls, rolinherit, rolconnlimit,
      rolpassword IS NULL AS no_password FROM pg_authid WHERE rolname = 'rora_audit_ro'`)).rows[0];
    assert.deepEqual(r, { rolcanlogin: true, rolsuper: false, rolcreatedb: false, rolcreaterole: false, rolreplication: false, rolbypassrls: false, rolinherit: false, rolconnlimit: 3, no_password: true });
    const s = (await admin.query(`SELECT unnest(setconfig) s FROM pg_db_role_setting WHERE setrole = 'rora_audit_ro'::regrole ORDER BY 1`)).rows.map((x) => x.s);
    assert.deepEqual(s, ["default_transaction_read_only=on", "idle_in_transaction_session_timeout=60s", "lock_timeout=2s", "statement_timeout=30s"]);
  });
  await step("before the owner sets a password, the role cannot log in", async () => {
    await rejects(as("rora_audit_ro", "anything", async () => {}), "28P01");
  });
  await admin.query(`ALTER ROLE rora_audit_ro PASSWORD '${AUDIT_PW}'`);

  await as("rora_audit_ro", AUDIT_PW, async (c) => {
    await step("sessions are read-only by default", async () => {
      assert.equal((await c.query("SHOW transaction_read_only")).rows[0].transaction_read_only, "on");
    });
    await step("no row of an application table is readable", async () => {
      await rejects(c.query("SELECT body FROM public.content_reports LIMIT 1"), "42501");
      await rejects(c.query("SELECT count(*) FROM public.moderation_media_jobs"), "42501");
    });
    await step("nothing can be written or created, even with the read-only default turned off", async () => {
      await rejects(c.query("CREATE TEMP TABLE t (x int)"), "25006");
      await c.query("SET default_transaction_read_only = off");
      await rejects(c.query("INSERT INTO public.content_reports (status, reason_code, created_at) VALUES ('open', 'spam', now())"), "42501");
      await rejects(c.query("CREATE TABLE sweep_audit.t (x int)"), "42501");
      await rejects(c.query("CREATE TABLE public.t (x int)"), "42501");
      await rejects(c.query("UPDATE sweep_audit.countable_columns SET reason = 'x'"), "42501");
      await c.query("SET default_transaction_read_only = on");
    });
    await step("the catalog is readable (grants, RLS, policies, privileges)", async () => {
      const r = (await c.query(`SELECT c.relrowsecurity, has_table_privilege('service_role', c.oid, 'SELECT') AS sr FROM pg_class c WHERE c.oid = 'public.content_reports'::regclass`)).rows[0];
      assert.deepEqual(r, { relrowsecurity: true, sr: true });
      assert.ok(Number((await c.query("SELECT count(*) n FROM pg_policies")).rows[0].n) >= 0);
    });
    await step("row_count counts every row (RLS forced, no policy) and honours a time window", async () => {
      assert.equal((await c.query("SELECT sweep_audit.row_count('public.content_reports') n")).rows[0].n, "30");
      assert.equal((await c.query("SELECT sweep_audit.row_count('public.content_reports', 'created_at', now() - interval '10 days 1 hour') n")).rows[0].n, "10");
      await rejects(c.query("SELECT sweep_audit.row_count('public.content_reports', 'status', now())"), "42804");
      await rejects(c.query("SELECT sweep_audit.row_count('public.content_reports', 'created_at', NULL)"), "22023");
    });
    await step("row_count refuses system relations and its own schema", async () => {
      await rejects(c.query("SELECT sweep_audit.row_count('pg_catalog.pg_authid')"), "42809");
      await rejects(c.query("SELECT sweep_audit.row_count('sweep_audit.countable_columns')"), "42809");
      await rejects(c.query("SELECT sweep_audit.row_count(NULL)"), "22004");
    });
    await step("value_counts: a listed text status column, an enum and a boolean", async () => {
      const st = (await c.query("SELECT value, row_count FROM sweep_audit.value_counts('public.content_reports', 'status')")).rows;
      assert.deepEqual(st, [{ value: "open", row_count: "10" }, { value: "resolved", row_count: "20" }]);
      const win = (await c.query("SELECT value, row_count FROM sweep_audit.value_counts('public.content_reports', 'reason_code', 'created_at', now() - interval '4 days 1 hour')")).rows;
      assert.deepEqual(win, [{ value: "other", row_count: "2" }, { value: "spam", row_count: "2" }]);
      const en = (await c.query("SELECT value, row_count FROM sweep_audit.value_counts('public.moderation_media_jobs', 'kind')")).rows;
      assert.deepEqual(en, [{ value: "image", row_count: "90" }, { value: "video", row_count: "30" }]);
      const bo = (await c.query("SELECT value, row_count FROM sweep_audit.value_counts('public.moderation_media_jobs', 'done')")).rows;
      assert.deepEqual(bo, [{ value: "false", row_count: "60" }, { value: "true", row_count: "60" }]);
    });
    await step("value_counts refuses an unlisted text column and a crafted column name", async () => {
      await rejects(c.query("SELECT * FROM sweep_audit.value_counts('public.content_reports', 'body')"), "42501");
      await rejects(c.query(`SELECT * FROM sweep_audit.value_counts('public.content_reports', 'status" FROM public.content_reports; --')`), "42703");
    });
    await step("the helpers are not callable directly", async () => {
      await rejects(c.query("SELECT sweep_audit.countable_relation('public.content_reports')"), "42501");
      await rejects(c.query("SELECT sweep_audit.window_predicate('public.content_reports', NULL, NULL)"), "42501");
    });
    await step("the column list is readable (names only)", async () => {
      assert.ok(Number((await c.query("SELECT count(*) n FROM sweep_audit.countable_columns")).rows[0].n) >= 20);
    });
  });

  // moderation_media_jobs.status is a real seed entry; here it holds 120 distinct
  // values, so the distinct-count guard is shown on a listed column.
  await step("a mislisted free-text column is refused by value length and by distinct-value count", async () => {
    await admin.query(`INSERT INTO sweep_audit.countable_columns VALUES ('public', 'content_reports', 'body', 'proof: deliberate mislisting')`);
    await as("rora_audit_ro", AUDIT_PW, async (c) => {
      await rejects(c.query("SELECT * FROM sweep_audit.value_counts('public.content_reports', 'body')"), "22001");
      await rejects(c.query("SELECT * FROM sweep_audit.value_counts('public.moderation_media_jobs', 'status')"), "54000");
    });
    await admin.query(`DELETE FROM sweep_audit.countable_columns WHERE reason LIKE 'proof:%'`);
  });
  await step("D-066: the backend's runtime identities have no access; the audit role does", async () => {
    const r = (await admin.query(`SELECT r.rolname,
        has_schema_privilege(r.rolname, 'sweep_audit', 'USAGE') AS usage,
        has_table_privilege(r.rolname, 'sweep_audit.countable_columns', 'SELECT') AS sel,
        has_function_privilege(r.rolname, 'sweep_audit.row_count(regclass, name, timestamptz)', 'EXECUTE') AS rc,
        has_function_privilege(r.rolname, 'sweep_audit.value_counts(regclass, name, name, timestamptz)', 'EXECUTE') AS vc
      FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated', 'service_role', 'rora_audit_ro') ORDER BY 1`)).rows;
    assert.deepEqual(r, [
      { rolname: "anon", usage: false, sel: false, rc: false, vc: false },
      { rolname: "authenticated", usage: false, sel: false, rc: false, vc: false },
      { rolname: "rora_audit_ro", usage: true, sel: true, rc: true, vc: true },
      { rolname: "service_role", usage: false, sel: false, rc: false, vc: false },
    ]);
  });
  await step("applying migration 14 twice is refused by its prerequisites", async () => {
    await rejects(as("runner", RUNNER_PW, (c) => c.query(MIGRATION)), "P0001");
  });
  await step("rollback refuses while the role holds a privilege outside sweep_audit", async () => {
    await admin.query("GRANT SELECT ON public.content_reports TO rora_audit_ro");
    await rejects(as("runner", RUNNER_PW, (c) => c.query(ROLLBACK)), "P0001");
    await admin.query("REVOKE SELECT ON public.content_reports FROM rora_audit_ro");
  });
  await step("rollback removes only the role and the schema; application rows are untouched", async () => {
    await as("runner", RUNNER_PW, (c) => c.query(ROLLBACK));
    const r = (await admin.query(`SELECT (SELECT count(*) FROM pg_roles WHERE rolname = 'rora_audit_ro') AS roles,
      (SELECT count(*) FROM pg_namespace WHERE nspname = 'sweep_audit') AS schemas,
      (SELECT count(*) FROM public.content_reports) AS reports, (SELECT count(*) FROM public.moderation_media_jobs) AS jobs`)).rows[0];
    assert.deepEqual(r, { roles: "0", schemas: "0", reports: "30", jobs: "120" });
  });
  await step("the migration re-applies cleanly after its rollback", async () => {
    await as("runner", RUNNER_PW, (c) => c.query(MIGRATION));
    assert.equal((await admin.query("SELECT count(*) n FROM pg_roles WHERE rolname = 'rora_audit_ro'")).rows[0].n, "1");
  });
} finally {
  await admin.end().catch(() => {});
  box.stop();
}
process.stdout.write(`\n${checks.length - failures}/${checks.length} checks passed\n`);
if (failures) process.exitCode = 1;
