// MAIN-B5 C5-1.4: the comment-receipt migration, exercised ONLY on the
// disposable PostgreSQL helper, over the live table shapes and the live
// definitions of record_client_operation_v1 and both v1 mutation functions
// (tests/fixtures/mainBatch5LiveCommentFunctions.sql, captured read-only).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const live = read('./fixtures/mainBatch5LiveCommentFunctions.sql');
const migration = read('../scripts/sql/MAIN_B5_2026-10-18_comment_operation_receipts.sql');
const rollback = read('../scripts/sql/MAIN_B5_2026-10-18_comment_operation_receipts.rollback.sql');
const db = await startDisposablePostgres('b5-comment-receipts', { dataTmpfsMb: 96 });
let checks = 0;
const check = async (label, fn) => { await fn(); checks += 1; process.stdout.write(`PASS ${label}\n`); };
const HASH = 'v1:k1:' + 'a'.repeat(64);
const OP = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const one = async (sql, params) => (await db.query(sql, params)).rows[0];
const rejects = async (promise, code) => assert.equal((await promise.then(() => null, (error) => error))?.code, code);
const editMain = (op, text = 'edited text', comment = 11) => one(`SELECT * FROM mutate_owned_rora_comment_v2($1, 5, 30, 'edit', $2, $3, $4)`, [comment, text, op, op ? HASH : null]);

