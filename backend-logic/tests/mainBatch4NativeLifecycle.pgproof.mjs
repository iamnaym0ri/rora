import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import pg from 'pg';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';
import { batch4NativeMessageSql, batch4NativeLifecyclePreludeSql } from '../scripts/batch4NativeMessageProposal.mjs';
import { prepareLifecycleCompatibility, lifecycleCompatibilityBase as base, lifecycleCompatibilityPins as pins } from '../scripts/batch4LifecycleCompatibility.mjs';
import { flattenManifest } from '../roraArch/contracts/accountDeletion.js';

const oldFiles=Object.fromEntries(Object.keys(pins).map(p=>[p,execFileSync('git',['show',`${base}:${p}`],{encoding:'utf8'})]));
const bridgeFiles=prepareLifecycleCompatibility(oldFiles);
const moduleFrom=source=>import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const manifestPath=Object.keys(pins)[0], retentionPath=Object.keys(pins)[1];
const manifests={old:(await moduleFrom(oldFiles[manifestPath])).flattenManifest(),bridge:(await moduleFrom(bridgeFiles[manifestPath])).flattenManifest(),candidate:flattenManifest()};
// Only module dependencies are substituted. The complete old/bridge/candidate
// services, including their existing worker lease/error control flow, execute.
const loadRetention=source=>moduleFrom(source
 .replace("import { supabase } from '../../shared/db.js';",'const supabase=null;')
 .replace("import { OPERATION_RETENTION_MS } from '../reliability/operationIdentity.js';",'const OPERATION_RETENTION_MS=30*86400000;')
 .replace("import { logger } from '../../shared/logger.js';",'const logger={info(){}};'));
const workers={old:await loadRetention(oldFiles[retentionPath]),bridge:await loadRetention(bridgeFiles[retentionPath]),candidate:await loadRetention(readFileSync(new URL('../roraArch/services/mobileRetentionService.js',import.meta.url),'utf8'))};
const captured=JSON.parse(readFileSync(new URL('../../docs/reports/main-batch4/server/evidence/native-lifecycle-schema-before.json',import.meta.url),'utf8')).functions[0];
assert.equal(createHash('sha256').update(captured.definition).digest('hex'),'a309961a64a99f5a3d8183584f120bc6d16b43c85addaca30692ded245e6be87');
const db=await startDisposablePostgres('b4-native-lifecycle',{dataTmpfsMb:128});
const checks=[];const check=async(name,fn)=>{await fn();checks.push(name);process.stdout.write(`PASS ${name}\n`);};
const token=randomUUID();let role;
const count=async(sql,params=[])=>(await db.query(sql,params)).rows[0].n;
const receiptInsert=`INSERT INTO verse_dm_operation_receipts(user_id,operation_id,created_at,expired_at,request_hash,verse_key,thread_id,sender_subaccount_id,result_id)
 VALUES($1,$2,now()-$3::interval,CASE WHEN $4 THEN now() ELSE NULL END,CASE WHEN $4 THEN NULL ELSE 'isolated-original-verifier' END,CASE WHEN $4 THEN NULL ELSE 'aesthetics' END,
 CASE WHEN $4 THEN NULL ELSE $5::uuid END,CASE WHEN $4 THEN NULL ELSE 10 END,CASE WHEN $4 THEN NULL ELSE $6::uuid END)`;
