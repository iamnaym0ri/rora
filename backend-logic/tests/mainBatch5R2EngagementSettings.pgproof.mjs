// MAIN-B5 round 2, D8: the verse_engagement_settings table, exercised ONLY on
// the disposable PostgreSQL helper (live catalog shape read 2026-10-19).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const migration = read('../scripts/sql/MAIN_B5R2_2026-10-19_verse_engagement_settings.sql');
const rollback = read('../scripts/sql/MAIN_B5R2_2026-10-19_verse_engagement_settings.rollback.sql');
const db = await startDisposablePostgres('b5r2-engagement-settings', { dataTmpfsMb: 96 });
let checks = 0;
const check = async (label, fn) => { await fn(); checks += 1; process.stdout.write(`PASS ${label}\n`); };
const one = async (sql, params) => (await db.query(sql, params)).rows[0];
const rejects = async (promise, code) => assert.equal((await promise.then(() => null, (error) => error))?.code, code);

try {
  await db.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TABLE rora(id bigint PRIMARY KEY);
    CREATE TABLE verses(verse_id integer PRIMARY KEY, owner_user_id bigint REFERENCES rora(id));
    INSERT INTO rora VALUES (28), (30);
    INSERT INTO verses VALUES (1, NULL), (303, 30), (304, 28);`);
  await db.query(migration);

  await check('table, primary key, foreign keys and defaults exist; no row means defaults', async () => {
    const cols = (await db.query(`SELECT column_name, is_nullable, column_default FROM information_schema.columns
      WHERE table_name = 'verse_engagement_settings' ORDER BY ordinal_position`)).rows;
    assert.deepEqual(cols.map((c) => c.column_name), ['verse_id', 'comments_members_only', 'anonymous_name', 'anonymous_picture', 'updated_by', 'updated_at']);
    assert.equal(cols.find((c) => c.column_name === 'comments_members_only').column_default, 'false');
    assert.equal((await one(`SELECT count(*)::int n FROM verse_engagement_settings`)).n, 0);
    await db.query(`INSERT INTO verse_engagement_settings(verse_id) VALUES (303)`);
    const row = await one(`SELECT comments_members_only, anonymous_name, anonymous_picture FROM verse_engagement_settings WHERE verse_id = 303`);
    assert.deepEqual(row, { comments_members_only: false, anonymous_name: null, anonymous_picture: null });
  });
  await check('anonymous name: 1-30 trimmed characters or NULL; empty, untrimmed and 31 characters refused', async () => {
    await db.query(`UPDATE verse_engagement_settings SET anonymous_name = 'Night Owl' WHERE verse_id = 303`);
    await db.query(`UPDATE verse_engagement_settings SET anonymous_name = $1 WHERE verse_id = 303`, ['x'.repeat(30)]);
    await rejects(db.query(`UPDATE verse_engagement_settings SET anonymous_name = $1 WHERE verse_id = 303`, ['x'.repeat(31)]), '23514');
    await rejects(db.query(`UPDATE verse_engagement_settings SET anonymous_name = '' WHERE verse_id = 303`), '23514');
    await rejects(db.query(`UPDATE verse_engagement_settings SET anonymous_name = ' padded ' WHERE verse_id = 303`), '23514');
    await db.query(`UPDATE verse_engagement_settings SET anonymous_name = NULL WHERE verse_id = 303`);
  });
  await check('picture URL bounded; one row per Verse; unknown Verse refused; Verse delete cascades; account delete keeps the row', async () => {
    await rejects(db.query(`UPDATE verse_engagement_settings SET anonymous_picture = '' WHERE verse_id = 303`), '23514');
    await rejects(db.query(`INSERT INTO verse_engagement_settings(verse_id) VALUES (303)`), '23505');
    await rejects(db.query(`INSERT INTO verse_engagement_settings(verse_id) VALUES (999)`), '23503');
    await db.query(`INSERT INTO verse_engagement_settings(verse_id, updated_by, comments_members_only) VALUES (304, 28, true)`);
    await db.query(`UPDATE verses SET owner_user_id = NULL WHERE verse_id = 304`);
    await db.query(`DELETE FROM rora WHERE id = 28`);
    assert.equal((await one(`SELECT updated_by FROM verse_engagement_settings WHERE verse_id = 304`)).updated_by, null);
    await db.query(`DELETE FROM verses WHERE verse_id = 304`);
    assert.equal((await one(`SELECT count(*)::int n FROM verse_engagement_settings WHERE verse_id = 304`)).n, 0);
  });
  await check('RLS on with no policy; only service_role is granted (anon and authenticated have nothing)', async () => {
    assert.equal((await one(`SELECT relrowsecurity FROM pg_class WHERE oid = 'verse_engagement_settings'::regclass`)).relrowsecurity, true);
    assert.equal((await one(`SELECT count(*)::int n FROM pg_policies WHERE tablename = 'verse_engagement_settings'`)).n, 0);
    const grants = (await db.query(`SELECT grantee, privilege_type FROM information_schema.role_table_grants
      WHERE table_name = 'verse_engagement_settings' AND grantee IN ('anon','authenticated','service_role') ORDER BY 1, 2`)).rows;
    assert.deepEqual(grants.map((g) => `${g.grantee}:${g.privilege_type}`),
      ['service_role:DELETE', 'service_role:INSERT', 'service_role:SELECT', 'service_role:UPDATE']);
  });
  await check('the runtime identity (service_role) reads and writes; authenticated cannot read', async () => {
    // One session, so SET ROLE holds across the statements.
    const client = new pg.Client({ connectionString: db.connectionString });
    await client.connect();
    try {
      await client.query(`GRANT USAGE ON SCHEMA public TO service_role, authenticated; ALTER ROLE service_role BYPASSRLS`);
      await client.query(`SET ROLE service_role`);
      assert.equal((await client.query(`SELECT count(*)::int n FROM verse_engagement_settings`)).rows[0].n, 1);
      await client.query(`UPDATE verse_engagement_settings SET comments_members_only = true WHERE verse_id = 303`);
      await client.query(`RESET ROLE`);
      await client.query(`SET ROLE authenticated`);
      await rejects(client.query(`SELECT * FROM verse_engagement_settings`), '42501');
      await client.query(`RESET ROLE`);
    } finally { await client.end(); }
  });
  await check('migration re-runs unchanged; rollback drops only the table', async () => {
    await db.query(migration);
    assert.equal((await one(`SELECT comments_members_only FROM verse_engagement_settings WHERE verse_id = 303`)).comments_members_only, true);
    await db.query(rollback);
    assert.equal((await one(`SELECT to_regclass('public.verse_engagement_settings') t`)).t, null);
    assert.equal((await one(`SELECT count(*)::int n FROM verses`)).n, 2);
    await db.query(migration);
  });
  process.stdout.write(`\n${checks} checks passed\n`);
} finally {
  await db.stop();
}
