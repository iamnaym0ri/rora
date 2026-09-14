// RETIRING THE PRE-REWRITE URL SNAPSHOTS — against a disposable PostgreSQL 17.6,
// through the same ledger runner production uses.
//
//   node --test tests/retireUrlRewriteSnapshots.pgproof.mjs
//
// Proves: the migration refuses (and records nothing) while anything outside
// the schema depends on a snapshot table, or while the schema holds an object
// that was not inventoried; it removes exactly the inventoried schema and
// nothing in `public`; a second run is a recorded no-op; a database restored
// from a point taken before the retirement (schema back, ledger row absent)
// is retired again by the same file; a database that never had the schema
// applies cleanly.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import test from "node:test";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { applyMigration } from "../scripts/applyLegalMigration.mjs";

const ID = "2026-09-14:url-rewrite-snapshots-retired-v1";
const source = readFileSync(new URL("../scripts/sql/2026-09-14_retire_url_rewrite_snapshots.sql", import.meta.url), "utf8");
const expectedHash = createHash("sha256").update(source).digest("hex");
const TABLES = ["dm_messages", "friend_activity_events", "inbox_events", "main_messages", "notifications", "rora_posts", "saved_content", "self_verse_target_feature_jobs", "session", "user_profiles", "verse_activity_events", "verse_aesthetics_seed", "verse_boards", "verse_embedding_jobs", "verse_sub_accounts", "verse_user_settings"];

// The ledger bootstrap revokes from the data plane's API roles; production has them.
const withApiRoles = (db) => db.query("DO $$ BEGIN CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END $$");

async function seedSnapshots(db) {
  await db.query("CREATE SCHEMA IF NOT EXISTS migration_backup");
  await db.query("COMMENT ON SCHEMA migration_backup IS 'Pre-rewrite snapshots for the self-hosted Storage URL canonicalization stage (2026-08-30). Safe to drop once cutover is complete.'");
  for (const t of TABLES) {
    await db.query(`CREATE TABLE IF NOT EXISTS public.${t} (id text PRIMARY KEY, body text)`);
    await db.query(`INSERT INTO public.${t} VALUES ('live-1', 'live row') ON CONFLICT DO NOTHING`);
    await db.query(`CREATE TABLE migration_backup.${t} (id text PRIMARY KEY, body text, meta jsonb, n serial)`);
    await db.query(`INSERT INTO migration_backup.${t} (id, body) VALUES ('live-1', 'snapshot row')`);
  }
}

const schemaPresent = async (db) => (await db.query("SELECT to_regnamespace('migration_backup') IS NOT NULL AS present")).rows[0].present;
const ledgerRow = async (db) => (await db.query("SELECT id FROM public.rora_legal_migrations WHERE id = $1", [ID]).catch(() => ({ rows: [] }))).rows[0] || null;
async function apply(db) {
  const client = new pg.Client({ connectionString: db.connectionString });
  await client.connect();
  try { return await applyMigration(client, { id: ID, source, expectedHash }); } finally { await client.end(); }
}

test("retiring the pre-rewrite URL snapshots through the ledger", async (t) => {
  const db = await startDisposablePostgres("retire-url-snapshots");
  t.after(() => db.stop());
  await withApiRoles(db);
  await seedSnapshots(db);

  await t.test("refuses while a view outside the schema depends on a snapshot table, and records nothing", async () => {
    await db.query("CREATE VIEW public.reads_snapshot AS SELECT id FROM migration_backup.session");
    await assert.rejects(apply(db), /depend/);
    assert.equal(await schemaPresent(db), true);
    assert.equal((await db.query("SELECT count(*)::int n FROM migration_backup.session")).rows[0].n, 1);
    assert.equal(await ledgerRow(db), null);
    await db.query("DROP VIEW public.reads_snapshot");
  });

  await t.test("refuses while the schema holds an object that was not inventoried", async () => {
    await db.query("CREATE TABLE migration_backup.not_inventoried (id int)");
    await assert.rejects(apply(db), /cannot drop schema|other objects depend/);
    assert.equal(await schemaPresent(db), true);
    assert.equal((await db.query("SELECT count(*)::int n FROM pg_tables WHERE schemaname = 'migration_backup'")).rows[0].n, TABLES.length + 1);
    assert.equal(await ledgerRow(db), null);
    await db.query("DROP TABLE migration_backup.not_inventoried");
  });

  await t.test("removes exactly the inventoried schema and leaves every live table and row", async () => {
    const result = await apply(db);
    assert.equal(result.state, "committed");
    assert.equal(await schemaPresent(db), false);
    for (const tname of TABLES) assert.equal((await db.query(`SELECT count(*)::int n FROM public.${tname} WHERE id = 'live-1'`)).rows[0].n, 1, tname);
    assert.equal((await db.query("SELECT count(*)::int n FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'migration_backup'")).rows[0].n, 0);
    assert.ok(await ledgerRow(db));
    assert.equal((await db.query("SELECT 1 WHERE to_regnamespace('migration_backup') IS NULL")).rows.length, 1, "the runner's verify check passes");
  });

  await t.test("a second run is a recorded no-op", async () => {
    assert.equal((await apply(db)).state, "already_applied");
  });

  await t.test("a point restored from before the retirement is retired again by the same file", async () => {
    await db.query("DELETE FROM public.rora_legal_migrations WHERE id = $1", [ID]);
    await seedSnapshots(db);
    assert.equal(await schemaPresent(db), true);
    assert.equal((await apply(db)).state, "committed");
    assert.equal(await schemaPresent(db), false);
  });

  await t.test("a database that never had the schema applies cleanly", async () => {
    const fresh = await startDisposablePostgres("retire-url-snapshots-fresh");
    try {
      await withApiRoles(fresh);
      assert.equal((await apply(fresh)).state, "committed");
      assert.equal(await schemaPresent(fresh), false);
    } finally { fresh.stop(); }
  });
});
