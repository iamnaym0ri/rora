// #2962 (owner, 4 Dec 2026): verse_feed_events leaves with "Start my taste over" (the learning reset) and with account
// deletion, and only the account's own rows go. Run against the production function bodies captured read-only on
// 4 Dec (fixtures/*Live-2026-12-04.sql). Synthetic rows only; every mutation stays in a disposable PG17.
//   node tests/verseFeedEventsErasure.pgproof.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const resetLive = read('./fixtures/learningResetLive-2026-12-04.sql');
const purgeLive = read('./fixtures/purgeAccountDatabaseLive-2026-12-04.sql');
// The purge's own statements, verbatim: the account's persona set, then its feed events.
const SUBS = "SELECT coalesce(array_agg(id),'{}') INTO subs FROM verse_sub_accounts WHERE user_id=uid;";
const PURGE = 'DELETE FROM verse_feed_events WHERE subaccount_id=ANY(subs);';
// What the one-off orphan pass counts: a row whose persona or account no longer exists.
export const ORPHANS = `SELECT count(*)::int n FROM verse_feed_events e LEFT JOIN verse_sub_accounts s ON s.id=e.subaccount_id
  LEFT JOIN rora r ON r.id=s.user_id WHERE s.id IS NULL OR r.id IS NULL`;

