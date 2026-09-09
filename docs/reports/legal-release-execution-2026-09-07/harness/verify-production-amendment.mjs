import fs from 'node:fs';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const root=new URL('../../../../',import.meta.url),out=new URL('../',import.meta.url);
const require=createRequire(new URL('backend-logic/package.json',root));
const env=require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const u=new URL(env.DATABASE_URL);if(u.hostname!=='rora-data-vps.tail3e8e6b.ts.net'||u.pathname!=='/postgres')throw new Error('unexpected_target');
const db=new (require('pg').Client)({connectionString:env.DATABASE_URL,connectionTimeoutMillis:10000,statement_timeout:15000,application_name:'rora_legal_preparation_verification'});
const sha=s=>createHash('sha256').update(s).digest('hex');
const mode=process.argv[2];if(!['before','after'].includes(mode))throw new Error('before_or_after_required');
const report={at:new Date().toISOString(),target:u.hostname,mode};
try{await db.connect();await db.query('BEGIN READ ONLY');
report.identity=(await db.query("SELECT current_database() db,current_user actor,current_setting('server_version') version")).rows[0];
report.functions=(await db.query("SELECT p.oid::text,p.proname,pg_get_functiondef(p.oid) body FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prokind='f' ORDER BY p.oid")).rows.map(r=>({oid:r.oid,...(r.proname?{name:r.proname}:{}),sha256:sha(r.body)}));
report.triggers=(await db.query("SELECT t.oid::text,pg_get_triggerdef(t.oid) body FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND NOT t.tgisinternal ORDER BY t.oid")).rows.map(r=>({oid:r.oid,...(r.proname?{name:r.proname}:{}),sha256:sha(r.body)}));
report.accountCounts=(await db.query('SELECT count(*)::int accounts,count(birth_date)::int birthdays FROM rora')).rows[0];
report.audience=(await db.query("SELECT count(*)::int rows,count(*) FILTER(WHERE activity_recorded)::int measured_days,md5(string_agg(row_to_json(t)::text,'' ORDER BY day)) integrity FROM platform_audience_daily t")).rows[0];
if(mode==='after'){
 const before=JSON.parse(fs.readFileSync(new URL('production-amendment-before.json',out)));
 report.changedFunctions=before.functions.filter(b=>!report.functions.some(a=>a.oid===b.oid&&a.sha256===b.sha256)).map(b=>b.name);
 report.onlyExpectedPreparationRpcsChanged=report.changedFunctions.every(n=>['record_removed_media_v1','correct_queued_eligibility_closure_v1'].includes(n));
 const legacy=JSON.parse(fs.readFileSync(new URL('production-preparation-before.json',out)));
 report.originalFunctionsUnchanged=legacy.functions.every(b=>report.functions.some(a=>a.oid===b.oid&&a.sha256===b.sha256));
 report.originalTriggersUnchanged=before.triggers.every(b=>report.triggers.some(a=>a.oid===b.oid&&a.sha256===b.sha256));
 report.audienceUnchanged=before.audience.integrity===report.audience.integrity;
 report.ledger=(await db.query('SELECT * FROM rora_legal_migrations ORDER BY applied_at')).rows;
 report.policySelection=(await db.query('SELECT terms_id,privacy_id FROM legal_current_documents')).rows;
 report.birthEnforcementInstalled=(await db.query("SELECT 1 FROM pg_trigger WHERE tgrelid='rora'::regclass AND tgname='registration_birthday_required'")).rowCount>0;
 report.controlsDisabled=(await db.query('SELECT enabled FROM audience_processing_authority')).rows.every(r=>r.enabled===false) && (await db.query('SELECT enabled FROM admin_retention_rules')).rows.every(r=>r.enabled===false);
 report.access=[];
 for(const role of ['anon','authenticated','authenticator']){
  await db.query('SAVEPOINT rolecheck');await db.query(`SET LOCAL ROLE ${role}`);
  let code;try{await db.query('SELECT * FROM audience_protected_snapshots LIMIT 1');code='unexpected_success';}catch(e){code=e.code;}
  await db.query('ROLLBACK TO SAVEPOINT rolecheck');
  report.access.push({role,audienceRead:code});
 }
 if(!report.onlyExpectedPreparationRpcsChanged||!report.controlsDisabled||!report.originalFunctionsUnchanged||!report.originalTriggersUnchanged||!report.audienceUnchanged||report.birthEnforcementInstalled||report.access.some(x=>x.audienceRead!=='42501'))throw new Error('controls_verification_failed');
}
await db.query('ROLLBACK');
}finally{await db.end();fs.writeFileSync(new URL(`production-amendment-${mode}.json`,out),JSON.stringify(report,null,2)+'\n');}
process.stdout.write(JSON.stringify({mode,functions:report.functions.length,triggers:report.triggers.length,changedFunctions:report.changedFunctions,onlyExpectedPreparationRpcsChanged:report.onlyExpectedPreparationRpcsChanged,originalFunctionsUnchanged:report.originalFunctionsUnchanged,originalTriggersUnchanged:report.originalTriggersUnchanged,audienceUnchanged:report.audienceUnchanged,birthEnforcementInstalled:report.birthEnforcementInstalled,policySelection:report.policySelection,controlsDisabled:report.controlsDisabled,access:report.access})+'\n');
