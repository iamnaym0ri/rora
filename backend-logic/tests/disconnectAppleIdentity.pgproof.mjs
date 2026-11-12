// Release 2.2.15 migration 51 (owner brief 12 Nov 2026, root cause D): Settings → Disconnect for Apple.
// Disposable PostgreSQL 17 with the LIVE shape read from production (read-only catalog read, 12 Nov): the
// oauth_identities and user_connectors columns and constraints, the function's live definition (identical to
// scripts/repairVerseHub.mjs `disconnectSql`), its owner, SECURITY DEFINER, pinned search_path and ACL
// (postgres + service_role EXECUTE only). Then the exact migration, verify and rollback files. No production connection.
//
//   node tests/disconnectAppleIdentity.pgproof.mjs                       (docker, image postgres:17)
//   node tests/disconnectAppleIdentity.pgproof.mjs --without-migration   (RED: the same expectations on the live definition)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { disconnectSql as LIVE_DEFINITION } from "../scripts/repairVerseHub.mjs";

const SQL = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8").replace(/\r/g, "");
const MIGRATION = SQL("PLATFORM_SWEEP_2026-11-12_51_disconnect_apple_identity.sql");
const VERIFY = SQL("PLATFORM_SWEEP_2026-11-12_51_disconnect_apple_identity.verify.sql");
const ROLLBACK = SQL("PLATFORM_SWEEP_2026-11-12_51_disconnect_apple_identity.rollback.sql");
const WITHOUT_MIGRATION = process.argv.includes("--without-migration");

const SCHEMA = `
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;
CREATE TABLE public.rora (id bigint PRIMARY KEY);
CREATE TABLE public.oauth_identities (
  id bigserial PRIMARY KEY, user_id bigint NOT NULL REFERENCES public.rora(id) ON DELETE CASCADE,
  provider text NOT NULL, provider_user_id text NOT NULL, email text, created_at timestamptz NOT NULL DEFAULT now(),
  email_enc text, email_bidx text, provider_refresh_token_enc text,
  UNIQUE (provider, provider_user_id), UNIQUE (user_id, provider));
CREATE TABLE public.user_connectors (
  id bigserial PRIMARY KEY, user_id bigint REFERENCES public.rora(id),
  connector_type text CHECK (connector_type = ANY (ARRAY['spotify','gaming','social','custom'])), connector_key text,
  display_name text, external_username text, linked_at timestamptz, last_sync_at timestamptz,
  status text CHECK (status = ANY (ARRAY['linked','expired','revoked'])), metadata jsonb, access_token_enc text,
  refresh_token_enc text, scopes text, token_expires_at timestamptz, updated_at timestamptz,
  UNIQUE (user_id, connector_type, connector_key));
INSERT INTO public.rora VALUES (1), (2);
INSERT INTO public.oauth_identities (user_id, provider, provider_user_id, provider_refresh_token_enc) VALUES
  (1, 'apple', 'apple-sub-1', 'sealed-fixture'), (1, 'discord', 'discord-1', NULL), (1, 'google', 'google-1', NULL),
  (2, 'apple', 'apple-sub-2', 'sealed-fixture'), (2, 'discord', 'discord-2', NULL);
INSERT INTO public.user_connectors (user_id, connector_type, connector_key, status) VALUES
  (1, 'social', 'discord', 'linked'), (1, 'social', 'apple', 'linked'), (1, 'spotify', 'spotify', 'linked'),
  (2, 'social', 'discord', 'linked');`;

