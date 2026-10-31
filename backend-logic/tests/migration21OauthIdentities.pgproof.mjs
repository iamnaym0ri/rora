// PLATFORM-SWEEP migration 21 (release 2.1; O-15 / PS-STORE-IOS-703): revoke anon/authenticated on
// public.oauth_identities, then add the TRACK_B Apple token column. Disposable PostgreSQL 17 rebuilt from the
// LIVE read-only catalog read of 31 Oct (docs/reports/platform-sweep-2026-10/server/evidence/release-2-1/
// oauth-identities-usage-results.json): the table's live columns, RLS on, the owner_select/owner_delete
// policies for authenticated, and the exact ACL (anon SELECT+MAINTAIN; authenticated SELECT+DELETE+MAINTAIN;
// service_role ALL). Then the exact migration and rollback files. No production connection.
//
//   node tests/migration21OauthIdentities.pgproof.mjs        (docker, image postgres:17)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const SQL = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8").replace(/\r/g, "");
const MIGRATION = SQL("PLATFORM_SWEEP_2026-10-31_21_oauth_identities_apple_column.sql");
const ROLLBACK = SQL("PLATFORM_SWEEP_2026-10-31_21_oauth_identities_apple_column.rollback.sql");
const TRACK_B = SQL("TRACK_B_2026-09-22_apple_revocation_token.sql");
const LIVE = JSON.parse(readFileSync(new URL("../../docs/reports/platform-sweep-2026-10/server/evidence/release-2-1/oauth-identities-usage-results.json", import.meta.url), "utf8")).result;

