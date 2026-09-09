// Only maintenance of newly created empty/reviewed control stores. Never
// invokes account cleanup, media removal, provider requests or notifications.
import fs from 'node:fs';import {createRequire} from 'node:module';
const require=createRequire(new URL('../../../../backend-logic/package.json',import.meta.url));const env=require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const db=new(require('pg').Client)({connectionString:env.DATABASE_URL,connectionTimeoutMillis:10000,application_name:'rora_legal_bounded_maintenance'});
const report={at:new Date().toISOString(),target:new URL(env.DATABASE_URL).hostname,results:{},access:[]};
if(report.target!=='rora-data-vps.tail3e8e6b.ts.net')throw new Error('unexpected_target');
try{await db.connect();await db.query('BEGIN');await db.query("SET LOCAL statement_timeout='10s'; SET LOCAL lock_timeout='3s'");
 const count=(await db.query('SELECT (SELECT count(*)::int FROM admin_record_controls) reviewed,(SELECT count(*)::int FROM audience_protected_snapshots) snapshots')).rows[0];
 if(count.reviewed!==0||count.snapshots!==0)throw new Error('baseline_changed_review_before_maintenance');
 report.preflight=count;
 report.results.admin=(await db.query('SELECT prune_reviewed_admin_records_v1(100) result')).rows[0].result;
 report.results.audience=(await db.query('SELECT prune_audience_snapshots_v1() removed')).rows[0];
 await db.query('COMMIT');
 for(const role of ['anon','authenticated','authenticator'])for(const table of ['user_case_notes','privilege_audit_log','platform_audience_daily','legal_admin_tasks','media_erasure_ledger']){
  await db.query('BEGIN');await db.query('SET LOCAL ROLE '+role);let result;
  try{const r=await db.query('SELECT 1 FROM public.'+table+' LIMIT 1');result={rows:r.rowCount};}catch(e){result={denial:e.code};}
  await db.query('ROLLBACK');report.access.push({role,table,...result});
 }
 const health=await fetch('https://api.rorasocial.com/health',{signal:AbortSignal.timeout(15000)});report.apiHealth=health.status;await health.arrayBuffer();
}finally{await db.end();fs.writeFileSync(new URL('../bounded-production-maintenance.json',import.meta.url),JSON.stringify(report,null,2)+'\n');process.stdout.write(JSON.stringify(report,null,2)+'\n');}
