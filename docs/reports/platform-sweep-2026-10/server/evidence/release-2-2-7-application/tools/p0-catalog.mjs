// Release 2.2.7 P0 prerequisite catalog reads (proposal section 4 items 4 and 5). Retarget of
// release-2-2-6-application/tools/p0-catalog.mjs (a885a88c…) for migrations 46 and 47.
// Every transaction is REPEATABLE READ READ ONLY and rolled back (db.mjs). Names, definitions and counts only.
// - rora_audit_ro: the exact queries of evidence/round-227/m46-and-moderation-catalog.mjs and m47-catalog.mjs, loaded
//   verbatim from the `queries` field of their committed captures in the R export (so they repeat them exactly), plus
//   the baseline ACL/RLS/policy/trigger/index catalog that the post-apply verification compares against.
// - operator connection (READ ONLY): what the audit role may not read (owner-log row counts, the deletion worker state,
//   locks) and the proposal's M-1 SELECT, verbatim.
import fs from 'node:fs';
import {ro,save} from './db.mjs';
const CAP='/home/iamnaym0ri/rora-ps-release227/src/docs/reports/platform-sweep-2026-10/server/evidence/round-227/';
const cap46=JSON.parse(fs.readFileSync(CAP+'m46-and-moderation-catalog.json','utf8'));
const cap47=JSON.parse(fs.readFileSync(CAP+'m47-catalog.json','utf8'));
const checks=[];const check=(label,pass,details)=>checks.push({label,pass:!!pass,...(details!==undefined?{details}:{})});
const TABLES=['verse_owner_audit_events','moderation_subject_state','composer_stage_consumers','media_upload_stages','rora_posts','verse_chat_messages','moderation_policy_versions'];
const M1_SQL=`SELECT count(*) FILTER (WHERE is_active) AS active,
       count(*) FILTER (WHERE is_active AND policy_config->'mediaSafety' ? 'mappingVersion') AS active_pinned,
       max(policy_config->'mediaSafety'->>'mappingVersion') FILTER (WHERE is_active) AS active_mapping
  FROM public.moderation_policy_versions;`;