const box = await startDisposablePostgres("migration-51", { image: "postgres:17" });
const db = new pg.Client({ connectionString: box.connectionString });
let failures = 0;
async function step(name, run) {
  try { await run(); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
}
// The API's call, as the API's identity (service_role), in its own transaction.
async function disconnect(userId, provider) {
  await db.query("BEGIN"); await db.query("SET LOCAL ROLE service_role");
  try { const r = await db.query("SELECT public.disconnect_oauth_identity_v1($1, $2) AS n", [userId, provider]); await db.query("COMMIT"); return { ok: true, n: r.rows[0].n }; }
  catch (e) { await db.query("ROLLBACK"); return { ok: false, code: e.code, message: e.message }; }
}
const identities = async () => (await db.query("SELECT user_id || ':' || provider AS k FROM public.oauth_identities ORDER BY 1")).rows.map((r) => r.k);
const connectors = async () => (await db.query("SELECT user_id || ':' || connector_type || ':' || connector_key AS k FROM public.user_connectors ORDER BY 1")).rows.map((r) => r.k);
const callAs = async (role) => {
  await db.query("BEGIN"); await db.query(`SET LOCAL ROLE ${role}`);
  try { await db.query("SELECT public.disconnect_oauth_identity_v1(-1, 'apple')"); await db.query("ROLLBACK"); return true; }
  catch (e) { await db.query("ROLLBACK"); return e.code; }
};
const verify = async () => { try { await db.query(VERIFY); return true; } catch (e) { await db.query("ROLLBACK").catch(() => {}); return e.message; } };

try {
  await db.connect();
  await db.query(SCHEMA);
  await db.query(LIVE_DEFINITION);

  await step("before: the live definition refuses apple with P0001 invalid_provider (the production failure)", async () => {
    const r = await disconnect(1, "apple");
    assert.equal(r.ok, false); assert.equal(r.code, "P0001"); assert.equal(r.message, "invalid_provider");
    assert.ok((await identities()).includes("1:apple"));
  });
  await step("before: the verify file fails closed on the live definition", async () => {
    assert.match(String(await verify()), /migration_51_verify_provider_list/);
  });

  if (!WITHOUT_MIGRATION) await db.query(MIGRATION);
  else process.stdout.write("NOTE --without-migration: the expectations below run against the LIVE definition (RED)\n");

  await step("after: the verify file passes (catalog and the service_role runtime call)", async () => {
    assert.equal(await verify(), true);
  });
  await step("after: Disconnect Apple removes that account's Apple identity and its social connector, nothing else", async () => {
    const r = await disconnect(1, "apple");
    assert.deepEqual(r, { ok: true, n: 1 });
    assert.deepEqual(await identities(), ["1:discord", "1:google", "2:apple", "2:discord"]);
    assert.deepEqual(await connectors(), ["1:social:discord", "1:spotify:spotify", "2:social:discord"]);
  });
  await step("after: a second Disconnect Apple removes nothing (the API answers provider_not_connected)", async () => {
    assert.deepEqual(await disconnect(1, "apple"), { ok: true, n: 0 });
  });
  await step("after: google and discord behave exactly as before", async () => {
    assert.deepEqual(await disconnect(1, "google"), { ok: true, n: 1 });
    assert.deepEqual(await disconnect(1, "discord"), { ok: true, n: 1 });
    assert.deepEqual(await identities(), ["2:apple", "2:discord"]);
    assert.deepEqual(await connectors(), ["1:spotify:spotify", "2:social:discord"]);
  });
  await step("after: any other provider is still refused", async () => {
    for (const p of ["spotify", "Apple", "", "github"]) {
      const r = await disconnect(2, p);
      assert.equal(r.ok, false, p); assert.equal(r.message, "invalid_provider", p);
    }
    assert.deepEqual(await identities(), ["2:apple", "2:discord"]);
  });
  await step("after: EXECUTE for service_role only (anon and authenticated refused); SECURITY DEFINER, owner postgres, pinned search_path", async () => {
    assert.equal(await callAs("service_role"), true);
    assert.equal(await callAs("anon"), "42501");
    assert.equal(await callAs("authenticated"), "42501");
    const f = (await db.query(`SELECT p.prosecdef, p.proconfig, pg_get_userbyid(p.proowner) AS owner FROM pg_proc p
      WHERE p.oid = 'public.disconnect_oauth_identity_v1(bigint, text)'::regprocedure`)).rows[0];
    assert.equal(f.prosecdef, true); assert.equal(f.owner, "postgres"); assert.deepEqual(f.proconfig, ["search_path=pg_catalog, public"]);
  });

  if (!WITHOUT_MIGRATION) {
    await step("rollback: restores the live definition exactly (apple refused again; the verify fails closed)", async () => {
      await db.query(ROLLBACK);
      const def = (await db.query("SELECT pg_get_functiondef('public.disconnect_oauth_identity_v1(bigint, text)'::regprocedure) AS d")).rows[0].d;
      assert.match(def, /NOT IN \('google','discord'\)/);
      const r = await disconnect(2, "apple");
      assert.equal(r.ok, false); assert.equal(r.message, "invalid_provider");
      assert.match(String(await verify()), /migration_51_verify_provider_list/);
      assert.equal(await callAs("anon"), "42501");
    });
    await step("re-apply: the migration is idempotent over its own result", async () => {
      await db.query(MIGRATION); await db.query(MIGRATION);
      assert.equal(await verify(), true);
      assert.deepEqual(await disconnect(2, "apple"), { ok: true, n: 1 });
    });
  }
} finally {
  await db.end().catch(() => {});
  box.stop();
}
process.stdout.write(failures ? `\n${failures} step(s) FAILED\n` : "\nALL PASS\n");
process.exit(failures ? 1 : 0);
