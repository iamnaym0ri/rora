// MAIN-B5 C5-14.2 (B5-14.2, owner decision 2026-10-18): migration D5 on the
// disposable PostgreSQL helper, beside the LIVE leave and restore functions
// (tests/fixtures/mainBatch5LivePersonaLifecycle.sql, read 2026-10-18). The
// tables carry the live columns and unique indexes the functions use.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const migration = read('../scripts/sql/MAIN_B5_2026-10-18_dormant_subaccounts.sql');
const rollback = read('../scripts/sql/MAIN_B5_2026-10-18_dormant_subaccounts.rollback.sql');
const lifecycle = read('./fixtures/mainBatch5LivePersonaLifecycle.sql');
const db = await startDisposablePostgres('b5-dormant', { dataTmpfsMb: 96 });
let checks = 0;
const check = async (label, fn) => { await fn(); checks += 1; process.stdout.write(`PASS ${label}\n`); };
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const persona = (id) => one(`SELECT deactivated_at, purge_after, purged_at, leave_reason, is_default, is_pinned, acc_settings FROM verse_sub_accounts WHERE id = $1`, [id]);
const membership = (verse, user) => one(`SELECT status, role FROM verse_memberships WHERE verse_id = $1 AND user_id = $2`, [verse, user]);
const dormant = (user, verse, reason = null) => db.query(`SELECT (set_self_verse_identity_dormant_v1($1, $2, $3)).id`, [user, verse, reason]);
const refusal = async (promise) => (await promise.then(() => null, (error) => error));
// The purge script's own selection (scripts/purgeVerseSubaccounts.js).
const purgeable = async () => (await db.query(`SELECT id FROM verse_sub_accounts WHERE deactivated_at IS NOT NULL AND purge_after < now() + interval '400 days' AND purged_at IS NULL ORDER BY id`)).rows.map((r) => Number(r.id));

