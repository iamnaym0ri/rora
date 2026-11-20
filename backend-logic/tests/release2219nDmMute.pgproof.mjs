// Release 2.2.19n (owner brief S4, N19), migration 65: a DM mute (main_message_participants.muted_until) and the
// alerting unread total (main_unread_alert_count_v1), on a disposable PostgreSQL 17. Synthetic rows only.
// main_thread_unread_counts_v1 is a fixture with production's signature and shape (open seats only): migration 65
// only filters its per-thread counts by the person's own mute, so the fixture is what the new function reads.
//   node tests/release2219nDmMute.pgproof.mjs        (docker, image postgres:17)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import pg from 'pg';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';

const read = (name) => fs.readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), 'utf8').replace(/\r/g, '');
const M65 = read('PLATFORM_SWEEP_2026-11-20_65_dm_mute.sql');
const VERIFY = read('PLATFORM_SWEEP_2026-11-20_65_dm_mute.verify.sql');
const ROLLBACK = read('PLATFORM_SWEEP_2026-11-20_65_dm_mute.rollback.sql');

const db = await startDisposablePostgres('dm-mute-2219n', { image: 'postgres:17' });
let passed = 0;
const check = async (name, fn) => { await fn(); passed += 1; process.stdout.write(`PASS ${name}\n`); };
const as = async (sql, params) => {
  const c = new pg.Client({ connectionString: db.connectionString });
  await c.connect();
  try { await c.query('SET ROLE service_role'); return (await c.query(sql, params)).rows; } finally { await c.end(); }
};
const alert = async (user) => (await as('SELECT public.main_unread_alert_count_v1($1) n', [user]))[0].n;
const total = async (user) => (await as('SELECT public.main_unread_message_count_v1($1) n', [user]))[0].n;

