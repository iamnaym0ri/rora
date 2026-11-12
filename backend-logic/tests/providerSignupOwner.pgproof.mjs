// Release 2.2.16 migration 52 (owner brief 12 Nov 2026, "provider sign-up straight to profile setup").
// Disposable PostgreSQL 17 with the LIVE shape of pending_signups read from production (read-only catalog read,
// 12 Nov, diag/signup-catalog*.txt): its columns and defaults, its CHECK, primary key and indexes, RLS on with no
// policy, and its table grants (anon/authenticated SELECT+MAINTAIN, service_role all). Then the exact migration,
// verify and rollback files. No production connection.
//
//   node tests/providerSignupOwner.pgproof.mjs                       (docker, image postgres:17)
//   node tests/providerSignupOwner.pgproof.mjs --without-migration   (RED: the same expectations on the live table)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const SQL = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8").replace(/\r/g, "");
const MIGRATION = SQL("PLATFORM_SWEEP_2026-11-12_52_provider_signup_owner.sql");
const VERIFY = SQL("PLATFORM_SWEEP_2026-11-12_52_provider_signup_owner.verify.sql");
const ROLLBACK = SQL("PLATFORM_SWEEP_2026-11-12_52_provider_signup_owner.rollback.sql");
const WITHOUT_MIGRATION = process.argv.includes("--without-migration");

const SCHEMA = `
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE TABLE public.pending_signups (
  token uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY, flow text NOT NULL, email text, password_hash text,
  provider text, provider_user_id text, provider_email_verified boolean NOT NULL DEFAULT false,
  email_verified boolean NOT NULL DEFAULT false, name text, created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + '00:30:00'::interval), email_enc text, email_bidx text,
  CONSTRAINT pending_signups_email_present CHECK ((email IS NOT NULL) OR (email_enc IS NOT NULL)));
CREATE INDEX idx_pending_signups_email ON public.pending_signups USING btree (lower(email), created_at DESC);
CREATE INDEX idx_pending_signups_expires ON public.pending_signups USING btree (expires_at);
CREATE INDEX pending_signups_email_bidx_idx ON public.pending_signups USING btree (email_bidx, created_at DESC) WHERE (email_bidx IS NOT NULL);
ALTER TABLE public.pending_signups ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.pending_signups FROM PUBLIC;
GRANT SELECT, MAINTAIN ON public.pending_signups TO anon, authenticated;
GRANT ALL ON public.pending_signups TO service_role;
INSERT INTO public.pending_signups (flow, email, password_hash) VALUES ('email', 'existing-email@invalid.example', 'hash');
INSERT INTO public.pending_signups (flow, email, provider, provider_user_id, provider_email_verified, email_verified)
  VALUES ('oauth', 'existing-oauth@invalid.example', 'discord', 'discord-1', true, true);`;