const box = await startDisposablePostgres('feed-events-erasure', { image: 'postgres:17' });
const db = new pg.Client({ connectionString: box.connectionString });
let checks = 0;
try {
  await db.connect();
  const check = async (name, fn) => { await fn(); checks++; process.stdout.write(`PASS ${name}\n`); };
  const rows = async (where = 'true') => (await db.query(
    `SELECT subaccount_id::int sub, count(*)::int n FROM verse_feed_events WHERE ${where} GROUP BY 1 ORDER BY 1`)).rows
    .reduce((out, row) => ({ ...out, [row.sub]: row.n }), {});
  await db.query(`
    CREATE TABLE rora(id bigint PRIMARY KEY);
    CREATE TABLE verse_sub_accounts(id bigint PRIMARY KEY, user_id bigint NOT NULL, versetype text NOT NULL, acc_settings jsonb);
    CREATE TABLE verse_user_settings(id bigserial PRIMARY KEY, user_id bigint NOT NULL REFERENCES rora(id) ON DELETE CASCADE,
      verse_type text NOT NULL, settings jsonb NOT NULL DEFAULT '{}', UNIQUE(user_id, verse_type));
    -- The live shape (4 Dec): NOT NULL persona key, cascading to its persona.
    CREATE TABLE verse_feed_events(id bigserial PRIMARY KEY,
      subaccount_id integer NOT NULL CONSTRAINT verse_feed_events_sub_fk REFERENCES verse_sub_accounts(id) ON DELETE CASCADE,
      verse_type text NOT NULL, post_id bigint, session_id text, event_type text NOT NULL, weight numeric NOT NULL DEFAULT 1,
      meta jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE verse_tracker_snapshots(subaccount_id bigint);
    CREATE TABLE verse_feed_user_profiles(subaccount_id bigint);
    CREATE TABLE verse_search_history(sub_acc_id bigint);
    CREATE TABLE verse_user_taste_profiles(user_id bigint);
    CREATE TABLE verse_user_taste_checkpoints(user_id bigint);
    CREATE TABLE verse_user_tag_weights(user_id bigint);
    CREATE TABLE verse_user_verse_stats(user_id bigint);
    CREATE TABLE verse_hub_events(user_id bigint);
    CREATE TABLE self_verse_signal_events(viewer_subaccount_id bigint);
    CREATE TABLE self_verse_interest_profiles(viewer_subaccount_id bigint);
  `);
  await db.query(resetLive);
  // A (101): Aesthetic 201, Self 202, Anime 203. B (102): Aesthetic 211, Self 212. C (103): Aesthetic 221.
  await db.query(`
    INSERT INTO rora VALUES (101),(102),(103);
    INSERT INTO verse_sub_accounts(id,user_id,versetype,acc_settings) VALUES
      (201,101,'aesthetics','{}'),(202,101,'self','{}'),(203,101,'anime','{}'),(211,102,'aesthetics','{}'),(212,102,'self','{}'),(221,103,'aesthetics','{}');
    INSERT INTO verse_user_settings(user_id,verse_type,settings) VALUES (101,'aesthetics','{}'),(102,'aesthetics','{}');
    INSERT INTO verse_feed_events(subaccount_id,verse_type,event_type)
      SELECT sub, vt, 'like' FROM (VALUES (201,'aesthetics',3),(202,'self',2),(203,'anime',1),(211,'aesthetics',4),(212,'self',2),(221,'aesthetics',2)) v(sub,vt,n),
      generate_series(1,n);
  `);

  await check('the captured production bodies still clear verse_feed_events (reset, Self reset, purge)', async () => {
    assert.match(resetLive, /CREATE OR REPLACE FUNCTION public\.apply_verse_learning_reset\(\)[\s\S]*DELETE FROM verse_feed_events WHERE subaccount_id=ANY\(subs\);/);
    assert.match(resetLive, /CREATE OR REPLACE FUNCTION public\.apply_self_verse_learning_reset\(\)[\s\S]*DELETE FROM verse_feed_events WHERE subaccount_id=NEW\.id;/);
    assert.ok(purgeLive.includes(SUBS) && purgeLive.includes(PURGE));
    assert.ok(purgeLive.indexOf(PURGE) < purgeLive.indexOf('DELETE FROM rora WHERE id=uid;'));
  });

  await check('"Start my taste over" clears this account\'s rows for that Verse; nobody else\'s rows move', async () => {
    await db.query(`UPDATE verse_user_settings SET settings='{"taste":{"tracking":true,"resetAt":"2026-12-04T10:00:00Z"}}'
      WHERE user_id=101 AND verse_type='aesthetics'`);
    assert.deepEqual(await rows(), { 202: 2, 203: 1, 211: 4, 212: 2, 221: 2 });
    const held = (await db.query(`SELECT settings FROM verse_user_settings WHERE user_id=101`)).rows[0].settings;
    assert.equal(held.taste.tracking, false);
    // B never reset: its settings row is untouched too.
    assert.deepEqual((await db.query(`SELECT settings FROM verse_user_settings WHERE user_id=102`)).rows[0].settings, {});
  });

  await check('the Self Verse reset clears that persona\'s rows only', async () => {
    await db.query(`UPDATE verse_sub_accounts SET acc_settings='{"verse_settings":{"taste":{"resetAt":"2026-12-04T10:00:00Z"}}}' WHERE id=202`);
    assert.deepEqual(await rows(), { 203: 1, 211: 4, 212: 2, 221: 2 });
  });

  await check('account deletion (the purge\'s own statements) clears every row of the account; others untouched', async () => {
    await db.query(`DO $$ DECLARE uid bigint:=101; subs bigint[]; BEGIN ${SUBS} ${PURGE} END $$`);
    assert.deepEqual(await rows(), { 211: 4, 212: 2, 221: 2 });
  });

  await check('a row never outlives its persona (cascading key); the orphan query finds only a persona whose account is gone', async () => {
    await db.query('DELETE FROM verse_sub_accounts WHERE id=221');
    assert.deepEqual(await rows(), { 211: 4, 212: 2 });
    assert.equal((await db.query(ORPHANS)).rows[0].n, 0);
    // A persona whose account row is gone is what the one-off pass would delete.
    await db.query(`INSERT INTO rora VALUES (104); INSERT INTO verse_sub_accounts VALUES (231,104,'aesthetics','{}');
      INSERT INTO verse_feed_events(subaccount_id,verse_type,event_type) VALUES (231,'aesthetics','like'); DELETE FROM rora WHERE id=104`);
    assert.equal((await db.query(ORPHANS)).rows[0].n, 1);
  });
  process.stdout.write(`verseFeedEventsErasure pgproof: ${checks}/5 PASS\n`);
} finally {
  await db.end().catch(() => {});
  await box.stop();
}