try {
  await db.query(`CREATE ROLE service_role; CREATE ROLE anon; CREATE ROLE authenticated;
    CREATE TABLE main_message_participants(thread_id bigint NOT NULL,user_id bigint NOT NULL,joined_at timestamptz NOT NULL DEFAULT now(),
      last_read_at timestamptz NOT NULL DEFAULT now(),closed_at timestamptz,role text NOT NULL DEFAULT 'member',PRIMARY KEY(thread_id,user_id));
    CREATE TABLE fixture_unread(user_id bigint,thread_id bigint,unread_count bigint);
    CREATE FUNCTION main_thread_unread_counts_v1(p_user_id bigint) RETURNS TABLE(thread_id bigint, unread_count bigint)
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS
      'SELECT f.thread_id, f.unread_count FROM public.fixture_unread f JOIN public.main_message_participants p
         ON p.thread_id=f.thread_id AND p.user_id=f.user_id WHERE f.user_id=p_user_id AND p.closed_at IS NULL';
    CREATE FUNCTION main_unread_message_count_v1(p_user_id bigint) RETURNS bigint LANGUAGE sql STABLE SECURITY DEFINER
      SET search_path = pg_catalog, public AS 'SELECT coalesce(sum(unread_count),0)::bigint FROM public.main_thread_unread_counts_v1(p_user_id)';
    REVOKE ALL ON FUNCTION main_thread_unread_counts_v1(bigint), main_unread_message_count_v1(bigint) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION main_thread_unread_counts_v1(bigint), main_unread_message_count_v1(bigint) TO service_role;
    GRANT USAGE ON SCHEMA public TO service_role;
    GRANT SELECT, UPDATE ON main_message_participants TO service_role;
    -- Person 1 has three open DMs (3, 2 and 4 unread) and one closed one (5 unread, never counted).
    INSERT INTO main_message_participants(thread_id,user_id,closed_at) VALUES(10,1,NULL),(10,2,NULL),(11,1,NULL),(11,3,NULL),
      (12,1,NULL),(12,4,NULL),(13,1,now()),(13,5,NULL);
    INSERT INTO fixture_unread VALUES(1,10,3),(1,11,2),(1,12,4),(1,13,5),(2,10,1);`);

  await check('forward apply; a second apply is refused by its precondition', async () => {
    await db.query(M65);
    await assert.rejects(db.query(M65), /m65_precondition/);
  });
  await check('verify runs clean as the runtime role (it reads the column through service_role)', async () => {
    const notices = [];
    const c = new pg.Client({ connectionString: db.connectionString });
    c.on('notice', (n) => notices.push(n.message));
    await c.connect();
    try { await c.query(VERIFY); } finally { await c.end(); }
    assert(notices.includes('migration_65_verify_ok'), notices.join(','));
  });
  await check('the column: nullable, no default, no row changed', async () => {
    const col = (await db.query(`SELECT data_type, is_nullable, column_default FROM information_schema.columns
      WHERE table_name='main_message_participants' AND column_name='muted_until'`)).rows[0];
    assert.deepEqual(col, { data_type: 'timestamp with time zone', is_nullable: 'YES', column_default: null });
    assert.equal((await db.query('SELECT count(*)::int n FROM main_message_participants WHERE muted_until IS NOT NULL')).rows[0].n, 0);
  });
  await check('nothing muted: the alert total equals the unread total (closed seats left out by both)', async () => {
    assert.equal(await total(1), '9');
    assert.equal(await alert(1), '9');
  });
  await check('a mute leaves its thread out until it ends; "infinity" until unmuted; others are unaffected', async () => {
    await as("UPDATE main_message_participants SET muted_until = now() + interval '1 hour' WHERE thread_id=10 AND user_id=1");
    assert.equal(await alert(1), '6');
    assert.equal(await total(1), '9'); // the thread list's own counts are unchanged
    assert.equal(await alert(2), '1'); // the other person in thread 10 is not muted
    await as("UPDATE main_message_participants SET muted_until = 'infinity' WHERE thread_id=11 AND user_id=1");
    assert.equal(await alert(1), '4');
    await as("UPDATE main_message_participants SET muted_until = now() - interval '1 second' WHERE thread_id=10 AND user_id=1");
    assert.equal(await alert(1), '7'); // a passed mute reads as not muted
    await as("UPDATE main_message_participants SET muted_until = NULL WHERE user_id=1");
    assert.equal(await alert(1), '9');
  });
  await check('client roles cannot execute; security definer with a pinned path', async () => {
    for (const role of ['anon', 'authenticated']) {
      await assert.rejects(db.query(`SET ROLE ${role}; SELECT public.main_unread_alert_count_v1(1)`), { code: '42501' });
      await db.query('RESET ROLE');
    }
    const row = (await db.query("SELECT prosecdef, proconfig FROM pg_proc WHERE oid='main_unread_alert_count_v1(bigint)'::regprocedure")).rows[0];
    assert.equal(row.prosecdef, true);
    assert(row.proconfig.includes('search_path=pg_catalog, public'));
  });
  await check('rollback removes the function and the column; every seat stays; reapply restores', async () => {
    await as("UPDATE main_message_participants SET muted_until = 'infinity' WHERE thread_id=12 AND user_id=1");
    await db.query(ROLLBACK);
    assert.equal((await db.query("SELECT to_regprocedure('main_unread_alert_count_v1(bigint)') IS NULL gone")).rows[0].gone, true);
    assert.equal((await db.query("SELECT count(*)::int n FROM information_schema.columns WHERE table_name='main_message_participants' AND column_name='muted_until'")).rows[0].n, 0);
    assert.equal((await db.query('SELECT count(*)::int n FROM main_message_participants')).rows[0].n, 8);
    assert.equal(await total(1), '9');
    await db.query(M65);
    assert.equal(await alert(1), '9');
  });
  process.stdout.write(`${passed}/${passed} disposable PostgreSQL 17 checks PASS; synthetic rows only\n`);
} finally { db.stop(); }