try {
  // Live roles (read 2026-10-18): service_role has BYPASSRLS; anon and authenticated do not.
  await db.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE TABLE rora(id bigint PRIMARY KEY);
    CREATE TABLE verses(verse_id integer PRIMARY KEY);
    CREATE TABLE rora_posts(id bigint PRIMARY KEY, comment_count integer DEFAULT 0);
    CREATE TABLE rora_comments(id bigint PRIMARY KEY, post_id bigint, parent_comment_id bigint, user_id bigint, text text,
      created_at timestamptz DEFAULT now(), verse_subaccount_id bigint, edited_at timestamptz, client_operation_id uuid, client_request_hash text);
    CREATE TABLE profile_verse_comments(id bigserial PRIMARY KEY, verse_id integer NOT NULL REFERENCES verses(verse_id) ON DELETE CASCADE,
      user_id bigint NOT NULL REFERENCES rora(id) ON DELETE CASCADE, parent_comment_id bigint REFERENCES profile_verse_comments(id) ON DELETE CASCADE,
      body text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), edited_at timestamptz,
      CONSTRAINT profile_verse_comments_body_check CHECK (char_length(btrim(body)) >= 1 AND char_length(btrim(body)) <= 2000));
    CREATE TABLE client_operation_receipts(user_id bigint, kind text, operation_id uuid, request_hash text, result_id bigint,
      created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (user_id, kind, operation_id),
      CONSTRAINT client_operation_receipts_kind_check CHECK (kind = ANY (ARRAY['main_message','main_post','main_comment'])));
    CREATE TABLE client_operation_tombstones(user_id bigint, kind text, operation_id uuid, cancelled_at timestamptz DEFAULT now(), reason text,
      PRIMARY KEY (user_id, kind, operation_id));
    ALTER TABLE client_operation_receipts ENABLE ROW LEVEL SECURITY; ALTER TABLE profile_verse_comments ENABLE ROW LEVEL SECURITY;
    GRANT SELECT, INSERT, DELETE ON client_operation_receipts TO service_role;
    GRANT DELETE, INSERT, SELECT, UPDATE ON profile_verse_comments TO authenticated;
    GRANT ALL ON profile_verse_comments, rora_comments, rora_posts TO service_role;`);
  await db.query(live);
  await db.query(`CREATE TRIGGER record_client_operation AFTER INSERT ON rora_comments FOR EACH ROW EXECUTE FUNCTION record_client_operation_v1('main_comment','user_id');
    INSERT INTO rora VALUES (30), (41); INSERT INTO verses VALUES (303); INSERT INTO rora_posts VALUES (5, 1);
    INSERT INTO rora_comments(id, post_id, user_id, text, client_operation_id, client_request_hash) VALUES (11, 5, 30, 'original', '${OP(900)}', '${HASH}'), (12, 5, 41, 'someone else', NULL, NULL);
    INSERT INTO profile_verse_comments(id, verse_id, user_id, body) VALUES (21, 303, 30, 'profile original');`);
  const before = await one(`SELECT count(*)::int n FROM client_operation_receipts`);
  const aclBefore = await one(`SELECT relacl::text acl, relrowsecurity rls FROM pg_class WHERE oid = 'public.profile_verse_comments'::regclass`);
  await db.query(migration);

  await check('ledger CHECK validated with the three new kinds; the existing receipt is intact', async () => {
    const row = await one(`SELECT convalidated, pg_get_constraintdef(oid) def FROM pg_constraint WHERE conname = 'client_operation_receipts_kind_check'`);
    assert.equal(row.convalidated, true);
    for (const kind of ['main_comment_edit', 'profile_verse_comment', 'profile_verse_comment_edit', 'main_comment']) assert.match(row.def, new RegExp(`'${kind}'`));
    assert.equal((await one(`SELECT count(*)::int n FROM client_operation_receipts`)).n, before.n);
  });
  await check('keyed edit updates and writes its receipt in the same transaction', async () => {
    const row = await editMain(OP(1));
    assert.equal(row.outcome, 'updated'); assert.equal(row.result.text, 'edited text');
    const receipt = await one(`SELECT * FROM client_operation_receipts WHERE kind = 'main_comment_edit' AND operation_id = $1`, [OP(1)]);
    assert.equal(Number(receipt.result_id), 11); assert.equal(Number(receipt.user_id), 30); assert.equal(receipt.request_hash, HASH);
  });
  await check('a replay of the same operation changes nothing and reports receipt_exists', async () => {
    const editedAt = (await one(`SELECT edited_at FROM rora_comments WHERE id = 11`)).edited_at;
    const replay = await editMain(OP(1), 'a different text');
    assert.equal(replay.outcome, 'receipt_exists'); assert.equal(replay.result, null);
    const now = await one(`SELECT text, edited_at FROM rora_comments WHERE id = 11`);
    assert.equal(now.text, 'edited text'); assert.equal(now.edited_at.getTime(), editedAt.getTime());
  });
  await check('concurrent submissions of one operation commit exactly once', async () => {
    const clients = await Promise.all([0, 1, 2].map(async () => { const c = new pg.Client({ connectionString: db.connectionString }); await c.connect(); return c; }));
    try {
      const outcomes = await Promise.all(clients.map((c, i) => c.query(`SELECT outcome FROM mutate_owned_rora_comment_v2(11, 5, 30, 'edit', $1, $2, $3)`, [`race ${i}`, OP(2), HASH])));
      const list = outcomes.map((r) => r.rows[0].outcome).sort();
      assert.deepEqual(list, ['receipt_exists', 'receipt_exists', 'updated']);
      assert.equal((await one(`SELECT count(*)::int n FROM client_operation_receipts WHERE operation_id = $1`, [OP(2)])).n, 1);
    } finally { await Promise.all(clients.map((c) => c.end())); }
  });
  await check('not owned, invalid text and keyed delete write no receipt; unkeyed calls behave exactly as v1', async () => {
    assert.equal((await editMain(OP(3), 'x', 12)).outcome, 'not_found');
    assert.equal((await editMain(OP(4), '   ')).outcome, 'invalid_text');
    assert.equal((await one(`SELECT outcome FROM mutate_owned_rora_comment_v2(11, 5, 30, 'delete', NULL, $1, $2)`, [OP(5), HASH])).outcome, 'invalid_operation');
    assert.equal((await one(`SELECT count(*)::int n FROM client_operation_receipts WHERE operation_id IN ($1, $2, $3)`, [OP(3), OP(4), OP(5)])).n, 0);
    const v2 = await editMain(null, 'unkeyed edit');
    assert.equal(v2.outcome, 'updated');
    await rejects(db.query(`SELECT * FROM mutate_owned_rora_comment_v2(11, 5, 30, 'edit', 'x', $1, 'short')`, [OP(6)]), 'P0001');
  });
  await check('keyed Profile create: the receipt trigger records it; a duplicate operation inserts nothing', async () => {
    const created = await one(`INSERT INTO profile_verse_comments(verse_id, user_id, body, client_operation_id, client_request_hash)
      VALUES (303, 30, 'keyed profile comment', $1, $2) RETURNING id`, [OP(7), HASH]);
    const receipt = await one(`SELECT result_id FROM client_operation_receipts WHERE kind = 'profile_verse_comment' AND operation_id = $1`, [OP(7)]);
    assert.equal(Number(receipt.result_id), Number(created.id));
    await rejects(db.query(`INSERT INTO profile_verse_comments(verse_id, user_id, body, client_operation_id, client_request_hash)
      VALUES (303, 30, 'keyed profile comment', $1, $2)`, [OP(7), HASH]), '23505');
    assert.equal((await one(`SELECT count(*)::int n FROM profile_verse_comments WHERE body = 'keyed profile comment'`)).n, 1);
    assert.equal((await one(`INSERT INTO profile_verse_comments(verse_id, user_id, body) VALUES (303, 41, 'unkeyed') RETURNING client_operation_id`)).client_operation_id, null);
  });
  await check('keyed Profile edit receipts once and replays as receipt_exists', async () => {
    const first = await one(`SELECT * FROM mutate_owned_profile_verse_comment_v2(21, 303, 30, 'edit', 'profile edited', $1, $2)`, [OP(8), HASH]);
    assert.equal(first.outcome, 'updated'); assert.equal(first.result.body, 'profile edited');
    const replay = await one(`SELECT * FROM mutate_owned_profile_verse_comment_v2(21, 303, 30, 'edit', 'other', $1, $2)`, [OP(8), HASH]);
    assert.equal(replay.outcome, 'receipt_exists');
    assert.equal((await one(`SELECT body FROM profile_verse_comments WHERE id = 21`)).body, 'profile edited');
  });
  await check('runtime identity (one persistent role-switched client): service_role runs both v2 functions and reads the new column; anon and authenticated are refused; table ACL/RLS unchanged', async () => {
    for (const fn of ['mutate_owned_rora_comment_v2(bigint,bigint,bigint,text,text,uuid,text)', 'mutate_owned_profile_verse_comment_v2(bigint,bigint,bigint,text,text,uuid,text)']) {
      const row = await one(`SELECT has_function_privilege('service_role', $1, 'EXECUTE') s, has_function_privilege('anon', $1, 'EXECUTE') a,
        has_function_privilege('authenticated', $1, 'EXECUTE') u`, [`public.${fn}`]);
      assert.deepEqual([row.s, row.a, row.u], [true, false, false]);
    }
    // Review of c27eca4c: db.query() may use a new connection per call, so the
    // role switch and the mutation run on ONE persistent client here (D-066).
    const client = new pg.Client({ connectionString: db.connectionString });
    await client.connect();
    try {
      await client.query('SET ROLE service_role');
      assert.equal((await client.query('SELECT current_user AS u')).rows[0].u, 'service_role');
      assert.equal((await client.query(`SELECT outcome FROM mutate_owned_rora_comment_v2(11, 5, 30, 'edit', 'as service role', $1, $2)`, [OP(9), HASH])).rows[0].outcome, 'updated');
      assert.equal((await client.query(`SELECT outcome FROM mutate_owned_profile_verse_comment_v2(21, 303, 30, 'edit', 'profile as service role', $1, $2)`, [OP(10), HASH])).rows[0].outcome, 'updated');
      // The release proposal's runtime-identity read of the new columns.
      assert.equal((await client.query('SELECT client_operation_id FROM profile_verse_comments WHERE id = 21')).rowCount, 1);
      assert.equal((await client.query('SELECT current_user AS u')).rows[0].u, 'service_role', 'still the runtime role');
      for (const role of ['anon', 'authenticated']) {
        await client.query('RESET ROLE'); await client.query(`SET ROLE ${role}`);
        await rejects(client.query(`SELECT * FROM mutate_owned_rora_comment_v2(11, 5, 30, 'edit', 'x', $1, $2)`, [OP(11), HASH]), '42501');
        await rejects(client.query(`SELECT * FROM mutate_owned_profile_verse_comment_v2(21, 303, 30, 'edit', 'x', $1, $2)`, [OP(11), HASH]), '42501');
      }
    } finally { await client.end(); }
    assert.equal((await one(`SELECT text FROM rora_comments WHERE id = 11`)).text, 'as service role');
    assert.equal((await one(`SELECT body FROM profile_verse_comments WHERE id = 21`)).body, 'profile as service role');
    assert.deepEqual(await one(`SELECT relacl::text acl, relrowsecurity rls FROM pg_class WHERE oid = 'public.profile_verse_comments'::regclass`), aclBefore);
  });
  await check('migration re-runs to the same end state', async () => {
    await db.query(migration);
    assert.equal((await one(`SELECT count(*)::int n FROM pg_trigger WHERE tgrelid = 'public.profile_verse_comments'::regclass AND tgname = 'record_client_operation'`)).n, 1);
  });
  await check('rollback refuses while new-kind receipts exist, then restores the old schema once they are gone', async () => {
    await rejects(db.query(rollback), 'P0001');
    assert.equal((await one(`SELECT count(*)::int n FROM client_operation_receipts WHERE kind = 'main_comment_edit'`)).n > 0, true);
    await db.query(`DELETE FROM client_operation_receipts WHERE kind IN ('main_comment_edit','profile_verse_comment','profile_verse_comment_edit');
      UPDATE profile_verse_comments SET client_operation_id = NULL, client_request_hash = NULL;`); // disposable fixture only
    await db.query(rollback);
    assert.equal((await one(`SELECT to_regprocedure('public.mutate_owned_rora_comment_v2(bigint,bigint,bigint,text,text,uuid,text)') fn`)).fn, null);
    assert.equal((await one(`SELECT count(*)::int n FROM information_schema.columns WHERE table_name = 'profile_verse_comments' AND column_name LIKE 'client_%'`)).n, 0);
  });
  process.stdout.write(`${checks} checks passed on disposable PostgreSQL\n`);
} finally {
  db.stop();
}
