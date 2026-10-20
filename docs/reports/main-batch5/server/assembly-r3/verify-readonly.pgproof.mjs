// MAIN-B5 round 3 assembly: proves MAIN_B5R3_verify_readonly.sql (beside this
// file) reads what the release proposal says it reads, on disposable
// PostgreSQL with the live shapes (inbox_events CHECK and verse_join_requests
// read 2026-10-20; ensure_self_verse_identity_v1 verbatim, the D12 fixture):
//   before the release      P t; D11 and D12 f   (= the live baseline)
//   after D11, then D12      each step's rows t as it lands; P stays t
//   re-run of both           unchanged (idempotent)
//   rollback D12, then D11   each step's rows f again; P stays t
// Every query of the verify script runs inside a READ ONLY transaction, as the
// operator runs it. Synthetic database only.
//
//   node docs/reports/main-batch5/server/assembly-r3/verify-readonly.pgproof.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { startDisposablePostgres } from '../../../../../backend-logic/tests/helpers/disposablePostgres.mjs';

const pg = createRequire(new URL('../../../../../backend-logic/package.json', import.meta.url))('pg');
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const sql = (name) => read(`../../../../../backend-logic/scripts/sql/${name}`);
const identityFn = read('../../../../../backend-logic/tests/fixtures/ensure_self_verse_identity_v1.live-2026-10-20.sql');
const verify = read('./MAIN_B5R3_verify_readonly.sql');
const D11 = sql('MAIN_B5R3_2026-10-20_verse_join_accepted_event.sql');
const D11R = sql('MAIN_B5R3_2026-10-20_verse_join_accepted_event.rollback.sql');
const D12 = sql('MAIN_B5R3_2026-10-20_accept_verse_join_request.sql');
const D12R = sql('MAIN_B5R3_2026-10-20_accept_verse_join_request.rollback.sql');
const LIVE_EVENT_TYPE_CHECK = `CHECK (((event_type = ANY (ARRAY['friend_request_received'::text, 'friend_request_accepted'::text, 'friend_request_rejected'::text, 'friend_removed'::text, 'post_liked'::text, 'tweet_liked'::text, 'post_commented'::text, 'tweet_replied'::text, 'mention'::text, 'content_shared'::text, 'platform_notice'::text, 'moderation_notice'::text, 'verse_post_liked'::text, 'verse_post_commented'::text, 'verse_post_reply'::text, 'verse_invite_received'::text, 'verse_invite_accepted'::text, 'verse_member_joined'::text, 'verse_join_requested'::text, 'verse_join_declined'::text, 'verse_archived'::text, 'verse_restored'::text, 'verse_removed'::text, 'verse_ownership_transfer_requested'::text, 'group_ownership_transferred'::text])) OR (event_type = 'direct_message_received'::text)))`;

const db = await startDisposablePostgres('b5r3-verify', { dataTmpfsMb: 96 });
let checks = 0;
const check = async (label, fn) => { await fn(); checks += 1; process.stdout.write(`PASS ${label}\n`); };
const readVerify = async () => {
  const client = new pg.Client({ connectionString: db.connectionString });
  await client.connect();
  try {
    await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    assert.equal((await client.query('SHOW transaction_read_only')).rows[0].transaction_read_only, 'on');
    const rows = (await client.query(verify)).rows;
    await client.query('ROLLBACK');
    return rows;
  } finally { await client.end(); }
};
const byStep = (rows) => Object.fromEntries(['P', 'D11', 'D12'].map((step) => [step, rows.filter((r) => r.step === step).map((r) => r.ok)]));

try {
  await db.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TABLE rora(id bigint PRIMARY KEY);
    CREATE TABLE verses(verse_id integer PRIMARY KEY, owner_user_id bigint, template_key text, is_predefined boolean DEFAULT false);
    CREATE TABLE verse_sub_accounts(id bigserial PRIMARY KEY, user_id bigint NOT NULL, versetype text, verse_id bigint, profiledata jsonb,
      acc_settings jsonb, deactivated_at timestamptz, purge_after timestamptz, purged_at timestamptz, leave_reason text, last_active_at timestamptz);
    CREATE UNIQUE INDEX verse_sub_accounts_user_verse ON verse_sub_accounts(user_id, verse_id) WHERE verse_id IS NOT NULL;
    CREATE TABLE verse_memberships(id bigserial PRIMARY KEY, verse_id bigint NOT NULL, user_id bigint NOT NULL, role text, subaccount_id bigint,
      status text, joined_at timestamptz, UNIQUE (verse_id, user_id));
    CREATE TABLE inbox_events(id bigserial PRIMARY KEY, user_id bigint NOT NULL, event_type text NOT NULL,
      CONSTRAINT inbox_events_valid_event_type ${LIVE_EVENT_TYPE_CHECK});
    CREATE TABLE verse_join_requests(id bigserial PRIMARY KEY,
      verse_id integer NOT NULL REFERENCES verses(verse_id) ON DELETE CASCADE,
      requester_user_id bigint NOT NULL REFERENCES rora(id) ON DELETE CASCADE,
      status text NOT NULL DEFAULT 'pending',
      message text, created_at timestamptz NOT NULL DEFAULT now(), decided_at timestamptz,
      decided_by_user_id bigint REFERENCES rora(id) ON DELETE SET NULL, metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
      CONSTRAINT verse_join_requests_status_check CHECK (status = ANY (ARRAY['pending'::text, 'approved'::text, 'declined'::text, 'cancelled'::text])));
    CREATE UNIQUE INDEX verse_join_requests_pending_uniq ON verse_join_requests(verse_id, requester_user_id) WHERE status = 'pending';
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;`);
  await db.query(identityFn);
  await db.query(`REVOKE ALL ON FUNCTION public.ensure_self_verse_identity_v1(bigint,bigint,text,jsonb,jsonb,text) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION public.ensure_self_verse_identity_v1(bigint,bigint,text,jsonb,jsonb,text) TO service_role;`);

  await check('before the release: P t; D11 f; D12 f (the live baseline)', async () => {
    const rows = await readVerify();
    assert.equal(rows.length, 7);
    assert.deepEqual(byStep(rows), { P: [true, true, true], D11: [false], D12: [false, false, false] });
  });
  await check('after D11: the D11 row t; D12 still f; P t', async () => {
    await db.query(D11);
    assert.deepEqual(byStep(await readVerify()), { P: [true, true, true], D11: [true], D12: [false, false, false] });
  });
  await check('after D12: every row t', async () => {
    await db.query(D12);
    assert.deepEqual(byStep(await readVerify()), { P: [true, true, true], D11: [true], D12: [true, true, true] });
  });
  await check('re-running D11 and D12 changes nothing', async () => {
    await db.query(D11); await db.query(D12);
    assert.deepEqual(byStep(await readVerify()), { P: [true, true, true], D11: [true], D12: [true, true, true] });
  });
  await check('rollback D12, then D11: each step reads f again; P stays t', async () => {
    await db.query(D12R);
    assert.deepEqual(byStep(await readVerify()), { P: [true, true, true], D11: [true], D12: [false, false, false] });
    await db.query(D11R);
    assert.deepEqual(byStep(await readVerify()), { P: [true, true, true], D11: [false], D12: [false, false, false] });
  });
  process.stdout.write(`\n${checks} checks passed (verify script on disposable PostgreSQL ${(await db.query('SHOW server_version')).rows[0].server_version})\n`);
} finally {
  db.stop();
}
