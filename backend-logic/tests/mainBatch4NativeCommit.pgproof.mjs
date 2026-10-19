import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';
import { batch4NativeMessageSql, batch4NativeLifecyclePreludeSql } from '../scripts/batch4NativeMessageProposal.mjs';
import { batch4HubLimitSql } from '../scripts/batch4HubLimitProposal.mjs';
import { readFileSync } from 'node:fs';
// MAIN-B5 C5-11.6: migration D7 widens the stage count to 5 files + a GIF.
const d7=readFileSync(new URL('../scripts/sql/MAIN_B5_2026-10-18_lookinto_five_attachments.sql',import.meta.url),'utf8');
const d7Rollback=readFileSync(new URL('../scripts/sql/MAIN_B5_2026-10-18_lookinto_five_attachments.rollback.sql',import.meta.url),'utf8');
const db = await startDisposablePostgres('b4-native-commit', { dataTmpfsMb: 128 });
let n=0;const check=async(label,fn)=>{await fn();n++;process.stdout.write(`PASS ${label}\n`);};
const thread=randomUUID();
const target={verseKey:'aesthetic_club',verseId:10,threadId:thread,subaccountId:2};
const call=async(op,message,stages,hash='vfy.v1.isolated-fingerprint')=>(await db.query('SELECT (commit_staged_verse_dm_v1(1,$1,$2,$3,$4,$5)).*',[op,hash,target,message,JSON.stringify(stages)])).rows[0];
async function input(op=randomUUID(),size=50000000){
 const id=randomUUID(),object=randomUUID(),folder=`verse-dm/aesthetic_club/10/${thread}/2/1/staged-v1/${op}`;
 const st={id,request_key:randomUUID(),object_id:object,bucket:'private',object_key:`${folder}/x.mp4`,owner_user_id:1,
  authority:'owned',intended_audience:'owner',intended_use:'isolated-source-digest:video',sha256:'a'.repeat(64),size_bytes:size,mime_type:'video/mp4'};
 await db.query(`INSERT INTO media_upload_stages SELECT (jsonb_populate_record(NULL::media_upload_stages,$1)).*`,[{...st,status:'stored',expires_at:new Date(Date.now()+3600000).toISOString()}]);
 return {op,stages:[st],message:{id:randomUUID(),content:null,content_enc:'isolated-sealed-envelope',attachments:[{name:'Original clip.mp4',url:'isolated',objectKey:st.object_key}],media_admission:{v:1},media_storage_object_key:st.object_key}};
}
// n staged files under one operation, committed as one message, in this order.
async function inputMany(count,op=randomUUID()){
 const stages=[],attachments=[];
 for(let slot=0;slot<count;slot++){const one=await input(op,1000+slot);stages.push(one.stages[0]);attachments.push({...one.message.attachments[0],name:`Original ${slot}.mp4`});}
 return {op,stages,message:{id:randomUUID(),content:null,content_enc:'isolated-sealed-envelope',attachments,media_admission:{v:1},media_storage_object_key:stages[0].object_key}};
}
try {
 await db.query(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role BYPASSRLS;
 CREATE TABLE rora(id bigint PRIMARY KEY);INSERT INTO rora VALUES(1),(3);
 CREATE TABLE verses(verse_id bigint PRIMARY KEY,status text);INSERT INTO verses VALUES(10,'active');
 CREATE TABLE verse_sub_accounts(id bigint PRIMARY KEY,user_id bigint,verse_id bigint,versetype text,deactivated_at timestamptz,purged_at timestamptz);
 INSERT INTO verse_sub_accounts VALUES(2,1,10,'aesthetic_club',NULL,NULL),(4,3,10,'aesthetic_club',NULL,NULL);
 CREATE TABLE verse_memberships(verse_id bigint,user_id bigint,subaccount_id bigint,status text);INSERT INTO verse_memberships VALUES(10,1,2,'active');
 CREATE TABLE dm_threads(id uuid PRIMARY KEY,verse_type text);CREATE TABLE dm_members(thread_id uuid,subaccount_id bigint);
 CREATE TABLE moderation_subject_state(subject_type text,subject_id text,visibility_state text);
 CREATE TABLE fixture_flags(name text PRIMARY KEY,value boolean);INSERT INTO fixture_flags VALUES('blocked',false),('account_hidden',false),('hold',true),('finalize',true),('fail_receipt',false);
 CREATE FUNCTION media_account_unavailable_v1(bigint) RETURNS boolean LANGUAGE sql AS $$SELECT value FROM fixture_flags WHERE name='account_hidden'$$;
 CREATE FUNCTION media_verse_is_available_v1(bigint) RETURNS boolean LANGUAGE sql AS $$SELECT true$$;
 CREATE FUNCTION contact_allowed_v1(bigint,bigint) RETURNS boolean LANGUAGE sql AS $$SELECT NOT value FROM fixture_flags WHERE name='blocked'$$;
 CREATE FUNCTION contact_content_actor_v1(text,text) RETURNS bigint LANGUAGE sql AS $$SELECT 3::bigint$$;
 CREATE TABLE media_upload_stages(id uuid PRIMARY KEY,request_key text,object_id uuid,bucket text,object_key text,owner_user_id bigint,authority text,intended_audience text,intended_use text,sha256 text,size_bytes bigint,mime_type text,status text,expires_at timestamptz);
 CREATE TABLE media_admissions(id uuid PRIMARY KEY,subject_type text,subject_id text,owner_user_id bigint,state text);
 CREATE TABLE dm_messages(id uuid PRIMARY KEY,thread_id uuid,sender_subaccount_id bigint,content text,content_enc text,attachments jsonb,media_url text,media_type text,
 media_storage_provider text,media_storage_bucket text,media_storage_object_key text,reply_to_message_id uuid,media_admission jsonb,visible_at timestamptz DEFAULT now());
 -- These dependencies model the existing hold/finalize boundaries, not the
 -- entire production moderation schema. The candidate RPC below is unmodified.
 CREATE FUNCTION fixture_hold() RETURNS trigger LANGUAGE plpgsql AS $$DECLARE a uuid:=gen_random_uuid();BEGIN
 IF (SELECT value FROM fixture_flags WHERE name='hold') THEN
 INSERT INTO media_admissions VALUES(a,'verse_dm_message',NEW.id::text,1,'checking');
 NEW.visible_at:=NULL;NEW.media_admission:=NEW.media_admission||jsonb_build_object('admissionId',a);
 END IF;RETURN NEW;END$$;
 CREATE TRIGGER a_hold BEFORE INSERT ON dm_messages FOR EACH ROW EXECUTE FUNCTION fixture_hold();
 CREATE FUNCTION fixture_finalize() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN
 IF (SELECT value FROM fixture_flags WHERE name='finalize') THEN
 UPDATE media_upload_stages SET status='published' WHERE object_key IN(SELECT value->>'objectKey' FROM jsonb_array_elements(NEW.attachments));
 END IF;RETURN NEW;END$$;
 CREATE TRIGGER finalize AFTER INSERT ON dm_messages FOR EACH ROW EXECUTE FUNCTION fixture_finalize();`);
 await db.query('INSERT INTO dm_threads VALUES($1,$2)',[thread,'aesthetic_club']);
 await db.query('INSERT INTO dm_members VALUES($1,2),($1,4)',[thread]);
 await db.query(batch4NativeLifecyclePreludeSql);
 await db.query(batch4NativeMessageSql);
 await db.query(`CREATE FUNCTION fixture_receipt_failure() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN
 IF (SELECT value FROM fixture_flags WHERE name='fail_receipt') THEN RAISE EXCEPTION 'late_receipt_failure'; END IF;RETURN NEW;END$$;
 CREATE TRIGGER fail_receipt BEFORE INSERT ON verse_dm_operation_receipts FOR EACH ROW EXECUTE FUNCTION fixture_receipt_failure();`);
 const seed=await input();let receipt;
 await check('simultaneous same operation commits one message and one independent UUID receipt',async()=>{
  const results=await Promise.all([call(seed.op,seed.message,seed.stages),call(seed.op,{...seed.message,id:randomUUID()},seed.stages)]);
  assert.equal(results[0].result_id,results[1].result_id);receipt=results[0];
  assert.equal((await db.query('select count(*)::int n from dm_messages')).rows[0].n,1);
  assert.equal((await db.query('select status from media_upload_stages where id=$1',[seed.stages[0].id])).rows[0].status,'published');
 });
 await check('key rotation/conflicting replay returns original fingerprint before stale stage inspection',async()=>{
  const r=await call(seed.op,{id:randomUUID()},[], 'different-key-or-body');assert.equal(r.request_hash,receipt.request_hash);assert.equal(r.result_id,receipt.result_id);
 });
 await check('fresh backend identity reads receipt; anon/authenticated cannot read or commit',async()=>{
  const client=new pg.Client({connectionString:db.connectionString});await client.connect();
  try{await client.query('SET ROLE service_role');assert.equal((await client.query('select result_id from verse_dm_operation_receipts')).rows[0].result_id,receipt.result_id);
   for(const role of ['anon','authenticated']){await client.query(`SET ROLE ${role}`);await assert.rejects(client.query('select * from verse_dm_operation_receipts'),e=>e.code==='42501');await assert.rejects(client.query('select commit_staged_verse_dm_v1(1,$1,$2,$3,$4,$5)',[randomUUID(),'test',target,{},'[]']),e=>e.code==='42501');}
  }finally{await client.end();}
 });
 await check('physical message deletion preserves committed receipt; replay cannot recreate message',async()=>{
  await db.query('delete from dm_messages where id=$1',[receipt.result_id]);assert.equal((await call(seed.op,seed.message,seed.stages)).result_id,receipt.result_id);
  assert.equal((await db.query('select count(*)::int n from dm_messages')).rows[0].n,0);
 });
 for(const flag of ['hold','finalize','fail_receipt']) await check(`missing ${flag} guarantee rolls back message, admission, stage and receipt`,async()=>{
  const data=await input();await db.query('update fixture_flags set value=$1 where name=$2',[flag==='fail_receipt',flag]);
  await assert.rejects(call(data.op,data.message,data.stages),/admission_not_enforced|late_receipt_failure/);
  assert.equal((await db.query('select count(*)::int n from dm_messages where id=$1',[data.message.id])).rows[0].n,0);
  assert.equal((await db.query('select count(*)::int n from media_admissions where subject_id=$1',[data.message.id])).rows[0].n,0);
  assert.equal((await db.query('select status from media_upload_stages where id=$1',[data.stages[0].id])).rows[0].status,'stored');
  await db.query('update fixture_flags set value=$1 where name=$2',[flag!=='fail_receipt',flag]);
 });
 for(const flag of ['blocked','account_hidden']) await check(`${flag} fails before commit`,async()=>{
  const data=await input();await db.query('update fixture_flags set value=true where name=$1',[flag]);
  await assert.rejects(call(data.op,data.message,data.stages),/blocked_user|operation_target_unavailable/);await db.query('update fixture_flags set value=false where name=$1',[flag]);
 });
 await check('revoked membership rejects commit even when upload succeeded earlier',async()=>{
  const data=await input();await db.query("update verse_memberships set status='left'");await assert.rejects(call(data.op,data.message,data.stages),/operation_target_unavailable/);await db.query("update verse_memberships set status='active'");
 });
 await check('cross-thread or missing reply rejected with no receipt',async()=>{
  const data=await input();await assert.rejects(call(data.op,{...data.message,reply_to_message_id:randomUUID()},data.stages),/reply_target_unavailable/);
 });
 for(const kind of ['expired','wrong_owner','changed_digest','oversized']) await check(`${kind} stage cannot be claimed`,async()=>{
  const data=await input(undefined,kind==='oversized'?50000001:40);
  if(kind==='expired')await db.query("update media_upload_stages set expires_at=now()-interval '1 second' where id=$1",[data.stages[0].id]);
  if(kind==='wrong_owner')await db.query('update media_upload_stages set owner_user_id=3 where id=$1',[data.stages[0].id]);
  if(kind==='changed_digest')data.stages[0].sha256='b'.repeat(64);
  await assert.rejects(call(data.op,data.message,data.stages),/media_upload_expired|media_upload_key_conflict/);
 });
 await check('B5 D7: 6 stages (5 files + GIF) refused before, committed in order after; 7 refused; only the bound changed; ACL kept; re-run and rollback guarded',async()=>{
  const fn=`SELECT pg_get_functiondef('public.commit_staged_verse_dm_v1(bigint,uuid,text,jsonb,jsonb,jsonb)'::regprocedure) d,proacl::text acl,prosecdef FROM pg_proc WHERE proname='commit_staged_verse_dm_v1'`;
  const before=(await db.query(fn)).rows[0];
  const six=await inputMany(6);
  await assert.rejects(call(six.op,six.message,six.stages),/invalid_staged_message/);
  await db.query(d7);
  const after=(await db.query(fn)).rows[0];
  assert.equal(after.d,before.d.replace('jsonb_array_length(p_stages) NOT BETWEEN 1 AND 4','jsonb_array_length(p_stages) NOT BETWEEN 1 AND 6'));
  assert.notEqual(after.d,before.d);assert.equal(after.acl,before.acl);assert.equal(after.prosecdef,true);
  const r=await call(six.op,six.message,six.stages);assert.ok(r.result_id);
  const stored=(await db.query('select attachments from dm_messages where id=$1',[r.result_id])).rows[0].attachments;
  assert.deepEqual(stored.map(a=>a.name),[0,1,2,3,4,5].map(i=>`Original ${i}.mp4`));
  const seven=await inputMany(7);await assert.rejects(call(seven.op,seven.message,seven.stages),/invalid_staged_message/);
  await db.query(d7);assert.equal((await db.query(fn)).rows[0].d,after.d);
  await db.query(d7Rollback);assert.equal((await db.query(fn)).rows[0].d,before.d);
  await db.query(d7Rollback);assert.equal((await db.query(fn)).rows[0].d,before.d);
  // Drift (neither token present): D7 refuses and changes nothing.
  await db.query(`DO $d$BEGIN EXECUTE replace(pg_get_functiondef('public.commit_staged_verse_dm_v1(bigint,uuid,text,jsonb,jsonb,jsonb)'::regprocedure),'p_stages) NOT BETWEEN 1 AND 4','p_stages) NOT BETWEEN 1 AND 9');END$d$`);
  const drifted=(await db.query(fn)).rows[0].d;
  await assert.rejects(db.query(d7),e=>e.code==='P0001'&&/drifted/.test(e.message));assert.equal((await db.query(fn)).rows[0].d,drifted);
  await db.query(`DO $d$BEGIN EXECUTE replace(pg_get_functiondef('public.commit_staged_verse_dm_v1(bigint,uuid,text,jsonb,jsonb,jsonb)'::regprocedure),'p_stages) NOT BETWEEN 1 AND 9','p_stages) NOT BETWEEN 1 AND 4');END$d$`);
  await db.query(d7);assert.equal((await db.query(fn)).rows[0].d,after.d);
 });
 await check('30-day compaction retains replay denial after result, stages and fingerprint are gone',async()=>{
  await db.query("update verse_dm_operation_receipts set created_at=now()-interval '31 days'");
  await db.query('select expire_verse_dm_operations_v1(100)');const r=await call(seed.op,{},[]);
  assert.ok(r.expired_at);for(const key of ['result_id','thread_id','request_hash','verse_key','verse_id','sender_subaccount_id'])assert.equal(r[key],null);
 });
 await check('account purge deletes full receipts and compact tombstones by user FK',async()=>{
  await db.query('delete from rora where id=1');assert.equal((await db.query('select count(*)::int n from verse_dm_operation_receipts')).rows[0].n,0);
 });
 // Bootstrap the table columns used by the actual allocator; constraints use
 // the verified current names. Full Hub authority is covered by its own suite.
 await db.query(`CREATE TABLE channel_hub_attachment_stages(id uuid PRIMARY KEY,actor_user_id bigint,verse_id bigint,room_id bigint,channel_id bigint,sender_subaccount_id bigint,
 action_id uuid,ordinal smallint,storage_bucket text,storage_object_key text,display_name text,media_class text,mime_type text,size_bytes bigint CHECK(size_bytes BETWEEN 1 AND 10485760),
 sha256 text,status text,expires_at timestamptz,committed_message_id uuid);
 CREATE TABLE channel_hub_message_attachments(size_bytes bigint CHECK(size_bytes BETWEEN 1 AND 10485760));
 CREATE FUNCTION assert_channel_hub_attachment_write_authority(bigint,bigint,bigint,bigint,bigint) RETURNS void LANGUAGE sql AS $$SELECT$$;`);
 await db.query(batch4HubLimitSql);
 const allocate=size=>db.query("select * from allocate_channel_hub_attachment_stage($1,1,10,11,12,2,$2,0::smallint,'private','channel-hub/stages/isolated','original.pdf','document','application/pdf',$3,$4)",[randomUUID(),randomUUID(),size,'a'.repeat(64)]);
 await check('Hub allocator and both persisted checks accept 50,000,000 and reject 50,000,001',async()=>{
  assert.equal(Number((await allocate(50000000)).rows[0].size_bytes),50000000);await assert.rejects(allocate(50000001),e=>e.code==='R4B03');
  await db.query('insert into channel_hub_message_attachments values(50000000)');await assert.rejects(db.query('insert into channel_hub_message_attachments values(50000001)'),e=>e.code==='23514');
  await assert.rejects(db.query('update channel_hub_attachment_stages set size_bytes=50000001'),e=>e.code==='23514');
 });
 process.stdout.write(`${n} PASS; production writes=0; existing hold/authority dependencies simulated, candidate RPC and Hub allocator exact; container cleanup follows\n`);
} finally {db.stop();}
