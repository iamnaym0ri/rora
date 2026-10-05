// Scoped idle-window deployment of additive authenticated inbox v2 RPCs.
// Rehearsal must pass on the configuration-only recovery clone first.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import pg from 'pg';
import {createClient} from '@supabase/supabase-js';
import {clone} from '../tests/helpers/currentSchemaProofDatabase.mjs';
const [mode,...args]=process.argv.slice(2);
const options=Object.fromEntries(args.map(a=>{const i=a.indexOf('=');return [a.slice(2,i),a.slice(i+1)];}));
assert.ok(['rehearse','preflight','apply','verify'].includes(mode));assert.ok(options.output?.startsWith('/'));
const name='TRACK_B_2026-10-05_inbox_conversations';
const sql=readFileSync(new URL(`./sql/${name}.sql`,import.meta.url),'utf8');
const rollback=readFileSync(new URL(`./sql/${name}.rollback.sql`,import.meta.url),'utf8');
const sha=x=>createHash('sha256').update(x).digest('hex');
const manifest={name,sha256:sha(sql),rollbackSha256:sha(rollback)};
const names=['main_thread_unread_counts_v1','main_unread_message_count_v1','inbox_conversation_snapshot_v2','mutate_inbox_presentation_v2'];
const receipt={at:new Date().toISOString(),mode,manifest,steps:[]};let db;
const catalog=async()=>(await db.query(`SELECT p.oid::regprocedure::text signature,md5(pg_get_functiondef(p.oid)) md5,
 p.prosecdef security_definer,p.proconfig config,p.proacl::text acl,pg_get_userbyid(p.proowner) owner
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname=ANY($1::text[]) ORDER BY 1`,[names])).rows;
async function grants(){const rows=(await db.query(`SELECT p.oid::regprocedure::text signature,
 has_function_privilege('anon',p.oid,'EXECUTE') anon,has_function_privilege('authenticated',p.oid,'EXECUTE') authenticated,
 has_function_privilege('service_role',p.oid,'EXECUTE') service_role FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname=ANY($1::text[]) ORDER BY 1`,[names])).rows;
 assert.equal(rows.length,names.length);for(const r of rows){assert.equal(r.anon,false);assert.equal(r.authenticated,false);assert.equal(r.service_role,true);}return {rows};}
async function step(name,fn){try{receipt.steps.push({name,pass:true,...await fn()});process.stdout.write(JSON.stringify({name,pass:true})+'\n');}catch(e){receipt.steps.push({name,pass:false,code:e.code||e.name});throw e;}}
async function atomic(expected,fail=false){assert.equal((sql.match(/^BEGIN;$/gm)||[]).length,1);assert.equal((sql.match(/^COMMIT;$/gm)||[]).length,1);
 await db.query('BEGIN');try{await db.query(sql.replace(/^BEGIN;$/m,'').replace(/^COMMIT;$/m,''));await grants();if(expected)assert.deepEqual(await catalog(),expected);if(fail)await db.query('SELECT 1/0');await db.query('COMMIT');}catch(e){await db.query('ROLLBACK');throw e;}}
try{
 if(mode==='rehearse'){
  assert.ok(options.state?.startsWith('/'));const state=JSON.parse(readFileSync(options.state,'utf8'));
  const database='main_acceptance_inbox_deploy';await clone({state:options.state,template:'current',database});
  db=new pg.Client({host:state.host,user:'postgres',database});await db.connect();receipt.baseline=await catalog();assert.equal(receipt.baseline.length,0,'functions must be new');
  await step('forward_twice',async()=>{await atomic();receipt.applied=await catalog();await atomic(receipt.applied);return {functions:receipt.applied.length};});
  await step('service_role_only',grants);
  await step('rollback_exact_baseline_atomic_failure_and_reapply',async()=>{await db.query(rollback);assert.deepEqual(await catalog(),receipt.baseline);await assert.rejects(atomic(null,true),/division by zero/);assert.deepEqual(await catalog(),receipt.baseline);await atomic(receipt.applied);return {rollbackExact:true,atomicFailureRestoresBaseline:true};});
 }else{
  assert.ok(options.rehearsal?.startsWith('/'));const prior=JSON.parse(readFileSync(options.rehearsal,'utf8'));assert.equal(prior.mode,'rehearse');assert.equal(prior.complete,true);assert.deepEqual(prior.manifest,manifest);
  db=new pg.Client({connectionString:process.env.DATABASE_URL,application_name:`main_acceptance_inbox_${mode}`});await db.connect();
  await db.query('BEGIN READ ONLY');receipt.before=await catalog();await step('live_catalog_matches_rehearsal',async()=>{assert.deepEqual(receipt.before,mode==='verify'?prior.applied:prior.baseline);return {};});await db.query('ROLLBACK');
  if(mode==='apply'){
   assert.match(options.backup||'',/^rora-recovery-\d{8}T\d{6}Z\.cms$/);assert.ok(options.backupPath?.startsWith('/'));const backup=readFileSync(options.backupPath);assert.ok(backup.length>0);receipt.backup={name:options.backup,bytes:backup.length,sha256:sha(backup)};
   await step('apply_additive_functions_atomically',async()=>{await atomic(prior.applied);return {};});
  }
  if(mode!=='preflight'){
   receipt.after=await catalog();assert.deepEqual(receipt.after,prior.applied);await step('service_role_only',grants);
   await step('backend_runtime_identity_reads_new_functions',async()=>{
    const supabase=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}});
    const requests=[['inbox_conversation_snapshot_v2',{p_user_id:-1,p_max_event_id:null}],['main_unread_message_count_v1',{p_user_id:-1}],['main_thread_unread_counts_v1',{p_user_id:-1}]];
    for(const [rpc,params]of requests){let r;for(let i=0;i<10;i++){r=await supabase.rpc(rpc,params);if(!r.error)break;await new Promise(resolve=>setTimeout(resolve,1000));}assert.equal(r.error,null);if(rpc==='inbox_conversation_snapshot_v2'){assert.deepEqual(r.data.events,[]);assert.deepEqual(r.data.conversations,[]);}else if(rpc==='main_unread_message_count_v1')assert.equal(Number(r.data),0);else assert.deepEqual(r.data,[]);}
    return {identity:'backend_service_role',rpcCount:requests.length,emptyExpectedResults:true};
   });
  }
 }
 receipt.complete=true;
}catch(error){receipt.complete=false;receipt.failure={code:error.code||error.name,message:String(error.message).slice(0,220)};process.exitCode=1;}
finally{await db?.end();writeFileSync(options.output,JSON.stringify(receipt,null,2)+'\n');process.stdout.write(JSON.stringify({complete:receipt.complete,output:options.output,failure:receipt.failure})+'\n');}