const box = await startDisposablePostgres("migration-21", { image: "postgres:17" });
const db = new pg.Client({ connectionString: box.connectionString });
let failures = 0;
async function step(name, run) {
  try { await run(); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
}
const acl = async () => (await db.query(`SELECT r.rolname || ':' || a.privilege_type AS p FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) a
  JOIN pg_roles r ON r.oid = a.grantee WHERE c.oid = 'public.oauth_identities'::regclass ORDER BY 1`)).rows.map((x) => x.p);
const roleAcl = async (roles) => (await acl()).filter((p) => roles.includes(p.split(":")[0]));
const hasColumn = async () => (await db.query(`SELECT count(*)::int n FROM pg_attribute WHERE attrelid='public.oauth_identities'::regclass
  AND attname='provider_refresh_token_enc' AND NOT attisdropped`)).rows[0].n === 1;
async function run(sql) {
  try { await db.query(sql); return { ok: true }; }
  catch (e) { await db.query("ROLLBACK").catch(() => {}); return { ok: false, message: e.message, code: e.code }; }
}
async function asRole(role, sql) {
  await db.query("BEGIN"); await db.query(`SET LOCAL ROLE ${role}`);
  try { const r = await db.query(sql); await db.query("ROLLBACK"); return { ok: true, rows: r.rows }; }
  catch (e) { await db.query("ROLLBACK"); return { ok: false, code: e.code }; }
}

try {
  await db.connect();
  // The live shape (columns from the owner receipt §A; ACL and policies from the live catalog read).
  await db.query(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE FUNCTION public.get_app_user_id() RETURNS bigint LANGUAGE sql STABLE AS 'SELECT 1::bigint';
    GRANT EXECUTE ON FUNCTION public.get_app_user_id() TO anon, authenticated, service_role;
    CREATE TABLE public.oauth_identities (id bigserial PRIMARY KEY, user_id bigint NOT NULL, provider text NOT NULL,
      provider_user_id text NOT NULL, email text, created_at timestamptz NOT NULL DEFAULT now(), email_enc text, email_bidx text);
    ALTER TABLE public.oauth_identities ENABLE ROW LEVEL SECURITY;
    CREATE POLICY owner_select ON public.oauth_identities AS PERMISSIVE FOR SELECT TO authenticated USING (user_id = get_app_user_id());
    CREATE POLICY owner_delete ON public.oauth_identities AS PERMISSIVE FOR DELETE TO authenticated USING (user_id = get_app_user_id());
    GRANT ALL ON public.oauth_identities TO service_role;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    INSERT INTO public.oauth_identities (user_id, provider, provider_user_id) VALUES (1, 'apple', 'a1'), (2, 'google', 'g2');`);
  for (const row of LIVE.tableAcl.rows.filter((r) => ["anon", "authenticated"].includes(r.grantee))) {
    await db.query(`GRANT ${row.priv} ON public.oauth_identities TO ${row.grantee}`);
  }
  const baseline = await roleAcl(["anon", "authenticated"]);

  await step("baseline equals the live ACL (anon SELECT+MAINTAIN, authenticated SELECT+DELETE+MAINTAIN) and authenticated reads its own row", async () => {
    assert.deepEqual(baseline, ["anon:MAINTAIN", "anon:SELECT", "authenticated:DELETE", "authenticated:MAINTAIN", "authenticated:SELECT"]);
    const r = await asRole("authenticated", "SELECT provider FROM public.oauth_identities");
    assert.equal(r.ok, true); assert.deepEqual(r.rows, [{ provider: "apple" }]);
    assert.equal(await hasColumn(), false);
  });

  await step("drift guard: an extra anon privilege makes the migration refuse with nothing changed", async () => {
    await db.query("GRANT INSERT ON public.oauth_identities TO anon");
    const r = await run(MIGRATION);
    assert.equal(r.ok, false); assert.match(r.message, /drifted/);
    assert.equal(await hasColumn(), false);
    assert.ok((await roleAcl(["anon"])).includes("anon:SELECT"));
    await db.query("REVOKE INSERT ON public.oauth_identities FROM anon");
    assert.deepEqual(await roleAcl(["anon", "authenticated"]), baseline);
  });

  await step("apply: anon and authenticated hold no privilege; service_role unchanged; policies unchanged", async () => {
    const before = await roleAcl(["service_role", "postgres"]);
    const r = await run(MIGRATION);
    assert.equal(r.ok, true, r.message);
    assert.deepEqual(await roleAcl(["anon", "authenticated"]), []);
    assert.deepEqual(await roleAcl(["service_role", "postgres"]), before);
    for (const role of ["anon", "authenticated"]) for (const p of ["SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER", "MAINTAIN"]) {
      assert.equal((await db.query(`SELECT has_table_privilege($1, 'public.oauth_identities', $2) v`, [role, p])).rows[0].v, false, `${role} ${p}`);
    }
    assert.equal((await db.query("SELECT count(*)::int n FROM pg_policies WHERE tablename='oauth_identities'")).rows[0].n, 2);
  });

  await step("the column is the TRACK_B column: text, nullable, its exact comment; existing rows keep NULL", async () => {
    const c = (await db.query(`SELECT a.atttypid::regtype::text t, a.attnotnull nn, col_description(a.attrelid, a.attnum) d FROM pg_attribute a
      WHERE a.attrelid='public.oauth_identities'::regclass AND a.attname='provider_refresh_token_enc'`)).rows[0];
    assert.equal(c.t, "text"); assert.equal(c.nn, false);
    const comment = /COMMENT ON COLUMN public\.oauth_identities\.provider_refresh_token_enc IS\s+'([^']+)'\s+'([^']+)';/.exec(TRACK_B);
    assert.ok(comment, "TRACK_B comment parsed"); assert.equal(c.d, comment[1] + comment[2]);
    assert.equal((await db.query("SELECT count(*)::int n FROM public.oauth_identities WHERE provider_refresh_token_enc IS NOT NULL")).rows[0].n, 0);
  });

  await step("D-066 shape: service_role reads and writes the new column; anon and authenticated are refused (42501)", async () => {
    const read = await asRole("service_role", "SELECT id, provider_refresh_token_enc FROM public.oauth_identities ORDER BY id");
    assert.equal(read.ok, true); assert.equal(read.rows.length, 2);
    const write = await asRole("service_role", "UPDATE public.oauth_identities SET provider_refresh_token_enc='sealed' WHERE provider='apple' RETURNING id");
    assert.equal(write.ok, true); assert.equal(write.rows.length, 1);
    for (const role of ["anon", "authenticated"]) {
      assert.equal((await asRole(role, "SELECT provider_refresh_token_enc FROM public.oauth_identities")).code, "42501", role);
      assert.equal((await asRole(role, "SELECT id FROM public.oauth_identities")).code, "42501", role);
      assert.equal((await asRole(role, "DELETE FROM public.oauth_identities")).code, "42501", role);
    }
  });

  await step("re-running the migration refuses (already applied) and changes nothing", async () => {
    const r = await run(MIGRATION);
    assert.equal(r.ok, false); assert.match(r.message, /already exists/);
    assert.equal(await hasColumn(), true); assert.deepEqual(await roleAcl(["anon", "authenticated"]), []);
  });

  await step("rollback refuses while a token is stored, and changes nothing", async () => {
    await db.query("UPDATE public.oauth_identities SET provider_refresh_token_enc='sealed' WHERE provider='apple'");
    const r = await run(ROLLBACK);
    assert.equal(r.ok, false); assert.match(r.message, /tokens are stored/);
    assert.equal(await hasColumn(), true); assert.deepEqual(await roleAcl(["anon", "authenticated"]), []);
    assert.equal((await db.query("SELECT count(*)::int n FROM public.oauth_identities WHERE provider_refresh_token_enc IS NOT NULL")).rows[0].n, 1);
  });

  await step("rollback with no token: the column is dropped and the exact prior ACL returns; rows are kept", async () => {
    await db.query("UPDATE public.oauth_identities SET provider_refresh_token_enc=NULL");
    const r = await run(ROLLBACK);
    assert.equal(r.ok, true, r.message);
    assert.equal(await hasColumn(), false);
    assert.deepEqual(await roleAcl(["anon", "authenticated"]), baseline);
    assert.equal((await db.query("SELECT count(*)::int n FROM public.oauth_identities")).rows[0].n, 2);
  });

  await step("a second rollback refuses; forward after rollback works", async () => {
    const r = await run(ROLLBACK);
    assert.equal(r.ok, false); assert.match(r.message, /absent/);
    const again = await run(MIGRATION);
    assert.equal(again.ok, true, again.message);
    assert.equal(await hasColumn(), true); assert.deepEqual(await roleAcl(["anon", "authenticated"]), []);
  });
} finally {
  await db.end().catch(() => {});
  await box.stop();
}
process.stdout.write(failures ? `\nmigration21OauthIdentities.pgproof: ${failures} FAILED\n` : "\nmigration21OauthIdentities.pgproof: all checks passed\n");
process.exit(failures ? 1 : 0);