const receipt=async(user=1,tombstone=false,age='1 day')=>{const id=randomUUID();await db.query(receiptInsert,[user,id,age,tombstone,randomUUID(),randomUUID()]);return id;};
async function seed(){
 await db.query(`TRUNCATE rora CASCADE;TRUNCATE account_deletion_requests,account_copy_reviews,account_cleanup_steps;
 INSERT INTO rora VALUES(1),(2);INSERT INTO account_deletion_requests(id,cleanup_user_id,status,claim_token) VALUES(1,1,'purging','${token}');
 INSERT INTO account_copy_reviews VALUES(1,true,true,now()+interval '1 day');
 INSERT INTO account_cleanup_steps VALUES(1,'media','succeeded'),(1,'derived_data','succeeded'),(1,'retained_copies','succeeded');
 UPDATE fixture_flags SET value=true;`);
}
const purge=name=>role.query('SELECT purge_account_database_v2(1,$1,$2::jsonb,NULL)',[token,JSON.stringify(manifests[name])]);
// This adapter translates only the two existing retention reads and the RPCs
// to this disposable server. No live Supabase connection or scheduler starts.
const events=[];
const adapter={
 from(table){assert.ok(['client_operation_receipts','verse_dm_operation_receipts'].includes(table));const q={
 select(){return q;},lt(){return q;},order(){return q;},async limit(n){try{return{data:(await role.query(`SELECT user_id FROM ${table} LIMIT $1`,[n])).rows,error:null};}catch(e){return{data:null,error:{code:e.code,message:e.message}};}}};return q;},
 async rpc(name,args){
  if(name==='essential_worker_v1'){events.push(args.p_action);return{data:args.p_action==='claim'?{token:randomUUID()}:true,error:null};}
  assert.equal(name,'expire_verse_dm_operations_v1');
  try{return{data:(await role.query('SELECT expire_verse_dm_operations_v1($1) n',[args.p_limit])).rows[0].n,error:null};}
  catch(e){return{data:null,error:{code:e.code,message:e.message}};}
 }
};
try{
 // Explicit minimal dependencies of the unchanged purge function, not a
 // production-schema rehearsal. Every real manifest entry gets its columns;
 // no synthetic guard replaces the captured global FK scan or purge loop.
 const schema={
 rora:{id:'bigint PRIMARY KEY'},account_deletion_requests:{id:'bigint PRIMARY KEY',cleanup_user_id:'bigint',status:'text',claim_token:'uuid'},
 account_copy_reviews:{request_id:'bigint',inventory_complete:'boolean',copy_actions_complete:'boolean',next_review_at:'timestamptz'},
 account_cleanup_steps:{request_id:'bigint',step:'text',status:'text'},
 user_case_notes:{},privilege_audit_log:{},platform_audience_daily:{},
 verse_sub_accounts:{id:'bigint',user_id:'bigint',acc_settings:'jsonb'},rora_posts:{id:'bigint',user_id:'bigint',verse_subaccount_id:'bigint'},
 owned_media_objects:{id:'uuid',owner_user_id:'bigint',object_key:'text',legacy_urls:'text[]'},
 channel_hub_attachment_stages:{actor_user_id:'bigint',storage_object_key:'text'},verse_resources:{id:'uuid',created_by_user_id:'bigint',created_by_subaccount_id:'bigint',storage_object_key:'text'},
 verses:{owner_user_id:'bigint',is_predefined:'boolean',builder_config:'jsonb',compiled_payload:'jsonb'},
 rora_comments:{id:'bigint',user_id:'bigint',verse_subaccount_id:'bigint',parent_comment_id:'bigint',post_id:'bigint'},
 dm_members:{subaccount_id:'bigint',thread_id:'uuid'},dm_messages:{id:'uuid',thread_id:'uuid',sender_subaccount_id:'bigint',reply_to_message_id:'uuid'},
 dm_threads:{id:'uuid',created_by_subaccount_id:'bigint',last_message_text:'text',last_sender_subaccount_id:'bigint'},
 verse_chat_messages:{id:'bigint',sender_subaccount_id:'bigint',reply_to_message_id:'bigint'},verse_board_items:{post_id:'bigint',added_by_subaccount_id:'bigint'},
 verse_resource_links:{created_by_subaccount_id:'bigint'},verse_search_history:{sub_acc_id:'bigint'},verse_activity_events:{recipient_sub_acc_id:'bigint',actor_sub_acc_id:'bigint'},
 call_sessions:{creator_user_id:'bigint',creator_subaccount_id:'bigint'},session:{sess:'jsonb'},media_upload_stages:{id:'uuid'},
 };
 for(const table of ['verse_seed_asset_events','moderation_media_jobs','verse_hearth_drops','verse_open_hours_streaks','verse_presence_traces','verse_prompt_response_reactions','verse_prompt_responses','verse_tracker_snapshots','verse_feed_events','verse_feed_user_profiles'])schema[table]={subaccount_id:'bigint'};
 for(const table of ['verse_embedding_jobs','verse_feed_post_features'])schema[table]={post_id:'bigint'};
 for(const entry of manifests.candidate){if(entry.table==='verse_dm_operation_receipts')continue;(schema[entry.table]??={})[entry.column]??='bigint';}
 await db.query('CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role BYPASSRLS;');
 for(const [table,columns]of Object.entries(schema))await db.query(`CREATE TABLE public.${table}(${Object.entries(columns).map(([k,v])=>`${k} ${v}`).join(',')})`);
 await db.query(`CREATE TABLE fixture_flags(value boolean);INSERT INTO fixture_flags VALUES(true);
 CREATE FUNCTION assert_admin_erasure_ready_v1(bigint,uuid,text) RETURNS void LANGUAGE plpgsql AS $$BEGIN IF NOT(SELECT value FROM fixture_flags) THEN RAISE EXCEPTION 'admin_review_required';END IF;END$$;
 CREATE FUNCTION account_is_hidden(bigint) RETURNS boolean LANGUAGE sql AS $$SELECT false$$;
 CREATE FUNCTION remove_owned_media_references(jsonb,text[]) RETURNS jsonb LANGUAGE sql AS $$SELECT $1$$;
 CREATE FUNCTION finalize_deleted_owner_verses(bigint) RETURNS void LANGUAGE sql AS $$SELECT$$;`);
 await db.query(captured.definition);
 await db.query(`REVOKE ALL ON FUNCTION purge_account_database_v2(bigint,uuid,jsonb,text) FROM PUBLIC,anon,authenticated;
 GRANT EXECUTE ON FUNCTION purge_account_database_v2(bigint,uuid,jsonb,text) TO service_role;
 GRANT SELECT ON client_operation_receipts TO service_role;`);
 role=new pg.Client({connectionString:db.connectionString});await role.connect();await role.query('SET ROLE service_role');
 await check('compatibility source changes two lifecycle files and two legal bindings only; base drift refused',async()=>{
  assert.equal(Object.keys(bridgeFiles).length,3);
  const before=JSON.parse(oldFiles['shared/legal/release.json']),after=JSON.parse(bridgeFiles['shared/legal/release.json']);
  for(const p of [manifestPath,retentionPath]){assert.equal(after.sourceBindings[p],createHash('sha256').update(bridgeFiles[p]).digest('hex'));delete before.sourceBindings[p];delete after.sourceBindings[p];}
  assert.deepEqual(before,after);assert.equal(after.activationAllowed,false);
  assert.throws(()=>prepareLifecycleCompatibility({...oldFiles,[manifestPath]:oldFiles[manifestPath]+'\n'}),/source_drift/);
  assert.deepEqual(manifests.bridge.filter(x=>x.table!=='verse_dm_operation_receipts'),manifests.old);
 });
 for(const name of ['old','bridge'])await check(`${name} backend purges before receipt schema exists`,async()=>{await seed();await purge(name);assert.equal(await count('SELECT count(*)::int n FROM rora WHERE id=1'),0);});
 await check('bridge refuses missing RPC before required prelude',async()=>{
  events.length=0;await assert.rejects(workers.bridge.runMobileRetentionOnce('action_receipts',{db:adapter}),e=>e.code==='42883');assert.deepEqual(events,['claim','failed']);
  await assert.rejects(db.query(batch4NativeMessageSql),/native_receipt_transition_preflight/);
 });
 await db.query(batch4NativeLifecyclePreludeSql);
 await check('prelude changes no FK; old backend still purges and bridge retention succeeds',async()=>{
  await seed();await purge('old');assert.equal(await count('SELECT count(*)::int n FROM rora WHERE id=1'),0);
  events.length=0;const result=await workers.bridge.runMobileRetentionOnce('action_receipts',{db:adapter});
  assert.deepEqual(result,{completed:0,nativeExpired:0});assert.deepEqual(events,['claim','succeeded']);
 });
 await check('prelude denies repeated/partial application and preserves service-only execution',async()=>{
  await assert.rejects(db.query(batch4NativeLifecyclePreludeSql),/native_receipt_prelude_state_drift/);
  await assert.rejects(db.query('BEGIN;CREATE TABLE verse_dm_operation_receipts(user_id bigint REFERENCES rora(id));SELECT expire_verse_dm_operations_v1(1);COMMIT;'),/native_receipt_transition_incomplete/);
  assert.equal((await db.query("SELECT to_regclass('verse_dm_operation_receipts') t")).rows[0].t,null);
  await role.query('SET ROLE anon');await assert.rejects(role.query('SELECT expire_verse_dm_operations_v1(1)'),e=>e.code==='42501');await role.query('SET ROLE service_role');
 });
 await check('failed atomic schema transaction leaves prelude and old purge compatibility intact',async()=>{
  await assert.rejects(db.query('BEGIN;'+batch4NativeMessageSql+'SELECT 1/0;COMMIT;'),e=>e.code==='22012');
  assert.equal((await db.query("SELECT to_regclass('verse_dm_operation_receipts') t")).rows[0].t,null);
  assert.equal((await workers.bridge.cleanupReliableActionReceipts({db:adapter})).nativeExpired,0);
  await seed();await purge('old');
 });
 await check('changed prelude body refuses the receipt migration before table creation',async()=>{
  await assert.rejects(db.query("BEGIN;CREATE OR REPLACE FUNCTION expire_verse_dm_operations_v1(p_limit integer DEFAULT 100) RETURNS integer LANGUAGE sql AS 'SELECT 99';"+batch4NativeMessageSql+'COMMIT;'),/native_receipt_transition_preflight/);
  assert.equal((await db.query("SELECT to_regclass('verse_dm_operation_receipts') t")).rows[0].t,null);
  assert.equal((await role.query('SELECT expire_verse_dm_operations_v1(1) n')).rows[0].n,0);
 });
 await db.query(batch4NativeMessageSql);
 await check('old backend regression: empty receipt table rejects real purge guard',async()=>{
  await seed();assert.equal(await count('SELECT count(*)::int n FROM verse_dm_operation_receipts'),0);
  await assert.rejects(purge('old'),/unclassified_account_reference: verse_dm_operation_receipts.user_id/);
  assert.equal(await count('SELECT count(*)::int n FROM rora WHERE id=1'),1);
 });
 for(const name of ['bridge','candidate'])for(const state of ['empty','full','tombstone','mixed'])await check(`${name} real purge succeeds with ${state} receipts and preserves another account`,async()=>{
  await seed();if(['full','mixed'].includes(state))await receipt();if(['tombstone','mixed'].includes(state))await receipt(1,true);
  const other=await receipt(2);const report=(await purge(name)).rows[0].purge_account_database_v2;
  assert.equal(await count('SELECT count(*)::int n FROM rora WHERE id=1'),0);
  assert.equal(await count('SELECT count(*)::int n FROM verse_dm_operation_receipts WHERE user_id=1'),0);
  assert.equal(await count('SELECT count(*)::int n FROM verse_dm_operation_receipts WHERE operation_id=$1',[other]),1);
  if(name==='candidate')assert.equal(report.find(x=>x.table==='verse_dm_operation_receipts').rows,state==='empty'?0:state==='mixed'?2:1);
 });
 await check('unrelated unclassified account FK still blocks bridge and candidate without partial deletion',async()=>{
  await db.query('CREATE TABLE fixture_unclassified(user_id bigint REFERENCES rora(id) ON DELETE CASCADE)');
  try{for(const name of ['bridge','candidate']){await seed();await receipt();await assert.rejects(purge(name),/unclassified_account_reference: fixture_unclassified.user_id/);assert.equal(await count('SELECT count(*)::int n FROM verse_dm_operation_receipts'),1);}}finally{await db.query('DROP TABLE fixture_unclassified');}
 });
 await check('real claim, admin-review, retained-copy and cleanup-step gates remain mandatory',async()=>{
  for(const name of ['bridge','candidate'])for(const [change,error]of [["UPDATE account_deletion_requests SET claim_token=NULL",/purge_claim_lost/],["UPDATE fixture_flags SET value=false",/admin_review_required/],["DELETE FROM account_copy_reviews",/copy_review_required/],["DELETE FROM account_cleanup_steps WHERE step='media'",/cleanup_prerequisites_incomplete/]]){
   await seed();await receipt();await db.query(change);await assert.rejects(purge(name),error);assert.equal(await count('SELECT count(*)::int n FROM verse_dm_operation_receipts'),1);
  }
 });
 await check('old retention leaves due full receipts; bridge compacts bounded batches and retains tombstones',async()=>{
  await seed();for(let i=0;i<3;i++)await receipt(1,false,'31 days');await receipt(1,false,'1 day');
  assert.deepEqual(await workers.old.cleanupReliableActionReceipts({db:adapter}),{completed:0});
  assert.equal(await count('SELECT count(*)::int n FROM verse_dm_operation_receipts WHERE expired_at IS NOT NULL'),0);
  assert.deepEqual(await workers.bridge.cleanupReliableActionReceipts({db:adapter,limit:2}),{completed:0,nativeExpired:2});
  assert.equal(await count('SELECT count(*)::int n FROM verse_dm_operation_receipts'),4);
  assert.equal(await count('SELECT count(*)::int n FROM verse_dm_operation_receipts WHERE expired_at IS NOT NULL AND request_hash IS NULL AND result_id IS NULL AND thread_id IS NULL'),2);
  assert.deepEqual(await workers.candidate.cleanupReliableActionReceipts({db:adapter,limit:2}),{completed:0,nativeExpired:1});
  events.length=0;assert.equal((await workers.bridge.runMobileRetentionOnce('action_receipts',{db:adapter})).nativeExpired,0);assert.deepEqual(events,['claim','succeeded']);
 });
 await check('sustained rollback bridge compacts newly due receipts and can later purge full/tombstone mix',async()=>{
  await db.query("UPDATE verse_dm_operation_receipts SET created_at=now()-interval '31 days' WHERE expired_at IS NULL");
  assert.equal((await workers.bridge.runMobileRetentionOnce('action_receipts',{db:adapter})).nativeExpired,1);
  await receipt();await purge('bridge');assert.equal(await count('SELECT count(*)::int n FROM verse_dm_operation_receipts'),0);
 });
 await check('missing RPC, stale schema-cache, denied and network errors fail the bridge worker',async()=>{
  for(const nativeError of [{code:'PGRST202',message:'expire_verse_dm_operations_v1 absent from cache'},{code:'42883',message:'missing RPC'},{code:'42P01',message:'missing table'},{code:'PGRST205',message:'stale table cache'},{code:'42501',message:'denied'},{code:'08006',message:'connection failed'}]){
   events.length=0;const fake={...adapter,rpc:(name,args)=>name==='expire_verse_dm_operations_v1'?Promise.resolve({error:nativeError}):adapter.rpc(name,args)};
   await assert.rejects(workers.bridge.runMobileRetentionOnce('action_receipts',{db:fake}),e=>e.code===nativeError.code);assert.deepEqual(events,['claim','failed']);
  }
 });
 await check('prelude cannot replace real compactor after schema; receipt evidence survives failed reapply',async()=>{
  await seed();const id=await receipt();await assert.rejects(db.query(batch4NativeLifecyclePreludeSql),/native_receipt_prelude_state_drift/);
  assert.equal(await count('SELECT count(*)::int n FROM verse_dm_operation_receipts WHERE operation_id=$1',[id]),1);
 });
 await check('fresh runtime reads, exact cascade FK and anonymous denial; real purge definition unchanged',async()=>{
  await role.query('SELECT user_id,operation_id FROM verse_dm_operation_receipts LIMIT 1');
  const fk=(await db.query("SELECT pg_get_constraintdef(oid) d FROM pg_constraint WHERE conrelid='verse_dm_operation_receipts'::regclass AND contype='f'")).rows;
  assert.equal(fk.length,1);assert.match(fk[0].d,/FOREIGN KEY \(user_id\) REFERENCES rora\(id\) ON DELETE CASCADE/);
  await role.query('SET ROLE anon');await assert.rejects(role.query('SELECT * FROM verse_dm_operation_receipts'),e=>e.code==='42501');await assert.rejects(role.query('SELECT expire_verse_dm_operations_v1(1)'),e=>e.code==='42501');await assert.rejects(purge('bridge'),e=>e.code==='42501');await role.query('SET ROLE service_role');
  const actual=(await db.query("SELECT pg_get_functiondef('purge_account_database_v2(bigint,uuid,jsonb,text)'::regprocedure) d")).rows[0].d;assert.equal(actual,captured.definition);
 });
 process.stdout.write(`${checks.length} PASS; actual captured purge authority unchanged; isolated prerequisites/lease adapter; no production writes; owned container/network cleanup follows\n`);
}finally{await role?.end();db.stop();}
