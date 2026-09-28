import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { createClient } from '@supabase/supabase-js';
if(process.env.PROOF_FIXTURE_MARKER!=='phase8a-disposable'||new URL(process.env.SUPABASE_URL).hostname!=='127.0.0.1')throw Error('disposable harness required');
const db=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY);
mock.module('../shared/db.js',{namedExports:{supabase:db}});
mock.module('../roraArch/services/accountDeletionService.js',{namedExports:{runDeletionSweep:async()=>({})}});
const {cleanupReliableActionReceipts,cleanupPushRetention}=await import('../roraArch/services/mobileRetentionService.js');
const {essentialJobs,startAccountLifecycleScheduler}=await import('../roraArch/services/accountLifecycleScheduler.js');
const names=essentialJobs().map(job=>job.name);assert(names.includes('action_receipts')&&names.includes('push_retention')&&names.includes('moderation_media'));
const {recoverMediaReview}=await import('../moderationArch/moderation/mediaReviewRecovery.js');
assert.equal((await recoverMediaReview({db,fetchImpl:()=>{throw Error('empty queue must not wake worker');}})).completed,0);
const checked=({data,error})=>{assert.ifError(error);return data;};
checked(await db.from('moderation_media_jobs').insert({subject_type:'post',subject_id:'synthetic-obsolete',media_url:'https://fixture.invalid/a.jpg',status:'pending'}));
let wakes=0;
assert.equal((await recoverMediaReview({db,env:{EMBED_WORKER_URL:'http://127.0.0.1',EMBED_TOKEN:'fixture'},fetchImpl:async(url,options)=>{
 assert.equal(url,'http://127.0.0.1/moderation/scan-media?max_jobs=1');assert.equal(options.headers.Authorization,'Bearer fixture');assert.equal(options.redirect,'error');assert(options.signal);wakes++;return {ok:true,json:async()=>({ok:true,passed:1,errors:0})};
}})).completed,1);assert.equal(wakes,1);
checked(await db.from('moderation_media_jobs').delete().eq('subject_id','synthetic-obsolete'));
const now=Date.now(),ago=days=>new Date(now-days*86400_000).toISOString();
checked(await db.from('client_operation_receipts').insert([31,30,29].map((days,i)=>({user_id:42,kind:'main_post',operation_id:`00000000-0000-4000-8000-00000000000${i}`,request_hash:'fixture',result_id:i,created_at:ago(days)}))));
assert.equal((await cleanupReliableActionReceipts({db,now,limit:1})).completed,1);
assert.equal((await cleanupReliableActionReceipts({db,now})).completed,0);
assert.equal(checked(await db.from('client_operation_receipts').select('*')).length,2);
checked(await db.from('push_installations').insert([
 {id:1,user_id:42},{id:2,user_id:null,detached_at:ago(91)},{id:3,user_id:null,detached_at:ago(89)},
 {id:4,user_id:42,disabled_at:ago(91)}]));
checked(await db.from('push_deliveries').insert([{id:1,installation_id:1,terminal_at:ago(31)},
 {id:2,installation_id:1,terminal_at:ago(29)},{id:3,installation_id:1,terminal_at:null}]));
assert.equal((await cleanupPushRetention({db,now,env:{RORA_PUSH_DELIVERY_RETENTION_DAYS:'1',RORA_PUSH_INSTALLATION_RETENTION_DAYS:'1'}})).completed,3);
assert.deepEqual(checked(await db.from('push_installations').select('id').order('id')).map(r=>r.id),[1,3]);
assert.deepEqual(checked(await db.from('push_deliveries').select('id').order('id')).map(r=>r.id),[2,3]);
assert.equal((await cleanupPushRetention({db,now})).completed,0);
// Two actual scheduler instances contend for the real durable lease. Delivery stays off.
let runs=0;let finish;const finished=new Promise(r=>finish=r);
const job={name:'action_receipts',run:async()=>{runs++;await new Promise(r=>setTimeout(r,100));const v=await cleanupReliableActionReceipts({db,now});finish();return v;}};
const lease=async(name,args)=>checked(await db.rpc(name,args));
const log={info(){},error(value){throw Error(JSON.stringify(value));}};
const a=startAccountLifecycleScheduler({enabled:true,jobs:[job],lease,log,intervalMs:60_000});
const b=startAccountLifecycleScheduler({enabled:true,jobs:[job],lease,log,intervalMs:60_000});
try {await finished;await new Promise(r=>setTimeout(r,150));assert.equal(runs,1);
 const row=checked(await db.from('essential_worker_state').select('*').eq('name','essential.action_receipts').single());
 assert(row.last_succeeded_at);assert.equal(row.lease_until,null);
}finally{a.stop();b.stop();}
process.stdout.write('PASS retention registration, runtime DELETE grants, bounded sweep, unexpired/pending records, minimum windows, empty stores, two scheduler instances with durable exclusion; push delivery disabled\n');
