// Release 2.2.19k (owner brief S1), migration 60: one engagement read for every surface, on a disposable PostgreSQL 17.
// Synthetic rows only; the contact/lifecycle/hidden dependencies are the definitions captured from production for
// migration 36 (release-2-2-5-counts/catalog.json), so the two reads are compared under the same live rules.
//   node tests/release2219kPostEngagement.pgproof.mjs        (docker, image postgres:17)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import pg from 'pg';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';

const catalog = JSON.parse(fs.readFileSync(new URL('../../docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-counts/catalog.json', import.meta.url)));
const definitions = [...catalog.result.functions.rows, ...catalog.result.dependencies.rows];
const definition = (name) => definitions.find((row) => row.signature.startsWith(`${name}(`)).definition;
const read = (name) => fs.readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), 'utf8').replace(/\r/g, '');
const M36 = read('PLATFORM_SWEEP_2026-11-04_36_post_counts.sql');
const M60 = read('PLATFORM_SWEEP_2026-11-19_60_post_engagement.sql');
const VERIFY = read('PLATFORM_SWEEP_2026-11-19_60_post_engagement.verify.sql');
const ROLLBACK = read('PLATFORM_SWEEP_2026-11-19_60_post_engagement.rollback.sql');

const db = await startDisposablePostgres('engagement-2219k', { image: 'postgres:17' });
let passed = 0;
const check = async (name, fn) => { await fn(); passed += 1; process.stdout.write(`PASS ${name}\n`); };
const as = async (sql, params) => {
  const c = new pg.Client({ connectionString: db.connectionString });
  await c.connect();
  try { await c.query('SET ROLE service_role'); return (await c.query(sql, params)).rows; } finally { await c.end(); }
};
const engagement = (ids = [101], viewer = 1) => as('SELECT * FROM public.post_engagement_v1($1,$2) ORDER BY post_id', [viewer, ids]);
const counts36 = (ids = [101], viewer = 1) => as('SELECT * FROM public.post_counts_for_reader_v1($1,$2) ORDER BY post_id', [viewer, ids]);

