// Count-only reconciliation. One audit-role READ ONLY snapshot; no privileged fallback.
import fs from 'node:fs';
import {withReadOnly} from '../catalog/ro-client.mjs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE='1';
const since='2026-11-03T00:28:30Z'; // operator receipt: API SUCCESS
const windows={ios_room:['01:10:30','01:10:50'],ios_post:['01:15:05','01:15:30'],android_room:['01:19:35','01:20:00'],android_post:['01:24:50','01:25:15'],android_discard:['02:28:35','02:29:00']};
const queries=[];
const out=await withReadOnly(async q=>{
 const r={};
 const run=async(label,sql,params=[])=>{queries.push({label,sql,params});return q(label,sql,params);};
 const count=(label,table,col=null,time=null)=>run(label,'SELECT sweep_audit.row_count($1::regclass,$2::name,$3::timestamptz) AS n',[`public.${table}`,col,time]);
 const states=(label,table,col,timeCol=null,time=null)=>run(label,'SELECT value,row_count FROM sweep_audit.value_counts($1::regclass,$2::name,$3::name,$4::timestamptz)',[`public.${table}`,col,timeCol,time]);
 r.stages_all=await states('stages_all','media_upload_stages','status');
 r.stages_since_deploy=await states('stages_since_deploy','media_upload_stages','status','created_at',since);
 r.stages_not_expired=await run('stages_not_expired',"SELECT value,row_count FROM sweep_audit.value_counts('public.media_upload_stages','status','expires_at',transaction_timestamp())");
 r.windows={};
 for(const [label,[a,b]] of Object.entries(windows)) {
  const lower=await states(`${label}_from`,'media_upload_stages','status','created_at',`2026-11-03T${a}Z`);
  const upper=await states(`${label}_until`,'media_upload_stages','status','created_at',`2026-11-03T${b}Z`);
  const delta={};for(const row of lower.rows||[])delta[row.value]=Number(row.row_count);for(const row of upper.rows||[])delta[row.value]=(delta[row.value]||0)-Number(row.row_count);
  r.windows[label]={interval:[a,b],lower,upper,statusCounts:delta,identity:'temporal aggregate only; not a query by operation ID'};
 }
 for(const [label,table,col] of [['admissions','media_admissions','state'],['admission_reasons','media_admissions','hold_reason'],['moderation_jobs','moderation_media_jobs','status'],['worker_errors','essential_worker_state','error_code'],['held_texts','held_texts','state']])r[label]=await states(label,table,col);
 r.admissions_since_deploy=await states('admissions_since_deploy','media_admissions','state','admitted_at',since);
 r.moderation_since_deploy=await states('moderation_since_deploy','moderation_media_jobs','status','created_at',since);
 for(const [label,table,col,time] of [
  ['removal_total','media_removal_steps'],['removal_completed','media_removal_steps','completed_at','-infinity'],
  ['withholds_total','media_object_withholds'],['withholds_released','media_object_withholds','released_at','-infinity'],
  ['consumers_total','composer_stage_consumers'],['consumers_since_deploy','composer_stage_consumers','consumed_at',since],
  ['prescreens_total','media_prescreen_jobs'],['prescreens_finished','media_prescreen_jobs','finished_at','-infinity'],
  ['prescreens_since_deploy','media_prescreen_jobs','created_at',since],['prescreens_finished_since_deploy','media_prescreen_jobs','finished_at',since],
  ['resources_total','verse_resources'],['resources_deleted','verse_resources','deleted_at','-infinity'],['resources_created_since_deploy','verse_resources','created_at',since],
 ])r[label]=await count(label,table,col,time);
 r.stage_expiry_default=await run('stage_expiry_default',"SELECT pg_get_expr(d.adbin,d.adrelid) expression FROM pg_attrdef d JOIN pg_attribute a ON a.attrelid=d.adrelid AND a.attnum=d.adnum WHERE d.adrelid='public.media_upload_stages'::regclass AND a.attname='expires_at'");
 return r;
});
out.queries=queries;out.since=since;
const val=k=>Number(out.result[k]?.rows?.[0]?.n);
out.derived={openRemovalSteps:val('removal_total')-val('removal_completed'),activeWithholds:val('withholds_total')-val('withholds_released'),unfinishedPrescreens:val('prescreens_total')-val('prescreens_finished')};
out.derived.expiredStagesByStatus={};
for(const row of out.result.stages_all.rows||[])out.derived.expiredStagesByStatus[row.value]=Number(row.row_count);
for(const row of out.result.stages_not_expired.rows||[])out.derived.expiredStagesByStatus[row.value]=(out.derived.expiredStagesByStatus[row.value]||0)-Number(row.row_count);
fs.writeFileSync(new URL('counts.json',import.meta.url),JSON.stringify(out,null,2)+'\n');
process.stdout.write(JSON.stringify({startedAt:out.startedAt,readOnly:out.readOnly,role:out.sessionRole,result:out.result,derived:out.derived},null,2)+'\n');
