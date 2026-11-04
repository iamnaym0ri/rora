// Synthetic rows only. Actual captured contact/lifecycle definitions; the ban
// predicate is an isolated fixture edge. This is not a full production restore.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import pg from 'pg';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';
const catalog = JSON.parse(fs.readFileSync(new URL('../../docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-counts/catalog.json', import.meta.url)));
const definitions = [...catalog.result.functions.rows, ...catalog.result.dependencies.rows];
const definition = name => definitions.find(row => row.signature.startsWith(`${name}(`)).definition;
const sql = fs.readFileSync(new URL('../scripts/sql/PLATFORM_SWEEP_2026-11-04_36_post_counts.sql',import.meta.url),'utf8');
const rollback = fs.readFileSync(new URL('../scripts/sql/PLATFORM_SWEEP_2026-11-04_36_post_counts.rollback.sql',import.meta.url),'utf8');
const db = await startDisposablePostgres('sweep-counts', { image:'postgres:17' });
let passed=0;
const check = async (name,fn) => { await fn(); passed++; process.stdout.write(`PASS ${name}\n`); };
const runtime = async (ids=[101],viewer=1) => {
  const c=new pg.Client({connectionString:db.connectionString});await c.connect();
  try { await c.query('SET ROLE service_role'); return (await c.query('SELECT * FROM public.post_counts_for_reader_v1($1,$2)',[viewer,ids])).rows; }
  finally { await c.end(); }
};
const one = async () => (await runtime())[0];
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
    CREATE TABLE rora_posts(id bigint PRIMARY KEY,user_id bigint,verse_id text,share_count integer,like_count integer,comment_count integer);
    CREATE TABLE rora_post_likes(post_id bigint,user_id bigint,PRIMARY KEY(post_id,user_id));
    CREATE TABLE rora_comments(id bigint PRIMARY KEY,post_id bigint,user_id bigint,parent_comment_id text);
    CREATE INDEX counts_comments_post ON rora_comments(post_id);
    CREATE TABLE user_blocks(user_id bigint,blocked_user_id bigint,kind text);
    CREATE INDEX counts_blocks ON user_blocks(user_id,blocked_user_id);
    CREATE TABLE moderation_subject_state(subject_type text,subject_id text,visibility_state text,decision_state text,PRIMARY KEY(subject_type,subject_id));
    CREATE TABLE copyright_use_restrictions(active boolean,object_scope uuid,source_id text,source_table text);
    INSERT INTO rora(id) SELECT generate_series(1,20);
    INSERT INTO rora_posts VALUES(101,2,NULL,7,999,999),(102,3,NULL,0,888,888);
    INSERT INTO rora_post_likes VALUES(101,3),(101,4);
    INSERT INTO rora_comments VALUES(201,101,3,NULL),(202,101,4,NULL),(203,101,4,'201');`);
  for (const name of ['account_is_hidden','account_content_hidden_v1','contact_allowed_v1','lifecycle_hidden_existing_subjects','lifecycle_hidden_subjects_before_copyright_v1','lifecycle_hidden_subjects']) await db.query(definition(name));
  await check('forward apply and guarded reapply',async()=>{await db.query(sql);await db.query(sql);});
  await check('runtime role reads actual rows despite stale cached counters; replies excluded',async()=>{
    assert.deepEqual(await one(),{post_id:'101',like_count:'2',comment_count:'2',share_count:'7'});
  });
  await check('real zero, missing parent and multi-post batch',async()=>{
    const rows=await runtime([101,102,999]);assert.equal(rows.length,2);
    assert.deepEqual(rows.find(r=>r.post_id==='102'),{post_id:'102',like_count:'0',comment_count:'0',share_count:'0'});
  });
  await check('PUBLIC, anonymous and authenticated cannot execute; runtime has no table select',async()=>{
    for (const role of ['anon','authenticated']) await assert.rejects(db.query(`SET ROLE ${role}; SELECT * FROM post_counts_for_reader_v1(1,ARRAY[101]::bigint[])`),{code:'42501'});
    await assert.rejects(db.query('SET ROLE service_role; SELECT * FROM rora_comments'),{code:'42501'});
    const acl=(await db.query("SELECT proacl::text acl,prosecdef,proconfig FROM pg_proc WHERE oid='post_counts_for_reader_v1(bigint,bigint[])'::regprocedure")).rows[0];
    assert.equal(acl.prosecdef,true);assert(!acl.acl.includes(',=X'));assert(acl.proconfig.includes('search_path=pg_catalog, public'));
  });
  await check('invalid batches and viewer IDs rejected before any result',async()=>{
    for (const ids of [[],null,[101,101],[null],[0],[-1],['9007199254740992'],Array.from({length:51},(_,i)=>i+1),[[101,102],[103,104]]]) await assert.rejects(runtime(ids),{code:'22023'});
    for(const viewer of [null,0,-1,'9007199254740992']) await assert.rejects(runtime([101],viewer),{code:'22023'});
    assert.deepEqual(await runtime(Array.from({length:50},(_,i)=>500+i)),[]);
  });
  await check('blocks both directions hide actors; restrict is not a block',async()=>{
    for(const [a,b] of [[1,3],[3,1]]){
      await db.query("INSERT INTO user_blocks VALUES($1,$2,'block')",[a,b]);
      assert.equal((await one()).like_count,'1');assert.equal((await one()).comment_count,'1');await db.query('DELETE FROM user_blocks');
    }
    await db.query("INSERT INTO user_blocks VALUES(1,3,'restrict')");assert.equal((await one()).like_count,'2');await db.query('DELETE FROM user_blocks');
  });
  await check('all lifecycle states and bans exclude actor activity',async()=>{
    for(const [add,clear] of [
      ["UPDATE rora SET eligibility_review_required=true WHERE id=3","UPDATE rora SET eligibility_review_required=false WHERE id=3"],
      ["INSERT INTO account_deletion_requests VALUES(3,'pending')",'DELETE FROM account_deletion_requests'],
      ["INSERT INTO account_deletion_requests VALUES(3,'purging')",'DELETE FROM account_deletion_requests'],
      ['INSERT INTO account_erasure_ledger VALUES(3)','DELETE FROM account_erasure_ledger'],
      ['INSERT INTO account_restore_restrictions VALUES(3)','DELETE FROM account_restore_restrictions'],
      ['INSERT INTO fixture_bans VALUES(3)','DELETE FROM fixture_bans'],
    ]){await db.query(add);assert.equal((await one()).like_count,'1');assert.equal((await one()).comment_count,'1');await db.query(clear);}
  });
  await check('hidden or pending-review comments excluded, including the author',async()=>{
    for(const [visibility,decision] of [['removed','removed'],['quarantined','pending_review'],['soft_hidden','pending_review'],['visible','pending_review']]) {
      await db.query("INSERT INTO moderation_subject_state VALUES('comment','201',$1,$2)",[visibility,decision]);
      assert.equal((await one()).comment_count,'1');assert.equal((await runtime([101],3))[0].comment_count,'1');
      await db.query("DELETE FROM moderation_subject_state WHERE subject_type='comment'");
    }
    await db.query("INSERT INTO moderation_subject_state VALUES('comment','201','visible','allowed')");assert.equal((await one()).comment_count,'2');await db.query('DELETE FROM moderation_subject_state');
  });
  await check('held or removed parents never return count rows',async()=>{
    for(const [visibility,decision] of [['removed','removed'],['soft_hidden','pending_review'],['visible','pending_review']]){
      await db.query("INSERT INTO moderation_subject_state VALUES('post','101',$1,$2)",[visibility,decision]);assert.deepEqual(await runtime(),[]);await db.query('DELETE FROM moderation_subject_state');
    }
  });
  await check('parent block, lifecycle, Verse retirement and copyright fence each withhold',async()=>{
    for(const [add,clear] of [
      ["INSERT INTO user_blocks VALUES(2,1,'block')",'DELETE FROM user_blocks'],
      ["INSERT INTO account_deletion_requests VALUES(2,'pending')",'DELETE FROM account_deletion_requests'],
      ["INSERT INTO verses VALUES(7,'archived'); UPDATE rora_posts SET verse_id='7' WHERE id=101","UPDATE rora_posts SET verse_id=NULL WHERE id=101; DELETE FROM verses"],
      ["INSERT INTO copyright_use_restrictions VALUES(true,'00000000-0000-0000-0000-000000000000','101','rora_posts')",'DELETE FROM copyright_use_restrictions'],
    ]){await db.query(add);assert.deepEqual(await runtime(),[]);await db.query(clear);assert.equal((await one()).post_id,'101');}
  });
  await check('hidden reader receives no counts',async()=>{await db.query('INSERT INTO fixture_bans VALUES(1)');assert.deepEqual(await runtime(),[]);await db.query('DELETE FROM fixture_bans');});
  await check('nonempty rollback retains all rows/function and closes runtime entry; reapply restores',async()=>{
    const before=await one();await db.query(rollback);await assert.rejects(runtime(),{code:'42501'});
    assert.equal((await db.query('SELECT count(*)::int n FROM rora_comments')).rows[0].n,3);
    assert((await db.query("SELECT to_regprocedure('post_counts_for_reader_v1(bigint,bigint[])') IS NOT NULL present")).rows[0].present);
    await db.query(sql);assert.deepEqual(await one(),before);
  });
  await check('apply and rollback refuse an unexpected existing helper identity',async()=>{
    await db.query("COMMENT ON FUNCTION post_counts_for_reader_v1(bigint,bigint[]) IS 'fixture foreign helper'");
    await assert.rejects(db.query(sql),/unexpected_post_counts_function/);
    await assert.rejects(db.query(rollback),/unexpected_post_counts_function/);
    await db.query("COMMENT ON FUNCTION post_counts_for_reader_v1(bigint,bigint[]) IS 'PLATFORM-SWEEP migration36: API-authorized post count aggregate'");
    assert.equal((await one()).like_count,'2');
  });
  await check('unavailable lifecycle dependency raises rather than returning zero',async()=>{
    await db.query('ALTER TABLE fixture_bans RENAME TO fixture_bans_offline');
    await assert.rejects(runtime(),{code:'42P01'});
    await db.query('ALTER TABLE fixture_bans_offline RENAME TO fixture_bans');
    assert.equal((await one()).comment_count,'2');
  });
  await check('concurrent uncommitted write is absent; next read sees committed change',async()=>{
    const writer=new pg.Client({connectionString:db.connectionString});await writer.connect();
    try {await writer.query('BEGIN');await writer.query('INSERT INTO rora_post_likes VALUES(101,5)');assert.equal((await one()).like_count,'2');await writer.query('COMMIT');assert.equal((await one()).like_count,'3');}
    finally {await writer.end();}
  });
  await check('read-only transaction and runtime identity; read makes no writes',async()=>{
    const r=await db.query('BEGIN TRANSACTION READ ONLY; SET LOCAL ROLE service_role; SELECT current_user,like_count FROM post_counts_for_reader_v1(1,ARRAY[101]::bigint[]); COMMIT');
    assert.equal(r[2].rows[0].current_user,'service_role');assert.equal(r[2].rows[0].like_count,'3');
  });
  process.stdout.write(`${passed}/${passed} disposable PostgreSQL17 checks PASS; six captured dependency definitions; no production writes\n`);
} finally {db.stop();}
