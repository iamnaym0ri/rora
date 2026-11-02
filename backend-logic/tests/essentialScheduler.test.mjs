import {test,expect,vi} from 'vitest';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import pg from 'pg';import EmbeddedPostgres from 'embedded-postgres';
vi.mock('../shared/db.js',()=>({supabase:{rpc:vi.fn()}}));
vi.mock('../roraArch/services/accountDeletionService.js',()=>({runDeletionSweep:vi.fn()}));
vi.mock('../shared/logger.js',()=>({logger:{info:vi.fn(),error:vi.fn()}}));
vi.mock('../../shared/legal/releaseGuard.mjs',()=>({assertLegalReleaseReady:()=>{throw Error('activationAllowed:false');}}));
import {startAccountLifecycleScheduler} from '../roraArch/services/accountLifecycleScheduler.js';
import {essentialSql} from '../scripts/repairRiskContracts.mjs';
import {prepareEmbeddedPostgresLibs} from './helpers/embeddedPostgresLibs.mjs';
// The embedded server's soname links (its postinstall may not have run); see the helper.
prepareEmbeddedPostgresLibs();
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
// PS-TEST-API-738 (release 2.2.3): the scheduler counts a run when the job STARTS, but its outcome is durable only
// after job.run() resolves and the lease transition (failed / succeeded) is written. So the test waits on the
// persisted row, never on the in-process run counter, and every bound is an upper limit, not an expected time.
async function until(read,done,boundMs,what){
 const deadline=Date.now()+boundMs;
 for(;;){const value=await read();if(done(value))return value;if(Date.now()>deadline)throw Error(`timed out waiting for ${what}`);await sleep(250);}
}
test('durable leases, scheduled ticks, failure retry and restart operate with legal activation false',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rora-essential-proof-')),port=59000+Math.floor(Math.random()*1000);
 const engine=new EmbeddedPostgres({databaseDir:dir,user:'postgres',password:'fixture',port,persistent:false});let db,a,b;
 // Every fixture promise the schedulers start (lease calls, job runs) is tracked, so cleanup can settle them
 // before the database closes (a stopped scheduler still finishes the job it is in).
 const inflight=new Set();
 const track=promise=>{inflight.add(promise);promise.then(()=>inflight.delete(promise),()=>inflight.delete(promise));return promise;};
 const settle=async()=>{for(let round=0;round<400;round++){if(!inflight.size){await sleep(20);if(!inflight.size)return;}await Promise.allSettled([...inflight]);}throw Error('scheduler fixture work did not settle');};
 const state=async()=>(await db.query("SELECT * FROM essential_worker_state WHERE name='essential.synthetic'")).rows[0]||null;
 try {
 await engine.initialise();await engine.start();db=new pg.Client({host:'127.0.0.1',port,user:'postgres',password:'fixture',database:'postgres'});await db.connect();
 await db.query('CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;');await db.query(essentialSql);
 const lease=(_name,p)=>track(db.query('SELECT essential_worker_v1($1,$2,$3,$4) value',[p.p_name,p.p_action,p.p_token||null,p.p_summary||{}]).then(r=>r.rows[0].value));
 let runs=0;const run=()=>track((async()=>{const n=++runs;await sleep(100);if(n===1)throw Object.assign(Error('storage fixture'),{code:'storage_unavailable'});return {purged:1};})());
 const args={enabled:true,intervalMs:1000,lease,jobs:[{name:'synthetic',run}],log:{info(){},error(){}}};
 a=startAccountLifecycleScheduler(args);b=startAccountLifecycleScheduler(args);
 // First run: the failure is durable (its lease transition written), and only one of the two schedulers ran it.
 const failed=await until(state,row=>row?.first_failed_at!=null,20000,'the failed lease transition');
 expect(runs).toBe(1);expect(failed.last_succeeded_at).toBeNull();expect(failed.error_code).toBe('storage_unavailable');
 a.stop();b.stop();await settle();a=startAccountLifecycleScheduler(args); // process-local state discarded; DB owns retry intent
 // The DB-owned retry is due 60 s after the failure. Wait (bounded) for the second run's SUCCESS to be persisted,
 // not for it to start: runs===2 is counted before the job's work and its 'succeeded' transition finish.
 const recovered=await until(state,row=>row?.last_succeeded_at!=null,90000,'the succeeded lease transition');
 expect(runs).toBe(2);expect(recovered.runs).toBe('2');
 // The wait must not hide an early retry: the second run starts no sooner than the 60 s backoff (5 s slack).
 expect(new Date(recovered.last_started_at)-new Date(failed.last_started_at)).toBeGreaterThanOrEqual(55000);expect(recovered.last_succeeded_at).toBeTruthy();expect(recovered.first_failed_at).toBeNull();expect(recovered.next_due_at>recovered.last_succeeded_at).toBe(true);
 for(const role of ['anon','authenticated'])expect((await db.query("SELECT has_function_privilege($1,'essential_worker_v1(text,text,uuid,jsonb)','EXECUTE') allowed",[role])).rows[0].allowed).toBe(false);
 // Restart recovery for a crashed holder: a live claim cannot be stolen; only expiry permits a new token.
 const p={p_name:'essential.crash',p_action:'claim'},first=await lease('',p);expect(await lease('',p)).toBeNull();
 await db.query("UPDATE essential_worker_state SET lease_until=clock_timestamp()-interval '1 second' WHERE name='essential.crash'");
 const fresh=await lease('',p);expect(fresh.token).not.toBe(first.token);
 await expect(lease('',{...p,p_action:'succeeded',p_token:first.token})).rejects.toThrow('worker_claim_lost');
 process.stdout.write(JSON.stringify({proof:'two scheduled ticks, durable retry/restart and concurrent exclusion',runs,first:failed.last_started_at,second:recovered.last_started_at})+'\n');
 }finally{a?.stop();b?.stop();await settle().catch(()=>{});await db?.end();await engine.stop();fs.rmSync(dir,{recursive:true,force:true});}
},150000);
// PS-TEST-API-738 boundary (no database): the actual scheduler with a deferred job and an in-memory durable lease.
// The run counter reaches its target while the job is still working and nothing is persisted; the durable wait the
// proof above uses returns only after the job resolves AND its 'succeeded' transition is written.
test('the durable wait returns on the persisted success transition, not on the run counter',async()=>{
 let runs=0,finishJob,announceStarted;const started=new Promise(resolve=>{announceStarted=resolve;});
 const pendingJob=new Promise(resolve=>{finishJob=resolve;});
 const row={last_succeeded_at:null,first_failed_at:'prior failure'};let transitions=0;
 const lease=async(_name,p)=>{
  if(p.p_action==='claim')return transitions?null:{token:'fixture-token'};
  if(p.p_action==='succeeded'){await sleep(50);transitions++;row.last_succeeded_at='persisted';row.first_failed_at=null;return true;}
  throw Error(`unexpected lease action ${p.p_action}`);
 };
 const scheduler=startAccountLifecycleScheduler({enabled:true,lease,intervalMs:60000,log:{info(){},error(){}},attention:{succeeded(){},failed(){}},
  jobs:[{name:'synthetic',run:async()=>{runs++;announceStarted();await pendingJob;return {purged:1};}}]});
 try{
  await started;expect(runs).toBe(1);expect(row.last_succeeded_at).toBeNull(); // the old wait (run counter) would exit here
  let returned=false;const waiting=until(async()=>({...row}),r=>r.last_succeeded_at!=null,5000,'the success transition').then(r=>{returned=true;return r;});
  await sleep(600);expect(returned).toBe(false);expect(row.last_succeeded_at).toBeNull(); // still working: the wait holds
  finishJob();const done=await waiting;
  expect(done.last_succeeded_at).toBe('persisted');expect(done.first_failed_at).toBeNull();expect(transitions).toBe(1);
 }finally{finishJob();scheduler.stop();}
});
