// PLATFORM-SWEEP migration 21 (release 2.1; O-15 / PS-STORE-IOS-703): revoke anon/authenticated on
// public.oauth_identities, then add the TRACK_B Apple token column. Disposable PostgreSQL 17 rebuilt from the
// LIVE read-only catalog read of 31 Oct (docs/reports/platform-sweep-2026-10/server/evidence/release-2-1/
// oauth-identities-usage-results.json): the table's live columns, RLS on, the owner_select/owner_delete
// policies for authenticated, and the exact ACL (anon SELECT+MAINTAIN; authenticated SELECT+DELETE+MAINTAIN;
// service_role ALL). Then the exact migration and rollback files. No production connection.
//
// PS-SEC-DB-721 (iMac review of 37f15ac0): the rollback must take the table lock BEFORE its token guard and
// keep it through the DROP and the ACL restoration. The last steps run the exact rollback (one query) against a
// service_role token write still in flight, at every isolation level; time out behind a writer that stays open;
// run the file statement by statement to show the lock is held from LOCK to COMMIT while a later writer waits;
// and a control with the LOCK line removed reproduces the race, so these steps discriminate.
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
const writer = new pg.Client({ connectionString: box.connectionString });
const reverter = new pg.Client({ connectionString: box.connectionString });
const LOCK_LINE = "LOCK TABLE public.oauth_identities IN ACCESS EXCLUSIVE MODE;";
// Split a migration file into its top-level statements (comment and blank lines outside $$ dropped).
function statements(text) {
  const out = []; let cur = ""; let inDollar = false;
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (!inDollar && (t === "" || t.startsWith("--"))) continue;
    cur += `${line}\n`;
    if (((line.match(/\$\$/g) || []).length) % 2 === 1) inDollar = !inDollar;
    if (!inDollar && t.endsWith(";")) { out.push(cur.trim()); cur = ""; }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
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
  await db.connect(); await writer.connect(); await reverter.connect();
  const reverterPid = (await reverter.query("SELECT pg_backend_pid() AS pid")).rows[0].pid;
  const writerPid = (await writer.query("SELECT pg_backend_pid() AS pid")).rows[0].pid;
  const lockState = async (pid) => (await db.query(`SELECT bool_or(granted) AS granted, bool_or(NOT granted) AS waiting FROM pg_locks
    WHERE pid = $1 AND locktype = 'relation' AND relation = 'public.oauth_identities'::regclass AND mode = $2`,
    [pid, pid === reverterPid ? "AccessExclusiveLock" : "RowExclusiveLock"])).rows[0];
  async function until(pred, what) {
    for (let i = 0; i < 300; i += 1) { if (await pred()) return; await new Promise((r) => setTimeout(r, 10)); }
    throw new Error(`timed out waiting for: ${what}`);
  }
  const tokens = async () => (await db.query("SELECT count(*)::int n FROM public.oauth_identities WHERE provider_refresh_token_enc IS NOT NULL")).rows[0].n;
  // A runtime Apple token write, as the backend's service_role, left uncommitted.
  async function startWrite() {
    await writer.query("BEGIN; SET LOCAL ROLE service_role;");
    await writer.query("UPDATE public.oauth_identities SET provider_refresh_token_enc = 'synthetic-sealed' WHERE provider = 'apple'");
  }
  const settle = (p) => p.then(() => ({ ok: true }), (e) => ({ ok: false, code: e.code, message: e.message }));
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
  await step("721: the rollback file takes the table lock first and holds it to COMMIT (statement order pinned)", async () => {
    const order = statements(ROLLBACK).map((x) => x.split("\n")[0]);
    assert.deepEqual(order, ["BEGIN;", "SET LOCAL lock_timeout = '5s';", LOCK_LINE, "DO $$",
      "ALTER TABLE public.oauth_identities DROP COLUMN provider_refresh_token_enc;",
      "GRANT SELECT, MAINTAIN ON TABLE public.oauth_identities TO anon;",
      "GRANT SELECT, DELETE, MAINTAIN ON TABLE public.oauth_identities TO authenticated;", "COMMIT;"]);
    assert.equal(await hasColumn(), true); assert.equal(await tokens(), 0);
  });

  for (const iso of ["read committed", "repeatable read", "serializable"]) {
    await step(`721: a token write in flight when the exact rollback starts (${iso}): the rollback waits at its LOCK, the write commits, the guard refuses, column and value kept`, async () => {
      await db.query("UPDATE public.oauth_identities SET provider_refresh_token_enc = NULL");
      await reverter.query(`SET SESSION CHARACTERISTICS AS TRANSACTION ISOLATION LEVEL ${iso.toUpperCase()}`);
      await startWrite();
      const pending = settle(reverter.query(ROLLBACK));
      await until(async () => (await lockState(reverterPid)).waiting === true, "rollback waiting for its ACCESS EXCLUSIVE lock");
      await writer.query("COMMIT");
      const r = await pending;
      await reverter.query("ROLLBACK").catch(() => {});
      await reverter.query("SET SESSION CHARACTERISTICS AS TRANSACTION ISOLATION LEVEL READ COMMITTED");
      assert.equal(r.ok, false, "rollback must refuse"); assert.equal(r.code, "P0001"); assert.match(r.message, /tokens are stored/);
      assert.equal(await hasColumn(), true); assert.equal(await tokens(), 1);
      assert.deepEqual(await roleAcl(["anon", "authenticated"]), []);
    });
  }

  await step("721: a writer that stays open past lock_timeout makes the rollback fail (55P03) with nothing changed; its write is kept on commit", async () => {
    await db.query("UPDATE public.oauth_identities SET provider_refresh_token_enc = NULL");
    await startWrite();
    const r = await settle(reverter.query(ROLLBACK));
    await reverter.query("ROLLBACK").catch(() => {});
    assert.equal(r.ok, false); assert.equal(r.code, "55P03");
    assert.equal(await hasColumn(), true); assert.deepEqual(await roleAcl(["anon", "authenticated"]), []);
    await writer.query("COMMIT");
    assert.equal(await tokens(), 1);
  });

  await step("721: statement by statement, the lock is held from LOCK through the DROP and both GRANTs; a writer started after LOCK waits, then finds no column (42703); the exact ACL returns", async () => {
    await db.query("UPDATE public.oauth_identities SET provider_refresh_token_enc = NULL");
    const parts = statements(ROLLBACK);
    const lockAt = parts.indexOf(LOCK_LINE);
    assert.ok(lockAt > 0 && lockAt < parts.findIndex((x) => x.startsWith("DO $$")));
    let late = null;
    for (let i = 0; i < parts.length - 1; i += 1) {
      await reverter.query(parts[i]);
      if (i < lockAt) continue;
      assert.equal((await lockState(reverterPid)).granted, true, `lock held after: ${parts[i].split("\n")[0]}`);
      if (i === lockAt) {
        await writer.query("BEGIN; SET LOCAL ROLE service_role;");
        late = settle(writer.query("UPDATE public.oauth_identities SET provider_refresh_token_enc = 'synthetic-late' WHERE provider = 'apple'"));
        await until(async () => (await lockState(writerPid)).waiting === true, "late writer waiting");
      } else {
        assert.equal((await lockState(writerPid)).waiting, true, `late writer still waiting after: ${parts[i].split("\n")[0]}`);
      }
    }
    await reverter.query(parts[parts.length - 1]);
    const w = await late;
    await writer.query("ROLLBACK").catch(() => {});
    assert.equal(w.ok, false); assert.equal(w.code, "42703");
    assert.equal(await hasColumn(), false);
    assert.deepEqual(await roleAcl(["anon", "authenticated"]), baseline);
    const again = await run(MIGRATION);
    assert.equal(again.ok, true, again.message); assert.equal(await tokens(), 0);
  });

  await step("721 control: the same file with the LOCK line removed (the reviewed 37f15ac0 order) loses the in-flight token, so the steps above discriminate", async () => {
    const unlocked = ROLLBACK.replace(`${LOCK_LINE}\n`, "");
    assert.notEqual(unlocked, ROLLBACK);
    await startWrite();
    const pending = settle(reverter.query(unlocked));
    await until(async () => (await lockState(reverterPid)).waiting === true, "unlocked rollback waiting at its DROP");
    await writer.query("COMMIT");
    const r = await pending;
    await reverter.query("ROLLBACK").catch(() => {});
    assert.equal(r.ok, true, "without the lock the guard passes"); assert.equal(await hasColumn(), false, "and the populated column is dropped");
    const again = await run(MIGRATION);
    assert.equal(again.ok, true, again.message);
  });
} finally {
  for (const c of [writer, reverter]) { await c.query("ROLLBACK").catch(() => {}); await c.end().catch(() => {}); }
  await db.end().catch(() => {});
  await box.stop();
}
process.stdout.write(failures ? `\nmigration21OauthIdentities.pgproof: ${failures} FAILED\n` : "\nmigration21OauthIdentities.pgproof: all checks passed\n");
process.exit(failures ? 1 : 0);