try {
  await db.query(`CREATE ROLE service_role; CREATE ROLE anon; CREATE ROLE authenticated;
    CREATE TABLE rora(id bigint PRIMARY KEY,eligibility_review_required boolean DEFAULT false);
    CREATE TABLE account_deletion_requests(cleanup_user_id bigint,status text);
    CREATE TABLE account_erasure_ledger(user_id bigint);
    CREATE TABLE account_restore_restrictions(user_id bigint);
    CREATE TABLE fixture_bans(user_id bigint PRIMARY KEY);
    CREATE FUNCTION account_is_banned_v1(bigint) RETURNS boolean LANGUAGE sql STABLE AS
      'SELECT EXISTS(SELECT 1 FROM fixture_bans WHERE user_id=$1)';
    CREATE TABLE verses(verse_id integer PRIMARY KEY,status text);
    CREATE TABLE rora_posts(id bigint PRIMARY KEY,user_id bigint,verse_id text,share_count integer,like_count integer,
      comment_count integer,view_count integer DEFAULT 0);
    CREATE TABLE rora_post_likes(post_id bigint,user_id bigint,PRIMARY KEY(post_id,user_id));
    CREATE TABLE rora_comments(id bigint PRIMARY KEY,post_id bigint,user_id bigint,parent_comment_id text);
    CREATE TABLE saved_content(id bigserial PRIMARY KEY,user_id bigint,content_id text,content_type text,
      UNIQUE(user_id,content_id,content_type));
    CREATE TABLE user_blocks(user_id bigint,blocked_user_id bigint,kind text);
    CREATE TABLE moderation_subject_state(subject_type text,subject_id text,visibility_state text,decision_state text,PRIMARY KEY(subject_type,subject_id));
    CREATE TABLE copyright_use_restrictions(active boolean,object_scope uuid,source_id text,source_table text);
    INSERT INTO rora(id) SELECT generate_series(1,20);
    -- 101: a Reader work with stale cached counters; 102: an untouched post.
    INSERT INTO rora_posts VALUES(101,2,NULL,7,999,999,12),(102,3,NULL,0,888,888,0);
    INSERT INTO rora_post_likes VALUES(101,1),(101,3),(101,4);
    INSERT INTO rora_comments VALUES(201,101,3,NULL),(202,101,4,NULL),(203,101,4,'201');
    -- Reader saves by 1, 3 and 5; a Main save of the same id by 4 is not a Reader save.
    INSERT INTO saved_content(user_id,content_id,content_type) VALUES(1,'101','reader_work'),(3,'101','reader_work'),
      (5,'101','reader_work'),(4,'101','post');`);
  for (const name of ['account_is_hidden', 'account_content_hidden_v1', 'contact_allowed_v1', 'lifecycle_hidden_existing_subjects',
    'lifecycle_hidden_subjects_before_copyright_v1', 'lifecycle_hidden_subjects']) await db.query(definition(name));
  await db.query(M36);
  // Production's runtime role reads rora_posts (the verify picks a live id); nothing else is granted here.
  await db.query('GRANT USAGE ON SCHEMA public TO service_role; GRANT SELECT ON rora_posts TO service_role');

  await check('forward apply; a second apply is refused by its precondition', async () => {
    await db.query(M60);
    await assert.rejects(db.query(M60), /m60_precondition/);
  });
  await check('verify runs clean as the runtime role', async () => {
    const notices = [];
    const c = new pg.Client({ connectionString: db.connectionString });
    c.on('notice', (n) => notices.push(n.message));
    await c.connect();
    try { await c.query(VERIFY); } finally { await c.end(); }
    assert(notices.includes('migration_60_verify_ok'), notices.join(','));
  });
  await check('likes, comments and shares equal migration 36 for the same reader (one source of truth)', async () => {
    const [e] = await engagement(); const [c] = await counts36();
    assert.deepEqual({ like: e.like_count, comment: e.comment_count, share: e.share_count },
      { like: c.like_count, comment: c.comment_count, share: c.share_count });
    assert.deepEqual({ like: e.like_count, comment: e.comment_count, share: e.share_count }, { like: '3', comment: '2', share: '7' });
  });
  await check('views are the per-person column; Reader saves count people, not Main saves', async () => {
    const [e] = await engagement();
    assert.equal(e.view_count, '12');
    assert.equal(e.save_count, '3');
  });
  await check('by-me flags follow the reader', async () => {
    assert.deepEqual((await engagement([101], 1)).map((r) => [r.liked_by_me, r.saved_by_me]), [[true, true]]);
    assert.deepEqual((await engagement([101], 4)).map((r) => [r.liked_by_me, r.saved_by_me]), [[true, false]]);
    assert.deepEqual((await engagement([101], 9)).map((r) => [r.liked_by_me, r.saved_by_me]), [[false, false]]);
  });
  await check('signed-out wall (NULL reader): no contact rule, hidden accounts still excluded, never by-me', async () => {
    await db.query("INSERT INTO user_blocks VALUES(1,3,'block')");
    assert.equal((await engagement([101], 1))[0].like_count, '2');  // reader 1 blocked 3: 3's like is not counted for them
    const [anon] = await engagement([101], null);
    assert.deepEqual([anon.like_count, anon.liked_by_me, anon.saved_by_me], ['3', false, false]);
    await db.query('DELETE FROM user_blocks');
    await db.query('INSERT INTO fixture_bans VALUES(3)');
    const [hidden] = await engagement([101], null);
    assert.deepEqual([hidden.like_count, hidden.comment_count, hidden.save_count], ['2', '1', '2']);
    await db.query('DELETE FROM fixture_bans');
  });
  await check('a held parent returns no row; a hidden reader gets nothing', async () => {
    await db.query("INSERT INTO moderation_subject_state VALUES('post','101','soft_hidden','pending_review')");
    assert.deepEqual(await engagement([101, 102]).then((rows) => rows.map((r) => r.post_id)), ['102']);
    await db.query('DELETE FROM moderation_subject_state');
    await db.query('INSERT INTO fixture_bans VALUES(1)');
    assert.deepEqual(await engagement([101], 1), []);
    await db.query('DELETE FROM fixture_bans');
  });
  await check('invalid batches and reader ids are refused', async () => {
    for (const ids of [[], null, [101, 101], [null], [0], [-1], Array.from({ length: 51 }, (_, i) => i + 1)]) {
      await assert.rejects(engagement(ids), { code: '22023' });
    }
    for (const viewer of [0, -1, '9007199254740992']) await assert.rejects(engagement([101], viewer), { code: '22023' });
  });
  await check('client roles cannot execute; the runtime has no table select; security definer with a pinned path', async () => {
    for (const role of ['anon', 'authenticated']) {
      await assert.rejects(db.query(`SET ROLE ${role}; SELECT * FROM post_engagement_v1(1,ARRAY[101]::bigint[])`), { code: '42501' });
      await db.query('RESET ROLE');
    }
    await assert.rejects(db.query('SET ROLE service_role; SELECT * FROM saved_content'), { code: '42501' });
    await db.query('RESET ROLE');
    const row = (await db.query("SELECT prosecdef, proconfig FROM pg_proc WHERE oid='post_engagement_v1(bigint,bigint[])'::regprocedure")).rows[0];
    assert.equal(row.prosecdef, true);
    assert(row.proconfig.includes('search_path=pg_catalog, public'));
  });
  await check('rollback removes only the read; migration 36 and every row stay; reapply restores', async () => {
    const before = await engagement();
    await db.query(ROLLBACK);
    assert.equal((await db.query("SELECT to_regprocedure('post_engagement_v1(bigint,bigint[])') IS NULL gone")).rows[0].gone, true);
    assert.equal((await counts36())[0].like_count, '3');
    assert.equal((await db.query('SELECT count(*)::int n FROM saved_content')).rows[0].n, 4);
    await db.query(M60);
    assert.deepEqual(await engagement(), before);
  });
  process.stdout.write(`${passed}/${passed} disposable PostgreSQL 17 checks PASS; captured live dependency definitions; synthetic rows only\n`);
} finally { db.stop(); }
