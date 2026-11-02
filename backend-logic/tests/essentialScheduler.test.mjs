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
test('durable leases, scheduled ticks, failure retry and restart operate with legal activation false',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rora-essential-proof-')),port=59000+Math.floor(Math.random()*1000);
 const engine=new EmbeddedPostgres({databaseDir:dir,user:'postgres',password:'fixture',port,persistent:false});let db,a,b;
 try {
 await engine.initialise();await engine.start();db=new pg.Client({host:'127.0.0.1',port,user:'postgres',password:'fixture',database:'postgres'});await db.connect();
 await db.query('CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;');await db.query(essentialSql);
 const lease=async(_name,p)=>(await db.query('SELECT essential_worker_v1($1,$2,$3,$4) value',[p.p_name,p.p_action,p.p_token||null,p.p_summary||{}])).rows[0].value;
 let runs=0;const run=async()=>{runs++;await sleep(100);if(runs===1)throw Object.assign(Error('storage fixture'),{code:'storage_unavailable'});return {purged:1};};
 const args={enabled:true,intervalMs:1000,lease,jobs:[{name:'synthetic',run}],log:{info(){},error(){}}};
 a=startAccountLifecycleScheduler(args);b=startAccountLifecycleScheduler(args);
 await sleep(500);expect(runs).toBe(1);
 const failed=(await db.query('SELECT * FROM essential_worker_state')).rows[0];expect(failed.first_failed_at).toBeTruthy();expect(failed.last_succeeded_at).toBeNull();expect(failed.error_code).toBe('storage_unavailable');
 a.stop();b.stop();a=startAccountLifecycleScheduler(args); // process-local state discarded; DB owns retry intent
 // The DB-owned retry is due 60 s after the failure. Poll for the second run (bounded) instead of one fixed 62 s
 // sleep, which missed the tick when the whole suite loaded the host (2.2.3: 1 run seen at 62 s twice).
 for(let waited=0;runs<2&&waited<80000;waited+=250)await sleep(250);expect(runs).toBe(2);
 const recovered=(await db.query('SELECT * FROM essential_worker_state')).rows[0];expect(recovered.runs).toBe('2');
 // The poll must not hide an early retry: the second run starts no sooner than the 60 s backoff (5 s slack).
 expect(new Date(recovered.last_started_at)-new Date(failed.last_started_at)).toBeGreaterThanOrEqual(55000);expect(recovered.last_succeeded_at).toBeTruthy();expect(recovered.first_failed_at).toBeNull();expect(recovered.next_due_at>recovered.last_succeeded_at).toBe(true);
 for(const role of ['anon','authenticated'])expect((await db.query("SELECT has_function_privilege($1,'essential_worker_v1(text,text,uuid,jsonb)','EXECUTE') allowed",[role])).rows[0].allowed).toBe(false);
 // Restart recovery for a crashed holder: a live claim cannot be stolen; only expiry permits a new token.
 const p={p_name:'essential.crash',p_action:'claim'},first=await lease('',p);expect(await lease('',p)).toBeNull();
 await db.query("UPDATE essential_worker_state SET lease_until=clock_timestamp()-interval '1 second' WHERE name='essential.crash'");
 const fresh=await lease('',p);expect(fresh.token).not.toBe(first.token);
 await expect(lease('',{...p,p_action:'succeeded',p_token:first.token})).rejects.toThrow('worker_claim_lost');
 process.stdout.write(JSON.stringify({proof:'two scheduled ticks, durable retry/restart and concurrent exclusion',runs,first:failed.last_started_at,second:recovered.last_started_at})+'\n');
 }finally{a?.stop();b?.stop();await db?.end();await engine.stop();fs.rmSync(dir,{recursive:true,force:true});}
},110000);
