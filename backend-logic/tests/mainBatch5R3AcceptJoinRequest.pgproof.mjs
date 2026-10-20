// MAIN-B5 round 3, D12 (C5-3.04; iMac review #502 R1): accept_verse_join_request_v1
// on the disposable PostgreSQL helper, with the LIVE ensure_self_verse_identity_v1
// (pg_get_functiondef, read-only, 2026-10-20: tests/fixtures/...) and the live
// verse_join_requests shape. Includes a real two-connection lock race.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const identityFn = read('./fixtures/ensure_self_verse_identity_v1.live-2026-10-20.sql');
const migration = read('../scripts/sql/MAIN_B5R3_2026-10-20_accept_verse_join_request.sql');
const rollback = read('../scripts/sql/MAIN_B5R3_2026-10-20_accept_verse_join_request.rollback.sql');
const db = await startDisposablePostgres('b5r3-accept-join', { dataTmpfsMb: 96 });
let checks = 0;
const check = async (label, fn) => { await fn(); checks += 1; process.stdout.write(`PASS ${label}\n`); };
const one = async (sql, params) => (await db.query(sql, params)).rows[0];
const failure = async (promise) => promise.then(() => null, (error) => error);
const OWNER = 28, REQUESTER = 41, OTHER = 52;
const accept = async (id, attempt, owner = OWNER) => {
  const client = new pg.Client({ connectionString: db.connectionString });
  await client.connect();
  try {
    await client.query('SET ROLE service_role');
    return (await client.query('SELECT public.accept_verse_join_request_v1($1, $2, $3, $4) AS r', [id, attempt, owner, { username: 'fixture_requester' }])).rows[0].r;
  } finally { await client.end(); }
};
const ask = async (verseId, requester, acceptance, status = 'approved') => (await one(
  `INSERT INTO verse_join_requests(verse_id, requester_user_id, status, decided_at, decided_by_user_id, metadata)
   VALUES ($1, $2, $3, CASE WHEN $3 = 'pending' THEN NULL ELSE now() END, CASE WHEN $3 = 'pending' THEN NULL ELSE ${OWNER} END, $4) RETURNING id`,
  [verseId, requester, status, acceptance ? { acceptance } : {}])).id;
const members = async (verseId, user) => (await one(`SELECT count(*)::int n FROM verse_memberships WHERE verse_id = $1 AND user_id = $2 AND status = 'active'`, [verseId, user])).n;
const state = async (id) => one(`SELECT status, metadata #>> '{acceptance,state}' AS acceptance, metadata #>> '{acceptance,attempt}' AS attempt FROM verse_join_requests WHERE id = $1`, [id]);
const inProgress = (attempt) => ({ state: 'in_progress', attempt, startedAt: new Date().toISOString() });