const audit=await ro('audit',async q=>{
 const run=async Q=>{const r={};for(const [k,sql] of Object.entries(Q)){try{r[k]={ok:true,rows:await q(sql)}}catch(e){r[k]={ok:false,code:e.code,message:String(e.message).slice(0,160)}}}return r;};
 // ro() has no savepoints: run the catalog queries known to error (42501 in the capture) last, in their own pass.
 const q46=Object.fromEntries(Object.entries(cap46.queries).filter(([k])=>k!=='audit_rows_by_kind'));
 const r46=await run(q46);const r47=await run(cap47.queries);
 return {m46:r46,m47:r47,
  relations:await q(`SELECT c.relname name,pg_get_userbyid(c.relowner) owner,c.relrowsecurity rls,c.relforcerowsecurity force_rls,c.relacl::text acl FROM pg_class c WHERE c.relnamespace='public'::regnamespace AND c.relname=ANY($1) ORDER BY 1`,[TABLES]),
  policies:await q(`SELECT tablename table_name,policyname name,roles::text roles,cmd,md5(coalesce(qual,'')||'|'||coalesce(with_check,'')) expr_md5 FROM pg_policies WHERE schemaname='public' AND tablename=ANY($1) ORDER BY 1,2`,[TABLES]),
  indexes:await q(`SELECT tablename table_name,indexname name,indexdef definition FROM pg_indexes WHERE schemaname='public' AND tablename=ANY($1) ORDER BY 1,2`,[TABLES]),
  triggers:await q(`SELECT c.relname table_name,t.tgname name,t.tgenabled::text enabled,pg_get_triggerdef(t.oid) definition FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid WHERE c.relnamespace='public'::regnamespace AND c.relname=ANY($1) AND NOT t.tgisinternal ORDER BY 1,2`,[TABLES]),
  anyOutcomeTrigger:await q(`SELECT t.tgrelid::regclass::text tbl,t.tgname FROM pg_trigger t WHERE t.tgname LIKE 'verse_post_outcome%'`),
  anyOutcomeFunction:await q(`SELECT p.oid::regprocedure::text signature FROM pg_proc p WHERE p.proname LIKE 'verse_post_outcome%'`),
  anyConsumerFunction:await q(`SELECT p.oid::regprocedure::text signature FROM pg_proc p WHERE p.proname='composer_stage_consumer_v1'`),
  anyAuditPostIndex:await q(`SELECT c.oid::regclass::text name FROM pg_class c WHERE c.relname LIKE 'verse_owner_audit_post_%'`),
  tablePrivileges:await q(`SELECT t tbl,r role,has_table_privilege(r,('public.'||t)::regclass,'SELECT') sel,has_table_privilege(r,('public.'||t)::regclass,'INSERT') ins,has_table_privilege(r,('public.'||t)::regclass,'UPDATE') upd,has_table_privilege(r,('public.'||t)::regclass,'DELETE') del FROM unnest($1::text[]) t,unnest(ARRAY['anon','authenticated','service_role']) r ORDER BY 1,2`,[TABLES]),
  serverVersion:await q(`SELECT current_setting('server_version') v,current_setting('server_version_num')::int n`),
 };
});
const op=await ro('operator',async q=>({
 operatorRole:await q(`SELECT current_user u,(SELECT rolsuper FROM pg_roles WHERE rolname=current_user) superuser,(SELECT rolbypassrls FROM pg_roles WHERE rolname=current_user) bypassrls,pg_has_role(current_user,'service_role','MEMBER') service_role_member`),
 auditRowsByKind:await q(cap46.queries.audit_rows_by_kind),
 auditRows:await q(`SELECT count(*)::int n FROM public.verse_owner_audit_events`),
 duplicateRemovedScope:await q(`SELECT count(*)::int n FROM (SELECT verse_id,target_id FROM public.verse_owner_audit_events WHERE action_type='verse.post.removed' GROUP BY 1,2 HAVING count(*)>1) d`),
 deletionWorker:await q(`SELECT name,error_code,first_failed_at,last_started_at,last_succeeded_at FROM public.essential_worker_state WHERE name='essential.account_deletion'`),
 verifications:await q(`SELECT state,count(*)::int n,count(*) FILTER (WHERE completed_at IS NOT NULL)::int completed FROM public.account_deletion_verifications GROUP BY state ORDER BY state`),
 locks:await q(`SELECT c.relname,l.mode,count(*)::int n FROM pg_locks l JOIN pg_class c ON c.oid=l.relation WHERE l.pid<>pg_backend_pid() AND c.relnamespace='public'::regnamespace AND c.relname=ANY($1) GROUP BY 1,2 ORDER BY 1,2`,[TABLES]),
 m1:await q(M1_SQL),
 policyRows:await q(`SELECT count(*)::int n,count(*) FILTER (WHERE is_active)::int active FROM public.moderation_policy_versions`),
 admissionsAwaitingReview:await q(`SELECT count(*)::int n FROM public.media_admissions WHERE state='awaiting_review'`),
}));
const rows=(r,k)=>r[k]?.ok?r[k].rows:null;
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// Every captured query answers, and the design-relevant ones equal the capture.
for(const [k,v] of Object.entries(audit.m46)) check(`m46 query ${k} answers`,v.ok,v.ok?undefined:v);
for(const [k,v] of Object.entries(audit.m47)) check(`m47 query ${k} answers`,v.ok,v.ok?undefined:v);
for(const k of ['columns','mss_triggers','audit_indexes','audit_triggers','name_collisions','index_collisions']) check(`m46 ${k} = capture`,eq(rows(audit.m46,k),cap46.result[k].rows),rows(audit.m46,k));
for(const k of ['consumer_table','consumer_columns','consumer_privileges','stage_columns','stage_unique_request_key','name_collision','consumer_trigger']) check(`m47 ${k} = capture`,eq(rows(audit.m47,k),cap47.result[k].rows),rows(audit.m47,k));
// Proposal section 4 item 4, stated expectations
check('46: no verse_owner_audit_post_% index (any schema)',audit.anyAuditPostIndex.length===0,audit.anyAuditPostIndex);
check('46: no verse_post_outcome% function (any schema)',audit.anyOutcomeFunction.length===0,audit.anyOutcomeFunction);
check('46: no verse_post_outcome% trigger (any table)',audit.anyOutcomeTrigger.length===0,audit.anyOutcomeTrigger);
check('46: moderation_subject_state triggers are exactly media_cache_invalidation, media_safety_release_guard, reader_work_file_release_guard',eq((rows(audit.m46,'mss_triggers')||[]).map(t=>t.tgname),['media_cache_invalidation','media_safety_release_guard','reader_work_file_release_guard']));
check('46: no verse.post.* owner-log row (indexes have nothing in scope)',(op.auditRowsByKind.find(r=>r.kind==='verse.post.*')?.n??'0')==='0'||op.auditRowsByKind.every(r=>r.kind!=='verse.post.*'),op.auditRowsByKind);
check('46: no duplicate (verse, post) removed entries',op.duplicateRemovedScope[0].n===0);
const csc=(rows(audit.m47,'consumer_table')||[])[0];
check('47: composer_stage_consumers exists with RLS on',csc&&csc.relrowsecurity===true);
check('47: no API-role SELECT on composer_stage_consumers',(rows(audit.m47,'consumer_privileges')||[]).length===3&&rows(audit.m47,'consumer_privileges').every(p=>p.sel===false));
check('47: media_upload_stages.request_key is unique',(rows(audit.m47,'stage_unique_request_key')||[]).some(i=>i.indisunique===true));
check('47: no composer_stage_consumer_v1 (any schema)',audit.anyConsumerFunction.length===0&&(rows(audit.m47,'name_collision')||[{}])[0].n==='0');
check('PG 17',Math.floor(audit.serverVersion[0].n/10000)===17,audit.serverVersion[0]);
check('no other session holds locks on target relations',op.locks.length===0,op.locks);
// M-1 (proposal section 4 item 5): recorded; it decides section 6 step 2. Not a pass/fail gate by itself.
const m1=op.m1[0];
check('M-1 read recorded (exactly one active policy row expected for a guarded 1-row UPDATE)',true,m1);
const out={at:new Date().toISOString(),identities:{audit:audit.identity,operator:op.identity},m1Sql:M1_SQL,captures:{m46:CAP+'m46-and-moderation-catalog.json',m47:CAP+'m47-catalog.json'},checks,audit,operator:op,pass:checks.every(c=>c.pass)};
save('p0/catalog.json',out);
console.log(JSON.stringify({pass:out.pass,checks:checks.length,failed:checks.filter(c=>!c.pass),m1,policyRows:op.policyRows[0],awaitingReview:op.admissionsAwaitingReview[0].n,deletionWorker:op.deletionWorker[0]&&{error_code:op.deletionWorker[0].error_code},verifications:op.verifications,auditRows:op.auditRows[0].n,auditRowsByKind:op.auditRowsByKind,operatorRole:op.operatorRole[0]},null,1));
if(!out.pass)process.exitCode=1;
