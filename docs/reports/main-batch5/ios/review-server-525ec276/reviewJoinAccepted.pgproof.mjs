// MAIN-B5 round 3, D11 (C5-3.04): the `verse_join_accepted` inbox event type,
// exercised ONLY on the disposable PostgreSQL helper. The inbox_events
// constraint and the verse_join_requests shape are the live ones, read from the
// production catalog on 2026-10-20 (read-only transaction).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startDisposablePostgres } from './helpers/reviewEmbeddedPostgres.mjs';
import { INBOX_EVENT_TYPE_LIST } from '../roraArch/contracts/inboxEventVocabulary.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const migration = read('../scripts/sql/MAIN_B5R3_2026-10-20_verse_join_accepted_event.sql');
const rollback = read('../scripts/sql/MAIN_B5R3_2026-10-20_verse_join_accepted_event.rollback.sql');
// The live CHECK, verbatim from pg_get_constraintdef (2026-10-20).
const LIVE_EVENT_TYPE_CHECK = `CHECK (((event_type = ANY (ARRAY['friend_request_received'::text, 'friend_request_accepted'::text, 'friend_request_rejected'::text, 'friend_removed'::text, 'post_liked'::text, 'tweet_liked'::text, 'post_commented'::text, 'tweet_replied'::text, 'mention'::text, 'content_shared'::text, 'platform_notice'::text, 'moderation_notice'::text, 'verse_post_liked'::text, 'verse_post_commented'::text, 'verse_post_reply'::text, 'verse_invite_received'::text, 'verse_invite_accepted'::text, 'verse_member_joined'::text, 'verse_join_requested'::text, 'verse_join_declined'::text, 'verse_archived'::text, 'verse_restored'::text, 'verse_removed'::text, 'verse_ownership_transfer_requested'::text, 'group_ownership_transferred'::text])) OR (event_type = 'direct_message_received'::text)))`;

const db = await startDisposablePostgres('b5r3-join-accepted', { dataTmpfsMb: 96 });
let checks = 0;
const check = async (label, fn) => { await fn(); checks += 1; process.stdout.write(`PASS ${label}\n`); };
const one = async (sql, params) => (await db.query(sql, params)).rows[0];
const failure = async (promise) => promise.then(() => null, (error) => error);
const constraint = async () => (await one(`SELECT pg_get_constraintdef(oid) d FROM pg_constraint
  WHERE conrelid = 'public.inbox_events'::regclass AND conname = 'inbox_events_valid_event_type'`)).d;
const insertEvent = (type) => db.query(`INSERT INTO inbox_events(user_id, event_type) VALUES (30, $1)`, [type]);