try {
  await db.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TABLE verses(verse_id bigint PRIMARY KEY, slug text, template_key text, is_predefined boolean, owner_user_id bigint, visibility text);
    CREATE TABLE verse_sub_accounts(id bigserial PRIMARY KEY, user_id bigint NOT NULL, versetype text NOT NULL, profiledata jsonb, acc_settings jsonb,
      is_default boolean DEFAULT false, is_pinned boolean DEFAULT false, display_slot integer, deactivated_at timestamptz, last_active_at timestamptz,
      created_at timestamptz DEFAULT now(), purge_after timestamptz, purged_at timestamptz, leave_reason text, show_backer_badge boolean NOT NULL DEFAULT true,
      verse_id bigint REFERENCES verses(verse_id) ON DELETE SET NULL);
    CREATE UNIQUE INDEX verse_sub_accounts_user_verse_uniq ON verse_sub_accounts(user_id, verse_id) WHERE verse_id IS NOT NULL;
    CREATE TABLE verse_memberships(id bigserial PRIMARY KEY, verse_id bigint NOT NULL, user_id bigint NOT NULL, role text NOT NULL DEFAULT 'member',
      subaccount_id bigint, status text NOT NULL DEFAULT 'active', joined_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now(),
      metadata jsonb NOT NULL DEFAULT '{}', UNIQUE(verse_id, user_id));
    GRANT ALL ON verses, verse_sub_accounts, verse_memberships TO service_role;`);
  await db.query(lifecycle);
  await db.query(`INSERT INTO verses VALUES (140,'club','aesthetic_club',false,41,'public'),(141,'fg','aesthetic_club',false,41,'invite_only'),(1,'aesthetics','aesthetics',true,NULL,'public');
    INSERT INTO verse_sub_accounts(id,user_id,versetype,verse_id,profiledata,acc_settings,is_default,is_pinned) VALUES
      (93,28,'aesthetic_club',140,'{"displayName":"Club me"}','{"theme":"dark"}',true,true),
      (94,29,'aesthetic_club',140,'{}','{}',false,false),
      (95,30,'aesthetic_club',140,'{}','{}',false,false),
      (96,41,'aesthetic_club',140,'{}','{}',false,false),
      (97,31,'aesthetic_club',141,'{}','{}',false,false);
    INSERT INTO verse_memberships(verse_id,user_id,role,subaccount_id,status) VALUES
      (140,28,'member',93,'active'),(140,29,'member',94,'active'),(140,30,'member',95,'banned'),(140,41,'owner',96,'active'),(141,31,'member',97,'active');`);
  await db.query(migration);

  await check('P1: Deactivate makes the persona dormant: inactive membership, deactivated_at, NO purge timer, mode dormant, default/pin cleared', async () => {
    await dormant(28, 140, '  a break  ');
    const row = await persona(93);
    assert.ok(row.deactivated_at);
    assert.equal(row.purge_after, null); assert.equal(row.leave_reason, null);
    assert.equal(row.is_default, false); assert.equal(row.is_pinned, false);
    assert.equal(row.acc_settings.theme, 'dark');
    assert.deepEqual({ ...row.acc_settings.deactivation, deactivatedAt: null }, { mode: 'dormant', reason: 'a break', deactivatedAt: null });
    assert.equal((await membership(140, 28)).status, 'inactive');
  });
  await check('the purge never selects a dormant persona (it has no purge_after)', async () => {
    assert.deepEqual(await purgeable(), []);
  });
  await check('idempotent: a second Deactivate keeps the original time and reason', async () => {
    const before = await persona(93);
    await dormant(28, 140, 'another reason');
    assert.deepEqual(await persona(93), before);
  });
  await check('restore through the live ensure_self_verse_identity_v1: active again, profile kept, no timer', async () => {
    await db.query(`SELECT ensure_self_verse_identity_v1(28, 140, 'aesthetic_club', '{}'::jsonb, '{}'::jsonb, 'member')`);
    const row = await persona(93);
    assert.equal(row.deactivated_at, null); assert.equal(row.purge_after, null);
    assert.equal((await membership(140, 28)).status, 'active');
    assert.equal((await one(`SELECT profiledata FROM verse_sub_accounts WHERE id = 93`)).profiledata.displayName, 'Club me');
  });
  await check('Leave is unchanged: the live leave function still starts the 30-day purge, and Deactivate then refuses that persona (P4)', async () => {
    await db.query(`SELECT deactivate_self_verse_identity_v1(29, 140, 'leaving')`);
    const left = await persona(94);
    assert.ok(left.purge_after); assert.equal(left.leave_reason, 'leaving');
    const error = await refusal(dormant(29, 140));
    assert.equal(error?.code, 'P0001'); assert.equal(error?.hint, 'subaccount_left');
    assert.deepEqual(await persona(94), left);
    assert.deepEqual(await purgeable(), [94]);
  });
  await check('a banned membership is refused and stays banned (inactive would lift the ban)', async () => {
    const error = await refusal(dormant(30, 140));
    assert.equal(error?.hint, 'verse_membership_banned');
    assert.equal((await membership(140, 30)).status, 'banned');
    assert.equal((await persona(95)).deactivated_at, null);
  });
  await check('the Verse owner is refused, and nothing changes', async () => {
    const error = await refusal(dormant(41, 140));
    assert.equal(error?.hint, 'verse_owner_cannot_deactivate');
    assert.equal((await membership(140, 41)).status, 'active');
  });
  await check('predefined Verses, missing memberships and bad input are refused', async () => {
    assert.equal((await refusal(dormant(28, 1)))?.code, 'P0002');
    assert.equal((await refusal(dormant(99, 140)))?.code, 'P0002');
    assert.equal((await refusal(dormant(0, 140)))?.code, '22023');
  });
  await check('runtime identity: service_role may execute it; anon and authenticated may not', async () => {
    const fn = 'public.set_self_verse_identity_dormant_v1(bigint,bigint,text)';
    const row = await one(`SELECT has_function_privilege('service_role',$1,'EXECUTE') s, has_function_privilege('anon',$1,'EXECUTE') a,
      has_function_privilege('authenticated',$1,'EXECUTE') u, (SELECT prosecdef FROM pg_proc WHERE oid = $1::regprocedure) d`, [fn]);
    assert.deepEqual(row, { s: true, a: false, u: false, d: true });
    const client = new pg.Client({ connectionString: db.connectionString }); await client.connect();
    try {
      await client.query('SET ROLE service_role');
      await client.query(`SELECT set_self_verse_identity_dormant_v1(31, 141, NULL)`);
      assert.equal((await client.query(`SELECT status FROM verse_memberships WHERE user_id = 31`)).rows[0].status, 'inactive');
      await client.query('RESET ROLE'); await client.query('SET ROLE authenticated');
      await assert.rejects(client.query(`SELECT set_self_verse_identity_dormant_v1(28, 140, NULL)`), (e) => e.code === '42501');
    } finally { await client.end(); }
  });
  await check('re-running the migration is safe; the rollback drops only the function and changes no row', async () => {
    await db.query(migration);
    const before = (await db.query(`SELECT * FROM verse_sub_accounts ORDER BY id`)).rows;
    await db.query(rollback);
    assert.equal((await one(`SELECT to_regprocedure('public.set_self_verse_identity_dormant_v1(bigint,bigint,text)') r`)).r, null);
    assert.deepEqual((await db.query(`SELECT * FROM verse_sub_accounts ORDER BY id`)).rows, before);
    await db.query(rollback);
  });
  process.stdout.write(`${checks} checks passed on disposable PostgreSQL; production writes=0\n`);
} finally {
  db.stop();
}
