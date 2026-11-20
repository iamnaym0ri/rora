// Release 2.2.19n (owner brief S6 and S7.2), migration 66: post_engagement_v2 on a disposable PostgreSQL 17.
// v2 = migration 60's v1 + viewed_by_me, with comments counted with their visible replies. Synthetic rows only; the
// contact/lifecycle/hidden dependencies are the definitions captured from production (release-2-2-5-counts), as for
// migration 60's proof. Column types follow production (rora_comments.parent_comment_id bigint).
//   node tests/release2219nPostEngagementV2.pgproof.mjs        (docker, image postgres:17)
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
const M66 = read('PLATFORM_SWEEP_2026-11-20_66_post_engagement_v2.sql');
const VERIFY = read('PLATFORM_SWEEP_2026-11-20_66_post_engagement_v2.verify.sql');
const ROLLBACK = read('PLATFORM_SWEEP_2026-11-20_66_post_engagement_v2.rollback.sql');

const db = await startDisposablePostgres('engagement-2219n', { image: 'postgres:17' });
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
    CREATE TABLE rora_comments(id bigint PRIMARY KEY,post_id bigint,user_id bigint,parent_comment_id bigint);
    CREATE TABLE rora_post_views(post_id bigint NOT NULL,user_id bigint NOT NULL,first_viewed_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(post_id,user_id));
    CREATE TABLE saved_content(id bigserial PRIMARY KEY,user_id bigint,content_id text,content_type text,
      UNIQUE(user_id,content_id,content_type));
    CREATE TABLE user_blocks(user_id bigint,blocked_user_id bigint,kind text);
    CREATE TABLE moderation_subject_state(subject_type text,subject_id text,visibility_state text,decision_state text,PRIMARY KEY(subject_type,subject_id));
    CREATE TABLE copyright_use_restrictions(active boolean,object_scope uuid,source_id text,source_table text);
    INSERT INTO rora(id) SELECT generate_series(1,20);
    -- 101: a Reader work with stale cached counters; 102: an untouched post.
    INSERT INTO rora_posts VALUES(101,2,NULL,7,999,999,12),(102,3,NULL,0,888,888,0);
    INSERT INTO rora_post_likes VALUES(101,1),(101,3),(101,4);
    -- 201 and 202 top level; 203 answers 201 (production's parent_comment_id is bigint).
    INSERT INTO rora_comments VALUES(201,101,3,NULL),(202,101,4,NULL),(203,101,4,201);
    -- Reader 1 has viewed 101 (record_post_view's row); reader 4 has not.
    INSERT INTO rora_post_views(post_id,user_id) VALUES(101,1);
    -- Reader saves by 1, 3 and 5; a Main save of the same id by 4 is not a Reader save.
    INSERT INTO saved_content(user_id,content_id,content_type) VALUES(1,'101','reader_work'),(3,'101','reader_work'),
      (5,'101','reader_work'),(4,'101','post');`);
  for (const name of ['account_is_hidden', 'account_content_hidden_v1', 'contact_allowed_v1', 'lifecycle_hidden_existing_subjects',
    'lifecycle_hidden_subjects_before_copyright_v1', 'lifecycle_hidden_subjects']) await db.query(definition(name));
  await db.query(M36);
  // Production's runtime role reads rora_posts (the verify picks a live id); nothing else is granted here.
  await db.query('GRANT USAGE ON SCHEMA public TO service_role; GRANT SELECT ON rora_posts TO service_role');

  await db.query(M60);
  const v1 = (ids = [101], viewer = 1) => as('SELECT * FROM public.post_engagement_v1($1,$2) ORDER BY post_id', [viewer, ids]);
  const v2 = (ids = [101], viewer = 1) => as('SELECT * FROM public.post_engagement_v2($1,$2) ORDER BY post_id', [viewer, ids]);

  await check('forward apply; a second apply is refused by its precondition', async () => {
    await db.query(M66);
    await assert.rejects(db.query(M66), /m66_precondition/);
  });
  await check('verify runs clean as the runtime role', async () => {
    const notices = [];
    const c = new pg.Client({ connectionString: db.connectionString });
    c.on('notice', (n) => notices.push(n.message));
    await c.connect();
    try { await c.query(VERIFY); } finally { await c.end(); }
    assert(notices.includes('migration_66_verify_ok'), notices.join(','));
  });
  await check('comments include visible replies (v1 counted top level only); every other column equals v1', async () => {
    const [a] = await v1(); const [b] = await v2();
    assert.equal(a.comment_count, '2');
    assert.equal(b.comment_count, '3');
    for (const k of ['post_id', 'like_count', 'liked_by_me', 'share_count', 'view_count', 'save_count', 'saved_by_me']) assert.deepEqual(b[k], a[k], k);
  });
  await check('a reply under a held or hidden comment is not counted; a held reply is not counted', async () => {
    await db.query("INSERT INTO moderation_subject_state VALUES('comment','201','soft_hidden','pending_review')");
    assert.equal((await v2())[0].comment_count, '1'); // 202 only: 201 held, 203 answers it
    await db.query('DELETE FROM moderation_subject_state');
    await db.query("INSERT INTO moderation_subject_state VALUES('comment','203','visible','pending_review')");
    assert.equal((await v2())[0].comment_count, '2');
    await db.query('DELETE FROM moderation_subject_state');
    await db.query("INSERT INTO user_blocks VALUES(1,3,'block')"); // reader 1 blocked 3, who wrote 201
    assert.equal((await v2([101], 1))[0].comment_count, '1');
    assert.equal((await v1([101], 1))[0].comment_count, '1');
    await db.query('DELETE FROM user_blocks');
  });
  await check('viewed_by_me follows the reader; the signed-out wall is never "viewed"', async () => {
    assert.equal((await v2([101], 1))[0].viewed_by_me, true);
    assert.equal((await v2([101], 4))[0].viewed_by_me, false);
    assert.equal((await v2([101], null))[0].viewed_by_me, false);
    assert.equal((await v2([102], 1))[0].viewed_by_me, false);
  });
  await check('the same refusals as v1: held post, hidden reader, invalid batches', async () => {
    await db.query("INSERT INTO moderation_subject_state VALUES('post','101','soft_hidden','pending_review')");
    assert.deepEqual((await v2([101, 102])).map((r) => r.post_id), ['102']);
    await db.query('DELETE FROM moderation_subject_state');
    await db.query('INSERT INTO fixture_bans VALUES(1)');
    assert.deepEqual(await v2([101], 1), []);
    await db.query('DELETE FROM fixture_bans');
    for (const ids of [[], null, [101, 101], [0], Array.from({ length: 51 }, (_, i) => i + 1)]) await assert.rejects(v2(ids), { code: '22023' });
  });
  await check('client roles cannot execute; security definer with a pinned path', async () => {
    for (const role of ['anon', 'authenticated']) {
      await assert.rejects(db.query(`SET ROLE ${role}; SELECT * FROM post_engagement_v2(1,ARRAY[101]::bigint[])`), { code: '42501' });
      await db.query('RESET ROLE');
    }
    const row = (await db.query("SELECT prosecdef, proconfig FROM pg_proc WHERE oid='post_engagement_v2(bigint,bigint[])'::regprocedure")).rows[0];
    assert.equal(row.prosecdef, true);
    assert(row.proconfig.includes('search_path=pg_catalog, public'));
  });
  await check('rollback removes only v2; v1 and every row stay; reapply restores', async () => {
    const before = await v2();
    await db.query(ROLLBACK);
    assert.equal((await db.query("SELECT to_regprocedure('post_engagement_v2(bigint,bigint[])') IS NULL gone")).rows[0].gone, true);
    assert.equal((await v1())[0].comment_count, '2');
    assert.equal((await db.query('SELECT count(*)::int n FROM rora_post_views')).rows[0].n, 1);
    await db.query(M66);
    assert.deepEqual(await v2(), before);
  });
  process.stdout.write(`${passed}/${passed} disposable PostgreSQL 17 checks PASS; captured live dependency definitions; synthetic rows only\n`);
} finally { db.stop(); }