const box = await startDisposablePostgres("migration-52", { image: "postgres:17" });
const db = new pg.Client({ connectionString: box.connectionString });
let failures = 0;
async function step(name, run) {
  try { await run(); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
}
// The API's own writes, as the API's identity (service_role), each in its own transaction.
async function asService(sql, params = []) {
  await db.query("BEGIN"); await db.query("SET LOCAL ROLE service_role");
  try { const r = await db.query(sql, params); await db.query("COMMIT"); return { ok: true, rows: r.rows, n: r.rowCount }; }
  catch (e) { await db.query("ROLLBACK"); return { ok: false, code: e.code, message: e.message }; }
}
async function asRole(role, sql) {
  await db.query("BEGIN"); await db.query(`SET LOCAL ROLE ${role}`);
  try { const r = await db.query(sql); await db.query("ROLLBACK"); return { ok: true, rows: r.rows }; }
  catch (e) { await db.query("ROLLBACK"); return { ok: false, code: e.code }; }
}
const verify = async () => { try { await db.query(VERIFY); return true; } catch (e) { await db.query("ROLLBACK").catch(() => {}); return e.message; } };
const columns = async () => (await db.query(`SELECT column_name FROM information_schema.columns
  WHERE table_schema='public' AND table_name='pending_signups' ORDER BY ordinal_position`)).rows.map((r) => r.column_name);
const BROWSER = "a".repeat(64);
const APP = "b".repeat(64);

try {
  await db.connect();
  await db.query(SCHEMA);
  const before = await columns();

  await step("before: the verify file fails closed on the live table", async () => {
    assert.match(String(await verify()), /migration_52_verify_columns/);
  });

  if (!WITHOUT_MIGRATION) await db.query(MIGRATION);
  else process.stdout.write("NOTE --without-migration: the expectations below run against the LIVE table (RED)\n");

  await step("after: the verify file passes (catalog, unchanged access, and the service_role runtime round trip)", async () => {
    assert.equal(await verify(), true);
  });
  await step("after: exactly two new nullable columns; existing rows untouched (both NULL)", async () => {
    assert.deepEqual(await columns(), [...before, "owner_key", "provider_birth_date_enc"]);
    const rows = (await db.query("SELECT flow, owner_key, provider_birth_date_enc FROM public.pending_signups ORDER BY flow")).rows;
    assert.deepEqual(rows, [{ flow: "email", owner_key: null, provider_birth_date_enc: null }, { flow: "oauth", owner_key: null, provider_birth_date_enc: null }]);
  });
  await step("after: the API's provider signup write, owner move (browser -> app) and under-age purge by owner", async () => {
    const created = await asService(`INSERT INTO public.pending_signups (flow, email, provider, provider_user_id, provider_email_verified, email_verified, owner_key, provider_birth_date_enc)
      VALUES ('oauth', 'new@invalid.example', 'google', 'google-9', true, true, $1, 'sealed') RETURNING token`, [BROWSER]);
    assert.equal(created.ok, true, created.message);
    const token = created.rows[0].token;
    assert.equal((await asService("UPDATE public.pending_signups SET owner_key=$1 WHERE token=$2 AND flow='oauth' RETURNING token", [APP, token])).n, 1);
    const purged = await asService("DELETE FROM public.pending_signups WHERE owner_key=$1 AND flow='oauth' RETURNING provider, provider_user_id", [APP]);
    assert.deepEqual(purged.rows, [{ provider: "google", provider_user_id: "google-9" }]);
    assert.equal((await db.query("SELECT count(*)::int AS n FROM public.pending_signups")).rows[0].n, 2);
  });
  await step("after: an owner that is not a 64-hex session key is refused (23514)", async () => {
    for (const bad of ["", "A".repeat(64), "a".repeat(63), "session-id-in-clear"]) {
      const r = await asService("INSERT INTO public.pending_signups (flow, email, owner_key) VALUES ('oauth', 'x@invalid.example', $1)", [bad]);
      assert.equal(r.code, "23514", bad);
    }
  });
  await step("after: a provider birthday only on a provider signup that has an owner (23514 otherwise)", async () => {
    const onEmail = await asService("INSERT INTO public.pending_signups (flow, email, owner_key, provider_birth_date_enc) VALUES ('email', 'x@invalid.example', $1, 'sealed')", [BROWSER]);
    assert.equal(onEmail.code, "23514");
    const noOwner = await asService("INSERT INTO public.pending_signups (flow, email, provider_birth_date_enc) VALUES ('oauth', 'x@invalid.example', 'sealed')");
    assert.equal(noOwner.code, "23514");
  });
  await step("after: anon and authenticated still read zero rows (RLS, no policy) and cannot write", async () => {
    for (const role of ["anon", "authenticated"]) {
      const read = await asRole(role, "SELECT owner_key, provider_birth_date_enc FROM public.pending_signups");
      assert.deepEqual(read, { ok: true, rows: [] }, role);
      const write = await asRole(role, "UPDATE public.pending_signups SET owner_key = NULL");
      assert.equal(write.code, "42501", role);
    }
  });

  if (!WITHOUT_MIGRATION) {
    await step("rollback: the live table again (columns, constraints and index gone; verify fails closed)", async () => {
      await db.query(ROLLBACK);
      assert.deepEqual(await columns(), before);
      const extra = (await db.query(`SELECT count(*)::int AS n FROM pg_constraint WHERE conrelid='public.pending_signups'::regclass
        AND conname IN ('pending_signups_owner_key_shape','pending_signups_provider_birthday_scope')`)).rows[0].n;
      assert.equal(extra, 0);
      assert.equal((await db.query("SELECT to_regclass('public.pending_signups_owner_key_idx') AS i")).rows[0].i, null);
      assert.match(String(await verify()), /migration_52_verify_columns/);
    });
    await step("re-apply: the migration runs twice over its own result", async () => {
      await db.query(MIGRATION); await db.query(MIGRATION);
      assert.equal(await verify(), true);
    });
  }
} finally {
  await db.end().catch(() => {});
  box.stop();
}
process.stdout.write(failures ? `\n${failures} step(s) FAILED\n` : "\nALL PASS\n");
process.exit(failures ? 1 : 0);
