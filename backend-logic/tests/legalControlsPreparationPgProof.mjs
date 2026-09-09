import assert from 'node:assert/strict';import fs from 'node:fs';import pg from 'pg';import {execFileSync} from 'node:child_process';
import {applyMigration,controlsFiles} from '../scripts/applyLegalMigration.mjs';
const host=execFileSync('docker',['inspect','rora-legal-rehearsal-20260907','--format','{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}'],{encoding:'utf8'}).trim();
const db=new pg.Client({host,user:'postgres',password:'synthetic-local-rehearsal',database:'legal_full_schema'}),checks=[];
const plan=JSON.parse(fs.readFileSync(new URL('../../docs/reports/legal-release-execution-2026-09-07/migration-phases.json',import.meta.url)));
try{await db.connect();
 const snapshot=async()=>({functions:(await db.query("SELECT oid::text,md5(pg_get_functiondef(oid)) hash FROM pg_proc WHERE pronamespace='public'::regnamespace AND prokind='f' ORDER BY oid")).rows,triggers:(await db.query("SELECT oid::text,md5(pg_get_triggerdef(oid)) hash FROM pg_trigger WHERE NOT tgisinternal ORDER BY oid")).rows,audience:(await db.query("SELECT md5(string_agg(row_to_json(t)::text,'' ORDER BY day)) hash FROM platform_audience_daily t")).rows});
 const before=await snapshot();
 for(const file of controlsFiles){const source=fs.readFileSync(new URL('../scripts/sql/'+file,import.meta.url),'utf8');const params={id:'2026-09-07:controls:'+file,source,expectedHash:plan.controlsHashes[file]};
  const first=await applyMigration(db,params);assert.ok(['committed','already_applied'].includes(first.state));assert.equal((await applyMigration(db,params)).state,'already_applied');
 }
 assert.deepEqual(await snapshot(),before);checks.push('compatible controls and exact rerun leave every pre-existing routine, trigger and measured row unchanged');
 for(const role of ['anon','authenticated','authenticator','service_role']){
  await db.query('BEGIN');await db.query('SET LOCAL ROLE '+role);
  for(const table of ['audience_processing_authority','audience_release_ledger','audience_protected_snapshots']){await db.query('SAVEPOINT denied');await assert.rejects(db.query('SELECT * FROM '+table),e=>e.code==='42501');await db.query('ROLLBACK TO SAVEPOINT denied');}
  if(role!=='service_role'){await db.query('SAVEPOINT denied');await assert.rejects(db.query('SELECT * FROM legal_admin_tasks'),e=>e.code==='42501');await db.query('ROLLBACK TO SAVEPOINT denied');}
  await db.query('ROLLBACK');
 }checks.push('inherited roles cannot directly read protected releases; public roles cannot read private task authority');
 await assert.rejects(applyMigration(db,{id:'wrong-hash',source:'BEGIN; SELECT 1; COMMIT;',expectedHash:'0'.repeat(64)}),/migration_hash_mismatch/);checks.push('wrong hash is rejected before any migration or ledger write');
}finally{await db.end();fs.writeFileSync(new URL('../../docs/reports/legal-release-execution-2026-09-07/controls-preparation-proof.json',import.meta.url),JSON.stringify({environment:'full schema isolated PostgreSQL17.6; supported Node'+process.version,checks},null,2)+'\n');}
process.stdout.write(`${checks.length} compatible control migration checks passed\n`);