try {
  await db.query(`CREATE TABLE rora(id bigint PRIMARY KEY);
    CREATE TABLE verses(verse_id integer PRIMARY KEY);
    INSERT INTO rora VALUES (28), (30), (31); INSERT INTO verses VALUES (303);
    CREATE TABLE inbox_events(id bigserial PRIMARY KEY, user_id bigint NOT NULL, event_type text NOT NULL,
      CONSTRAINT inbox_events_valid_event_type ${LIVE_EVENT_TYPE_CHECK});
    CREATE TABLE verse_join_requests(id bigserial PRIMARY KEY,
      verse_id integer NOT NULL REFERENCES verses(verse_id) ON DELETE CASCADE,
      requester_user_id bigint NOT NULL REFERENCES rora(id) ON DELETE CASCADE,
      status text NOT NULL DEFAULT 'pending' CHECK (status = ANY (ARRAY['pending','approved','declined','cancelled'])),
      message text CHECK (message IS NULL OR (char_length(btrim(message)) >= 1 AND char_length(btrim(message)) <= 300)),
      created_at timestamptz NOT NULL DEFAULT now(), decided_at timestamptz,
      decided_by_user_id bigint REFERENCES rora(id) ON DELETE SET NULL, metadata jsonb NOT NULL DEFAULT '{}'::jsonb);
    CREATE UNIQUE INDEX verse_join_requests_pending_uniq ON verse_join_requests(verse_id, requester_user_id) WHERE status = 'pending';`);

  await check('before D11 the live constraint refuses verse_join_accepted (23514)', async () => {
    assert.equal((await failure(insertEvent('verse_join_accepted')))?.code, '23514');
  });

  await db.query(migration);
  const afterOnce = await constraint();
  await check('after D11: verse_join_accepted is accepted; every earlier value still is; unknown values are still refused', async () => {
    await insertEvent('verse_join_accepted');
    for (const type of INBOX_EVENT_TYPE_LIST) await insertEvent(type);
    assert.equal((await failure(insertEvent('verse_join_approved')))?.code, '23514');
    assert.equal((await failure(insertEvent('not_a_type')))?.code, '23514');
  });
  await check('the extended constraint keeps every live value (another track\'s additions survive)', async () => {
    for (const value of [...LIVE_EVENT_TYPE_CHECK.matchAll(/'([a-z_]+)'::text/g)].map((m) => m[1])) {
      assert.ok(afterOnce.includes(`'${value}'`), `${value} lost`);
    }
    assert.ok(afterOnce.includes(`'verse_join_accepted'`));
  });
  await check('D11 is idempotent: a second run changes nothing', async () => {
    await db.query(migration);
    assert.equal(await constraint(), afterOnce);
  });

  await check('rollback refuses while a verse_join_accepted notification exists, and changes nothing', async () => {
    const error = await failure(db.query(rollback));
    assert.match(String(error?.message), /verse_join_accepted notifications exist/);
    assert.equal(await constraint(), afterOnce);
  });
  await check('with none present, rollback restores a constraint equivalent to the live one; it is idempotent', async () => {
    await db.query(`DELETE FROM inbox_events WHERE event_type = 'verse_join_accepted'`); // disposable fixture only
    await db.query(rollback);
    assert.equal((await failure(insertEvent('verse_join_accepted')))?.code, '23514');
    await insertEvent('direct_message_received');
    await insertEvent('verse_join_declined');
    await db.query(rollback);
    await db.query(migration);
    await insertEvent('verse_join_accepted');
  });

  // The request store needs no change; these pin the behaviour the service relies on.
  await check('join requests: one open ask per person and Verse; decided rows are history', async () => {
    const first = await one(`INSERT INTO verse_join_requests(verse_id, requester_user_id) VALUES (303, 31) RETURNING id`);
    assert.equal((await failure(db.query(`INSERT INTO verse_join_requests(verse_id, requester_user_id) VALUES (303, 31)`)))?.code, '23505');
    await db.query(`UPDATE verse_join_requests SET status = 'declined', decided_at = now(), decided_by_user_id = 30 WHERE id = $1`, [first.id]);
    const declined = await one(`SELECT id FROM verse_join_requests WHERE verse_id = 303 AND requester_user_id = 31 AND status = 'declined'
      ORDER BY decided_at DESC LIMIT 1`);
    assert.equal(Number(declined.id), Number(first.id));
    await db.query(`UPDATE verse_join_requests SET metadata = metadata || '{"requester_withdrew_at":"2026-10-20T00:00:00Z"}' WHERE id = $1 AND status = 'declined'`, [first.id]);
    await db.query(`INSERT INTO verse_join_requests(verse_id, requester_user_id) VALUES (303, 31)`);
  });
  await check('a failed accept can reopen its own claim, but never over a newer open ask (23505, the service keeps the newer)', async () => {
    const claimed = await one(`UPDATE verse_join_requests SET status = 'approved', decided_at = now(), decided_by_user_id = 30
      WHERE verse_id = 303 AND requester_user_id = 31 AND status = 'pending' RETURNING id`);
    const reopened = await one(`UPDATE verse_join_requests SET status = 'pending', decided_at = NULL, decided_by_user_id = NULL
      WHERE id = $1 AND status = 'approved' RETURNING status`, [claimed.id]);
    assert.equal(reopened.status, 'pending');
    await db.query(`UPDATE verse_join_requests SET status = 'approved' WHERE id = $1`, [claimed.id]);
    await db.query(`INSERT INTO verse_join_requests(verse_id, requester_user_id) VALUES (303, 31)`);
    const error = await failure(db.query(`UPDATE verse_join_requests SET status = 'pending' WHERE id = $1 AND status = 'approved'`, [claimed.id]));
    assert.equal(error?.code, '23505');
  });

  process.stdout.write(`\n${checks} checks passed (D11 on disposable PostgreSQL ${(await one('SHOW server_version')).server_version})\n`);
} finally {
  await db.stop();
}