try {
  await db.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TABLE rora(id bigint PRIMARY KEY);
    CREATE TABLE verses(verse_id integer PRIMARY KEY, owner_user_id bigint, template_key text, is_predefined boolean DEFAULT false);
    CREATE TABLE verse_sub_accounts(id bigserial PRIMARY KEY, user_id bigint NOT NULL, versetype text, verse_id bigint, profiledata jsonb,
      acc_settings jsonb, deactivated_at timestamptz, purge_after timestamptz, purged_at timestamptz, leave_reason text, last_active_at timestamptz);
    CREATE UNIQUE INDEX verse_sub_accounts_user_verse ON verse_sub_accounts(user_id, verse_id) WHERE verse_id IS NOT NULL;
    CREATE TABLE verse_memberships(id bigserial PRIMARY KEY, verse_id bigint NOT NULL, user_id bigint NOT NULL, role text, subaccount_id bigint,
      status text, joined_at timestamptz, UNIQUE (verse_id, user_id));
    CREATE TABLE verse_join_requests(id bigserial PRIMARY KEY,
      verse_id integer NOT NULL REFERENCES verses(verse_id) ON DELETE CASCADE,
      requester_user_id bigint NOT NULL REFERENCES rora(id) ON DELETE CASCADE,
      status text NOT NULL DEFAULT 'pending' CHECK (status = ANY (ARRAY['pending','approved','declined','cancelled'])),
      message text, created_at timestamptz NOT NULL DEFAULT now(), decided_at timestamptz,
      decided_by_user_id bigint REFERENCES rora(id) ON DELETE SET NULL, metadata jsonb NOT NULL DEFAULT '{}'::jsonb);
    CREATE UNIQUE INDEX verse_join_requests_pending_uniq ON verse_join_requests(verse_id, requester_user_id) WHERE status = 'pending';
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    INSERT INTO rora VALUES (${OWNER}), (${REQUESTER}), (${OTHER});
    INSERT INTO verses VALUES (404, ${OWNER}, 'aesthetic_club', false), (405, ${OWNER}, 'aesthetic_club', false), (406, ${OWNER}, 'aesthetic_club', false),
      (407, ${OWNER}, 'aesthetic_club', false), (408, ${OWNER}, 'aesthetic_club', false), (409, ${OWNER}, 'aesthetic_club', false);`);
  await db.query(identityFn);
  await db.query(`REVOKE ALL ON FUNCTION public.ensure_self_verse_identity_v1(bigint,bigint,text,jsonb,jsonb,text) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION public.ensure_self_verse_identity_v1(bigint,bigint,text,jsonb,jsonb,text) TO service_role;`);
  await db.query(migration);

  await check('grants: only service_role (the backend runtime identity) may execute D12; anon and authenticated are refused', async () => {
    for (const role of ['anon', 'authenticated']) {
      const error = await failure(db.query(`SET ROLE ${role}; SELECT public.accept_verse_join_request_v1(-1, 'x', -1, '{}')`));
      assert.equal(error?.code, '42501', role);
    }
    const def = await one(`SELECT prosecdef, proconfig FROM pg_proc WHERE proname = 'accept_verse_join_request_v1'`);
    assert.equal(def.prosecdef, true);
    assert.deepEqual(def.proconfig, ['search_path=public, pg_temp']);
  });
  await check('D-066 runtime-identity call: service_role executes it; an unknown request is "missing" and writes nothing', async () => {
    assert.deepEqual(await accept(-1, 'probe', -1), { outcome: 'missing' });
    assert.deepEqual(await accept(999999, 'probe'), { outcome: 'missing' });
  });
  await check('the attempt holding the request: membership, persona and "done" commit together; created true', async () => {
    const id = await ask(404, REQUESTER, inProgress('A'));
    const r = await accept(id, 'A');
    assert.equal(r.outcome, 'accepted'); assert.equal(r.created, true); assert.ok(r.subaccountId);
    assert.equal(await members(404, REQUESTER), 1);
    assert.deepEqual(await state(id), { status: 'approved', acceptance: 'done', attempt: 'A' });
    // A replay of the same attempt is not a second acceptance.
    assert.equal((await accept(id, 'A')).outcome, 'superseded');
    assert.equal(await members(404, REQUESTER), 1);
  });
  await check('review case: an attempt taken over, then a failed takeover released and the request cancelled, commits NOTHING when the old attempt arrives', async () => {
    const id = await ask(405, REQUESTER, inProgress('OLD'));
    await db.query(`UPDATE verse_join_requests SET metadata = jsonb_set(metadata, '{acceptance,attempt}', '"NEW"') WHERE id = $1`, [id]);
    await db.query(`UPDATE verse_join_requests SET status = 'pending', decided_at = NULL, decided_by_user_id = NULL, metadata = metadata - 'acceptance' WHERE id = $1`, [id]);
    await db.query(`UPDATE verse_join_requests SET status = 'cancelled', decided_at = now() WHERE id = $1 AND status = 'pending'`, [id]);
    const late = await accept(id, 'OLD');
    assert.deepEqual(late, { outcome: 'superseded', status: 'cancelled', acceptance: null });
    assert.equal(await members(405, REQUESTER), 0);
    assert.equal((await one(`SELECT count(*)::int n FROM verse_sub_accounts WHERE verse_id = 405`)).n, 0);
  });
  await check('an old attempt after a NEWER attempt finished: superseded, no second membership', async () => {
    const id = await ask(406, REQUESTER, inProgress('NEW2'));
    assert.equal((await accept(id, 'NEW2')).outcome, 'accepted');
    assert.equal((await accept(id, 'OLD2')).outcome, 'superseded');
    assert.equal(await members(406, REQUESTER), 1);
  });
  await check('real lock race: a takeover holding the row makes the old attempt wait, then see the new attempt and commit nothing', async () => {
    const id = await ask(407, REQUESTER, inProgress('SLOW'));
    const takeover = new pg.Client({ connectionString: db.connectionString });
    await takeover.connect();
    try {
      await takeover.query('BEGIN');
      await takeover.query('SELECT id FROM verse_join_requests WHERE id = $1 FOR UPDATE', [id]);
      const old = accept(id, 'SLOW');
      await new Promise((resolve) => setTimeout(resolve, 400));
      const waiting = (await one(`SELECT count(*)::int n FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND query LIKE '%accept_verse_join_request_v1%'`)).n;
      assert.equal(waiting, 1, 'the old attempt is blocked on the request row');
      await takeover.query(`UPDATE verse_join_requests SET metadata = jsonb_set(metadata, '{acceptance,attempt}', '"TAKEN"') WHERE id = $1`, [id]);
      await takeover.query('COMMIT');
      const result = await old;
      assert.equal(result.outcome, 'superseded');
      assert.equal(await members(407, REQUESTER), 0);
    } finally { await takeover.end(); }
  });
  await check('a banned member: the identity function raises and the whole call commits nothing (still in progress)', async () => {
    await db.query(`INSERT INTO verse_memberships(verse_id, user_id, role, status) VALUES (408, ${REQUESTER}, 'member', 'banned')`);
    const id = await ask(408, REQUESTER, inProgress('BAN'));
    const error = await failure(accept(id, 'BAN'));
    assert.equal(error?.code, 'P0001');
    assert.deepEqual(await state(id), { status: 'approved', acceptance: 'in_progress', attempt: 'BAN' });
    assert.equal((await one(`SELECT count(*)::int n FROM verse_sub_accounts WHERE verse_id = 408`)).n, 0);
  });
  await check('ownership moved: not_owner, nothing written; a pending, cancelled or declined request is never accepted', async () => {
    const id = await ask(409, REQUESTER, inProgress('OWN'));
    assert.deepEqual(await accept(id, 'OWN', OTHER), { outcome: 'not_owner' });
    assert.equal(await members(409, REQUESTER), 0);
    assert.deepEqual(await state(id), { status: 'approved', acceptance: 'in_progress', attempt: 'OWN' });
    for (const status of ['pending', 'declined', 'cancelled']) {
      await db.query(`UPDATE verse_join_requests SET status = $2, metadata = '{"acceptance":{"state":"in_progress","attempt":"OWN"}}' WHERE id = $1`, [id, status]);
      assert.equal((await accept(id, 'OWN')).outcome, 'superseded', status);
    }
    assert.equal(await members(409, REQUESTER), 0);
  });
  await check('rollback drops only the function (memberships stay); it is idempotent; D12 re-applies', async () => {
    await db.query(rollback);
    assert.equal((await one(`SELECT count(*)::int n FROM pg_proc WHERE proname = 'accept_verse_join_request_v1'`)).n, 0);
    assert.equal(await members(404, REQUESTER), 1);
    await db.query(rollback);
    await db.query(migration);
    await db.query(migration);
    assert.deepEqual(await accept(-1, 'probe', -1), { outcome: 'missing' });
  });

  process.stdout.write(`\n${checks} checks passed (D12 on disposable PostgreSQL ${(await one('SHOW server_version')).server_version})\n`);
} finally {
  db.stop();
}
