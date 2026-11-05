import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {randomUUID} from 'node:crypto';import pg from 'pg';
import {startDisposablePostgres} from './helpers/disposablePostgres.mjs';
const read=f=>readFileSync(new URL('../scripts/sql/'+f,import.meta.url),'utf8');
const migration=read('PLATFORM_SWEEP_2026-11-05_40_text_post_receipt.sql');
const rollback=read('PLATFORM_SWEEP_2026-11-05_40_text_post_receipt.rollback.sql');
test('722 atomic text receipt on disposable PostgreSQL17, runtime identity',async t=>{
 const db=await startDisposablePostgres('text-post-receipt',{image:'postgres:17',dataTmpfsMb:64});
 const clients=[];const connect=async()=>{const c=new pg.Client({connectionString:db.connectionString});await c.connect();clients.push(c);return c;};
 const c=await connect();const one=async(sql,args=[])=>(await c.query(sql,args)).rows[0];
 const payload={user_id:7,verse_subaccount_id:10,scope:'verse',verse_type:'aesthetics',verse_id:'1',post_type:'post',text_content:'[sweep-test] benign',media:[],hashtags:[],visibility:'private',metadata:{moderationGate:{hold:true}},content_family:'text_image',layout_family:'masonry',focus_mode:'gallery',composition_mode:null,video_duration_class:null};
 const args=(key,hash='fixture-hash',row=payload)=>[7,key,10,'aesthetics','1',hash,row];
 const commit=async(a,client=c)=>(await client.query('SELECT commit_verse_text_post_v1($1,$2,$3,$4,$5,$6,$7) r',a)).rows[0].r;
 try{
 await c.query(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role BYPASSRLS;
 CREATE TABLE rora(id integer PRIMARY KEY);INSERT INTO rora VALUES(7),(8);
 CREATE TABLE rora_posts(id bigserial PRIMARY KEY,user_id integer NOT NULL,verse_subaccount_id integer,scope text NOT NULL DEFAULT 'shell',verse_type text,verse_id text,post_type text NOT NULL,text_content text,media jsonb,hashtags text[],visibility text NOT NULL DEFAULT 'public',metadata jsonb,content_family text NOT NULL,layout_family text NOT NULL,focus_mode text NOT NULL,composition_mode text,video_duration_class text,created_at timestamp DEFAULT now());
 CREATE TABLE fixture_publication_holds(post_id bigint PRIMARY KEY REFERENCES rora_posts(id),held boolean);
 CREATE FUNCTION fixture_gate() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NEW.text_content='fixture-db-failure' THEN RAISE EXCEPTION 'fixture insert failed';END IF;
 INSERT INTO fixture_publication_holds VALUES(NEW.id,coalesce((NEW.metadata->'moderationGate'->>'hold')::boolean,false));RETURN NEW;END $$;
 CREATE TRIGGER fixture_gate AFTER INSERT ON rora_posts FOR EACH ROW EXECUTE FUNCTION fixture_gate();`);
 await c.query(migration);await c.query(migration);
 await t.test('D-066 runtime SELECT and execute; no anon/authenticated reads or execute',async()=>{
  await c.query('SET ROLE service_role');assert.equal((await one('SELECT count(*) n FROM verse_text_post_operations')).n,'0');
  assert.equal((await commit(args(randomUUID()))).state,'committed');await c.query('RESET ROLE');
  for(const role of ['anon','authenticated']){await c.query('SET ROLE '+role);await assert.rejects(c.query('SELECT * FROM verse_text_post_operations'),/permission denied/);await assert.rejects(commit(args(randomUUID())),/permission denied/);await c.query('RESET ROLE');}
  assert.equal((await one("SELECT relrowsecurity r FROM pg_class WHERE oid='verse_text_post_operations'::regclass")).r,true);
 });
 await t.test('post + receipt + existing publication trigger atomic; lost response reconnects to same ID',async()=>{
  const key=randomUUID(),r=await commit(args(key));const restarted=await connect();const again=await commit(args(key),restarted);assert.equal(again.post.id,r.post.id);assert.equal(again.replayed,true);
  assert.equal((await one('SELECT held FROM fixture_publication_holds WHERE post_id=$1',[r.post.id])).held,true);
  assert.equal((await one('SELECT count(*) n FROM verse_text_post_operations WHERE operation_id=$1',[key])).n,'1');
 });
 await t.test('both concurrent lock orderings yield one post even when late first arrives last',async()=>{
  for(const reverse of [false,true]){const a=await connect(),b=await connect(),key=randomUUID();const first=reverse?b:a,second=reverse?a:b;
   await first.query('BEGIN');const r=await commit(args(key),first);const pending=commit(args(key),second);await first.query('COMMIT');const s=await pending;
   assert.equal(s.post.id,r.post.id);assert.equal(s.replayed,true);assert.equal((await one('SELECT count(*) n FROM verse_text_post_operations WHERE operation_id=$1',[key])).n,'1');}
 });
 await t.test('different payload/target/persona conflicts before any second insert',async()=>{
  const key=randomUUID();await commit(args(key));const before=(await one('SELECT count(*) n FROM rora_posts')).n;
  const variants=[args(key,'different'),[7,key,11,'aesthetics','1','fixture-hash',payload],[7,key,10,'aesthetics','2','fixture-hash',payload]];
  for(const a of variants)await assert.rejects(commit(a),/text_post_operation_conflict/);assert.equal((await one('SELECT count(*) n FROM rora_posts')).n,before);
 });
 await t.test('refusal fences late allowed result; committed fences later refusal',async()=>{
  let key=randomUUID();assert.equal((await commit(args(key,'fixture-hash',null))).state,'refused');assert.equal((await commit(args(key))).post,null);
  key=randomUUID();const r=await commit(args(key));assert.equal((await commit(args(key,'fixture-hash',null))).post.id,r.post.id);
 });
 await t.test('transaction rollback and trigger failure leave neither receipt nor post; restart can finish same key',async()=>{
  const key=randomUUID();await c.query('BEGIN');const r=await commit(args(key));await c.query('ROLLBACK');assert.equal((await one('SELECT count(*) n FROM rora_posts WHERE id=$1',[r.post.id])).n,'0');assert.equal((await one('SELECT count(*) n FROM verse_text_post_operations WHERE operation_id=$1',[key])).n,'0');
  await assert.rejects(commit(args(key,'fixture-hash',{...payload,text_content:'fixture-db-failure'})),/fixture insert failed/);
  assert.equal((await one('SELECT count(*) n FROM verse_text_post_operations WHERE operation_id=$1',[key])).n,'0');assert.equal((await commit(args(key))).state,'committed');
 });
 await t.test('receipt insert failure rolls back post too (negative control of atomic boundary)',async()=>{
  const key=randomUUID(),before=(await one('SELECT count(*) n FROM rora_posts')).n;
  await c.query("ALTER TABLE verse_text_post_operations ADD CONSTRAINT fixture_receipt_failure CHECK(request_hash<>'fail-receipt') NOT VALID");
  await assert.rejects(commit(args(key,'fail-receipt')),/fixture_receipt_failure/);assert.equal((await one('SELECT count(*) n FROM rora_posts')).n,before);
  await c.query('ALTER TABLE verse_text_post_operations DROP CONSTRAINT fixture_receipt_failure');
 });
 await t.test('post deletion/30-day expiry never reopen identity',async()=>{
  const key=randomUUID(),r=await commit(args(key));await c.query('DELETE FROM fixture_publication_holds WHERE post_id=$1',[r.post.id]);await c.query('DELETE FROM rora_posts WHERE id=$1',[r.post.id]);
  assert.equal((await commit(args(key))).post,null);assert.equal((await one('SELECT count(*) n FROM verse_text_post_operations WHERE operation_id=$1',[key])).n,'1');
  await c.query("UPDATE verse_text_post_operations SET created_at=now()-interval '31 days' WHERE operation_id=$1",[key]);assert.equal((await commit(args(key))).state,'expired');
 });
 await t.test('SQL refuses media and forged owner/target coordinates',async()=>{
  for(const row of [{...payload,media:[{url:'fixture'}]},{...payload,user_id:8},{...payload,verse_subaccount_id:11},{...payload,verse_id:'2'},{...payload,scope:'shell'}])await assert.rejects(commit(args(randomUUID(),'fixture-hash',row)),/invalid_text_post_payload/);
 });
 await t.test('negative control: remove identity by using fresh keys gives two posts',async()=>{
  const a=await commit(args(randomUUID())),b=await commit(args(randomUUID()));assert.notEqual(a.post.id,b.post.id);
 });
 await t.test('account erasure purges fences and a late write cannot recreate an orphan receipt',async()=>{
  const a=[8,randomUUID(),10,'aesthetics','1','fixture-hash',{...payload,user_id:8}];await commit(a);
  await c.query('DELETE FROM rora WHERE id=8');assert.equal((await one('SELECT count(*) n FROM verse_text_post_operations WHERE user_id=8')).n,'0');
  const before=(await one('SELECT count(*) n FROM rora_posts')).n;await assert.rejects(commit([8,randomUUID(),...a.slice(2)]),/foreign key/);assert.equal((await one('SELECT count(*) n FROM rora_posts')).n,before);
 });
 await t.test('data-preserving rollback retains rows/read access, disables only new commit RPC',async()=>{
  const n=(await one('SELECT count(*) n FROM verse_text_post_operations')).n;await c.query(rollback);await c.query('SET ROLE service_role');assert.equal((await one('SELECT count(*) n FROM verse_text_post_operations')).n,n);await assert.rejects(commit(args(randomUUID())),/permission denied/);await c.query('RESET ROLE');
 });
 }finally{for(const x of clients)await x.end().catch(()=>{});await db.stop();}
});
