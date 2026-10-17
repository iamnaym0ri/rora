import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';
import { batch4FirstGenerationDataSql as batch4FirstGenerationSql, buildBatch4FirstGenerationSql, firstGenerationBefore } from '../scripts/batch4FirstGenerationProposal.mjs';
const db=await startDisposablePostgres('b4-first-generation',{dataTmpfsMb:128});
let checks=0;
const check=async(label,run)=>{await run();checks++;process.stdout.write(`PASS ${label}\n`);};
const snapshot=async()=>JSON.stringify((await db.query('select * from verses order by verse_id')).rows);
async function reset(){
 await db.query('TRUNCATE verses,verse_recipe_instances');
 for(const row of firstGenerationBefore){
  await db.query('INSERT INTO verses VALUES($1,$2,$3,$4,$5,$6,$7)',[row.verseId,row.slug,'active',row.visibility,row.verseId<=4,
   {untouched:'preserve',...(row.builderPrivacy?{privacy:row.builderPrivacy}:{})},{name:row.slug,manifest:{}}]);
 }
 await db.query("INSERT INTO verses VALUES(999,'unrelated','active','public',false,'{\"privacy\":\"public\"}','{}')");
}
try{
 await db.query(`CREATE TABLE verses(verse_id bigint PRIMARY KEY,slug text,status text,visibility text,is_predefined boolean,builder_config jsonb,compiled_payload jsonb);
 CREATE TABLE verse_recipe_instances(verse_id bigint,recipe_key text,status text);
 CREATE TABLE verse_memberships(verse_id bigint,user_id bigint,status text);
 CREATE TABLE verse_sub_accounts(id bigint,verse_id bigint,user_id bigint,deactivated_at timestamptz);
 INSERT INTO verse_memberships VALUES(1,28,'active'),(139,30,'active');
 INSERT INTO verse_sub_accounts VALUES(1,1,28,NULL),(2,1,30,NULL),(3,139,30,NULL);`);
 await reset();
 await check('exact six updates; all thirteen mapped rows invite-only, unrelated row intact',async()=>{
  const before=(await db.query('select * from verses order by verse_id')).rows;
  await db.query(batch4FirstGenerationSql);
  const after=(await db.query('select * from verses order by verse_id')).rows;
  assert.deepEqual(after.filter((r,i)=>JSON.stringify(r)!==JSON.stringify(before[i])).map(r=>Number(r.verse_id)),[1,2,3,4,13,139]);
  assert.ok(after.filter(r=>r.verse_id!=='999').every(r=>r.visibility==='invite_only'));
  assert.equal(after.find(r=>r.verse_id==='999').visibility,'public');
  assert.ok(after.filter(r=>r.verse_id!=='999').every(r=>r.builder_config.untouched==='preserve'));
  assert.equal(after.find(r=>r.verse_id==='1').builder_config.privacy,undefined);
 });
 await check('memberships and active legacy personas unchanged',async()=>{
  assert.equal((await db.query('select count(*)::int n from verse_memberships')).rows[0].n,2);
  assert.equal((await db.query('select count(*)::int n from verse_sub_accounts where deactivated_at is null')).rows[0].n,3);
 });
 await check('repeat and concurrent proposals are idempotent',async()=>{
  const before=await snapshot();await Promise.all([db.query(batch4FirstGenerationSql),db.query(batch4FirstGenerationSql)]);assert.equal(await snapshot(),before);
 });
 await check('late slug drift rolls back earlier candidate updates',async()=>{
  await reset();await db.query("update verses set slug='replacement' where verse_id=145");const before=await snapshot();
  await assert.rejects(db.query(batch4FirstGenerationSql),/identity drift/);assert.equal(await snapshot(),before);
 });
 await check('any recipe registry row or canonical authority blocks a stale data proposal',async()=>{
  for(const status of ['active','retired']){
   await reset();await db.query("insert into verse_recipe_instances values(145,'reader',$1)",[status]);const before=await snapshot();
   await assert.rejects(db.query(batch4FirstGenerationSql),/identity drift/);assert.equal(await snapshot(),before);
  }
  await reset();await db.query(`update verses set compiled_payload='{"manifest":{"configAuthority":"canonical"}}' where verse_id=145`);
  const before=await snapshot();await assert.rejects(db.query(batch4FirstGenerationSql),/identity drift/);assert.equal(await snapshot(),before);
 });
 await check('changed visibility/config fails without overwriting operator edits',async()=>{
  await reset();await db.query("update verses set builder_config=jsonb_set(builder_config,'{privacy}','\"public\"') where verse_id=145");const before=await snapshot();
  await assert.rejects(db.query(batch4FirstGenerationSql),/visibility drift/);assert.equal(await snapshot(),before);
 });
 await check('missing or inactive exact identity prevents partial migration',async()=>{
  for(const sql of ["delete from verses where verse_id=145","update verses set status='archived' where verse_id=145"]){
   await reset();await db.query(sql);const before=await snapshot();await assert.rejects(db.query(batch4FirstGenerationSql),/identity drift/);assert.equal(await snapshot(),before);
  }
 });

 // Execute the exact current media function plus the four proposed audience
 // additions. Dependencies below are explicit isolated fixtures, not live DDL.
 await reset();
 await db.query(`ALTER TABLE verses ADD COLUMN template_key text DEFAULT 'aesthetics', ADD COLUMN owner_user_id bigint;
 ALTER TABLE verse_sub_accounts ADD COLUMN versetype text, ADD COLUMN purged_at timestamptz, ADD COLUMN acc_settings jsonb, ADD COLUMN profiledata jsonb;
 ALTER TABLE verse_memberships ADD COLUMN subaccount_id bigint, ADD COLUMN role text;
 TRUNCATE verse_sub_accounts,verse_memberships;
 CREATE TABLE owned_media_objects(id uuid,bucket text,object_key text,owner_user_id bigint,deleted_at timestamptz,audience text,provenance text,created_at timestamptz DEFAULT now());
 CREATE TABLE rora(id bigint); INSERT INTO rora VALUES(28),(29),(30),(777);
 CREATE TABLE media_erasure_ledger(bucket text,object_key text);
 CREATE TABLE media_storage_fences(bucket text,object_key text,state text);
 CREATE TABLE media_delivery_reviews(object_id uuid,public_delivery boolean,review_until timestamptz);
 CREATE TABLE user_blocks(user_id bigint,blocked_user_id bigint,kind text);
 CREATE TABLE friends(user_id bigint,friend_id bigint);
 CREATE TABLE rora_main_settings(user_id bigint,settings jsonb);
 CREATE TABLE user_profiles(user_id bigint,privacy_settings jsonb,profile_picture text,banner_picture text,background_image text);
 CREATE TABLE rora_posts(id bigint,user_id bigint,verse_subaccount_id bigint,verse_id text,verse_type text,visibility text,media jsonb,metadata jsonb);
 CREATE TABLE moderation_subject_state(subject_type text,subject_id text,visibility_state text,decision_state text);
 CREATE TABLE verse_user_settings(user_id bigint,verse_type text,settings jsonb);
 CREATE TABLE main_messages(id bigint,sender_id bigint,thread_id bigint,attachments jsonb,meta jsonb);
 CREATE TABLE main_message_participants(thread_id bigint,user_id bigint,closed_at timestamptz);
 CREATE TABLE dm_messages(id bigint,sender_subaccount_id bigint,thread_id bigint,attachments jsonb,media_url text,media_storage_bucket text,media_storage_object_key text);
 CREATE TABLE dm_members(thread_id bigint,subaccount_id bigint);
 CREATE TABLE verse_chat_messages(id bigint,sender_subaccount_id bigint,channel_id bigint,room_id bigint,verse_type text,channel_key text,media_url text,media_storage_bucket text,media_storage_object_key text);
 CREATE TABLE verse_chat_memberships(subaccount_id bigint,verse_type text,channel_key text);
 CREATE TABLE verse_chat_channels(id bigint,room_id bigint,verse_id bigint,read_policy text,status text);
 CREATE TABLE verse_chat_rooms(id bigint,verse_id bigint,status text,is_private boolean);
 CREATE TABLE verse_chat_room_members(room_id bigint,user_id bigint,status text);
 CREATE TABLE verse_boards(id bigint,subaccount_id bigint,cover_image_url text,cover_media_url text,cover_image_object_key text,is_private boolean);
 CREATE FUNCTION media_account_unavailable_v1(bigint) RETURNS boolean LANGUAGE sql AS 'SELECT coalesce($1=777,false)';
 CREATE FUNCTION copyright_use_restricted_v1(text,text,uuid) RETURNS boolean LANGUAGE sql AS 'SELECT false';
 CREATE FUNCTION media_value_references_v1(jsonb,owned_media_objects) RETURNS boolean LANGUAGE sql AS 'SELECT coalesce(strpos($1::text,($2).id::text)>0,false)';
 CREATE FUNCTION media_resolve_verse_v1(text,bigint,bigint) RETURNS bigint LANGUAGE sql AS 'SELECT CASE WHEN $1 ~ ''^[0-9]+$'' THEN $1::bigint ELSE 1 END';
 CREATE FUNCTION media_verse_is_available_v1(bigint) RETURNS boolean LANGUAGE sql AS 'SELECT EXISTS(SELECT 1 FROM verses WHERE verse_id=$1 AND status=''active'')';
 CREATE FUNCTION media_canonical_verse_type_v1(text) RETURNS text LANGUAGE sql AS 'SELECT CASE WHEN lower(trim($1))=''aesthetic'' THEN ''aesthetics'' ELSE lower(trim($1)) END';
 CREATE FUNCTION media_jsonb_truthy_v1(jsonb) RETURNS boolean LANGUAGE sql AS 'SELECT coalesce($1 NOT IN (''null''::jsonb,''false''::jsonb),false)';
 INSERT INTO verse_sub_accounts(id,verse_id,user_id,versetype,acc_settings,profiledata) VALUES(28,NULL,28,'aesthetic','{}','{}'),(30,1,30,'aesthetics','{}','{}');
 INSERT INTO owned_media_objects(id,bucket,object_key,owner_user_id,provenance,created_at) SELECT ('00000000-0000-0000-0000-00000000000'||n)::uuid,'rora-media','fixture-'||n,30,'fixture',now()-interval '1 day' FROM generate_series(1,4) n;
 INSERT INTO rora_posts VALUES(30,30,30,'1','aesthetics','public','["00000000-0000-0000-0000-000000000001"]','{}');
 INSERT INTO verse_boards VALUES(1,30,'00000000-0000-0000-0000-000000000002',NULL,NULL,false);
 UPDATE verse_sub_accounts SET profiledata='{"pfp":"00000000-0000-0000-0000-000000000003"}' WHERE id=30;
 UPDATE verses SET owner_user_id=30,builder_config=builder_config||'{"hero":"00000000-0000-0000-0000-000000000004"}' WHERE verse_id=1;
 CREATE ROLE service_role; CREATE ROLE anon;
 `);
 const definition=JSON.parse(fs.readFileSync(new URL('../../docs/reports/main-batch4/server/evidence/catalog-owner-policy-media-before.json',import.meta.url))).v4.definition;
 const allow=async(n,viewer)=>(await db.query('select * from authorize_owned_media_v4($1,$2)',[`00000000-0000-0000-0000-00000000000${n}`,viewer])).rowCount;
 await db.query(definition);
 await db.query('REVOKE ALL ON FUNCTION authorize_owned_media_v4(uuid,bigint) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION authorize_owned_media_v4(uuid,bigint) TO service_role');
 await check('reproduces visibility-only regression for active legacy persona across four media parents',async()=>{
  for(let n=1;n<=4;n++)assert.equal(await allow(n,28),1);
  await db.query(batch4FirstGenerationSql);
  for(let n=1;n<=4;n++)assert.equal(await allow(n,28),0);
 });
 await check('combined preservation/data proposal retains legacy media access without new membership rows',async()=>{
  await db.query(buildBatch4FirstGenerationSql(definition));
  for(let n=1;n<=4;n++)assert.equal(await allow(n,28),1);
  assert.equal((await db.query('select count(*)::int n from verse_memberships')).rows[0].n,0);
  assert.equal((await db.query("select count(*)::int n from verses where verse_id<>999 and visibility='invite_only'")).rows[0].n,13);
 });
 await check('anonymous, outsider, inactive, purged, wrong-scope personas remain denied',async()=>{
  for(const viewer of [null,29,777])for(let n=1;n<=4;n++)assert.equal(await allow(n,viewer),0);
  for(const change of ["deactivated_at=now()","purged_at=now()","verse_id=2","versetype='tech'"]){
   await db.query(`update verse_sub_accounts set ${change} where id=28`);
   for(let n=1;n<=4;n++)assert.equal(await allow(n,28),0);
   await db.query("update verse_sub_accounts set deactivated_at=null,purged_at=null,verse_id=null,versetype='aesthetic' where id=28");
  }
 });
 await check('private/followers post tier and private board still refuse a different active persona',async()=>{
  for(const tier of ['private','followers']){await db.query('update rora_posts set visibility=$1',[tier]);assert.equal(await allow(1,28),0);}
  await db.query("update rora_posts set visibility='public';update verse_boards set is_private=true");assert.equal(await allow(2,28),0);
  await db.query('update verse_boards set is_private=false');
 });
 await check('author privacy, contact block and unavailable Verse still deny',async()=>{
  await db.query(`insert into verse_user_settings values(30,'aesthetics','{"privacy":{"accountPrivate":true}}')`);assert.equal(await allow(1,28),0);
  await db.query("truncate verse_user_settings;insert into user_blocks values(28,30,'block')");for(let n=1;n<=4;n++)assert.equal(await allow(n,28),0);
  await db.query("truncate user_blocks;update verses set status='archived' where verse_id=1");for(let n=1;n<=4;n++)assert.equal(await allow(n,28),0);
  await db.query("update verses set status='active' where verse_id=1");
 });
 await check('replacement preserves service-role execution and denies anon, and source drift blocks preparation',async()=>{
  assert.equal((await db.query("select has_function_privilege('service_role','authorize_owned_media_v4(uuid,bigint)','execute') allowed")).rows[0].allowed,true);
  assert.equal((await db.query("select has_function_privilege('anon','authorize_owned_media_v4(uuid,bigint)','execute') allowed")).rows[0].allowed,false);
  const runtime=await db.query("SET ROLE service_role; SELECT count(*)::int n FROM authorize_owned_media_v4('00000000-0000-0000-0000-000000000001',28)");
  assert.equal(runtime[1].rows[0].n,1);
  assert.throws(()=>buildBatch4FirstGenerationSql(definition+' '),/drift/);
  await assert.rejects(db.query(buildBatch4FirstGenerationSql(definition)),/media authority drift/);
 });

 process.stdout.write(`${checks} disposable PostgreSQL checks passed; production unchanged\n`);
}finally{db.stop();}
