// Uses the full schema restored by the private, network-isolated Docker harness.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import {createHash} from 'node:crypto';
import pg from 'pg';
import {applyMigration,transitionFiles,controlsFiles,transitionPostlude} from '../scripts/applyLegalMigration.mjs';
const host=execFileSync('docker',['inspect','rora-legal-rehearsal-20260907','--format','{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}'],{encoding:'utf8'}).trim();
const db=new pg.Client({host,user:'postgres',password:'synthetic-local-rehearsal',database:'legal_full_schema'});
const report={environment:'isolated full production schema / PostgreSQL 17.6 / synthetic rows',checks:[],migrations:[]};
const check=async(name,fn)=>{await fn();report.checks.push({name,result:'passed'});process.stdout.write(`PASS ${name}\n`);};
const publicDefinitions=async()=> (await db.query(`SELECT p.oid::text,pg_get_functiondef(p.oid) body FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prokind='f' ORDER BY p.oid`)).rows;
const triggers=async()=> (await db.query(`SELECT t.oid::text,pg_get_triggerdef(t.oid) body FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND NOT t.tgisinternal ORDER BY t.oid`)).rows;
try{await db.connect();const beforeFunctions=await publicDefinitions(),beforeTriggers=await triggers();
const source=fs.readFileSync(new URL('../scripts/sql/2026-09-07_legal_release_prepare.sql',import.meta.url),'utf8');const expectedHash=createHash('sha256').update(source).digest('hex');
await check('additive preparation commits and same-hash rerun is inert',async()=>{
 const first=await applyMigration(db,{id:'fixture:prepare',source,expectedHash});report.migrations.push(first);assert.equal(first.state,'committed');
 assert.equal((await applyMigration(db,{id:'fixture:prepare',source,expectedHash})).state,'already_applied');
 await assert.rejects(applyMigration(db,{id:'fixture:prepare',source:source+'\n-- changed',expectedHash}),/migration_hash_mismatch/);
});
await check('every original public function and trigger remains unchanged',async()=>{
 const after=new Map((await publicDefinitions()).map(r=>[r.oid,r.body]));for(const r of beforeFunctions)assert.equal(after.get(r.oid),r.body);
 const afterTriggers=new Map((await triggers()).map(r=>[r.oid,r.body]));for(const r of beforeTriggers)assert.equal(afterTriggers.get(r.oid),r.body);
 assert.deepEqual((await triggers()).filter(r=>!beforeTriggers.some(x=>x.oid===r.oid)).map(r=>r.body.match(/ ON ([^ ]+)/)[1]).sort(),['public.legal_acceptance_events','public.legal_documents']);
});
await check('old registration without birthday and old dormancy/recovery work before transition',async()=>{
 await db.query('BEGIN');try{
 await db.query("INSERT INTO rora(id,username,name,email,password) VALUES(88001,'prepare-fixture','Synthetic','prepare@example.test','synthetic'); INSERT INTO verses(verse_id,owner_user_id,compiled_payload,slug,visibility) VALUES(88001,88001,'{}','prepare-fixture','public')");
 await db.query("SELECT * FROM begin_account_verse_dormancy(88001,'deletion',now()+interval '30 days')");
 await db.query("SELECT restore_account_verse_dormancy(88001,'deletion','deletion_cancelled')");
 assert.equal((await db.query('SELECT status FROM verses WHERE verse_id=88001')).rows[0].status,'active');
 await db.query('SELECT finalize_deleted_owner_verses(88001)');
 }finally{await db.query('ROLLBACK');}
});
await check('unauthorized public roles cannot read private legal tables or invoke new RPCs',async()=>{
 for(const role of ['anon','authenticated','authenticator']){
 await db.query(`SET ROLE ${role}`);
 try{await assert.rejects(db.query('SELECT * FROM legal_acceptance_events'),e=>e.code==='42501');
 await assert.rejects(db.query('SELECT * FROM platform_audience_daily'),e=>e.code==='42501');
 await assert.rejects(db.query('SELECT hold_account_eligibility_v1(1,\'confirmed_under_16\')'),e=>e.code==='42501');}finally{await db.query('RESET ROLE');}
 }
});
await check('migration failure rolls back DDL and ledger together',async()=>{
 const bad='CREATE TABLE public.synthetic_migration_failure(id int); SELECT definitely_missing_legal_function();';
 await assert.rejects(applyMigration(db,{id:'fixture:failed',source:bad,expectedHash:createHash('sha256').update(bad).digest('hex')}),e=>e.code==='42883');
 assert.equal((await db.query("SELECT to_regclass('public.synthetic_migration_failure') t")).rows[0].t,null);
 assert.equal((await db.query("SELECT * FROM rora_legal_migrations WHERE id='fixture:failed'")).rowCount,0);
});
await check('compatible controls then all nine transition migrations and admin postlude commit; no duplicate-trigger failure',async()=>{
 for(const name of [...controlsFiles,...transitionFiles,...transitionPostlude]){const sql=fs.readFileSync(new URL('../scripts/sql/'+name,import.meta.url),'utf8');const result=await applyMigration(db,{id:'fixture:transition:'+name,source:sql,expectedHash:createHash('sha256').update(sql).digest('hex')});report.migrations.push(result);}
});
await check('database birthday authority rejects missing, future, malformed and just-under-16 dates',async()=>{
 const insert="INSERT INTO rora(id,username,name,email,password,birth_date) VALUES(88002,'birthday-fixture','Synthetic','birthday@example.test','synthetic',$1::date)";
 const cutoff=(await db.query("SELECT (current_date-interval '16 years')::date::text date")).rows[0].date;
 await db.query(insert,[cutoff]);await db.query('DELETE FROM rora WHERE id=88002');
 const tooYoung=(await db.query("SELECT (current_date-interval '16 years'+interval '1 day')::date::text date")).rows[0].date;
 for(const birthday of [null,tooYoung,'2026-09-31','2099-01-01','2020-01-01'])await assert.rejects(db.query(insert,[birthday]));
});
}finally{await db.end();fs.writeFileSync(new URL('../../docs/reports/legal-release-execution-2026-09-07/preparation-proof.json',import.meta.url),JSON.stringify(report,null,2)+'\n');}
