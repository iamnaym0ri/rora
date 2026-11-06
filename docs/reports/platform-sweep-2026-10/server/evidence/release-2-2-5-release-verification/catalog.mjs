import fs from 'node:fs';
import {withReadOnly} from '../catalog/ro-client.mjs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE='1';
const queries=[], results=[];
const tables=['call_sessions','call_webhook_events','provider_gif_clearances','media_admissions','media_upload_stages','moderation_media_jobs','media_object_withholds','verse_text_post_operations','account_deletion_requests','account_deletion_verifications','verses','essential_worker_state'];
const raw=await withReadOnly(async q=>{
 const ask=async(label,sql,params=[])=>{queries.push({label,sql,params});const r=await q(label,sql,params);const safe=r.ok?{label,ok:true,rows:r.rows}:{label,ok:false,code:r.code};results.push(safe);return safe;};
 await ask('columns',"SELECT c.relname table_name,a.attname column_name,format_type(a.atttypid,a.atttypmod) type FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid WHERE c.relnamespace='public'::regnamespace AND c.relname=ANY($1) AND a.attnum>0 AND NOT a.attisdropped ORDER BY 1,a.attnum",[tables]);
 await ask('audit direct read privileges',"SELECT name,has_table_privilege(current_user,'public.'||name,'SELECT') allowed FROM unnest($1::text[]) name ORDER BY 1",[tables]);
 await ask('calls59-60 terminal',"SELECT id,status,end_reason, count(*)::int rows, bool_and(ended_at IS NOT NULL) ended, bool_and(provider_closed_at IS NOT NULL) provider_closed, floor(extract(epoch FROM max(ended_at)-min(started_at)))::int duration_seconds FROM public.call_sessions WHERE id=ANY($1::bigint[]) GROUP BY id,status,end_reason ORDER BY id",[[59,60]]);
 await ask('webhook retries',"SELECT count(*) FILTER(WHERE NOT processed)::int pending,count(*) FILTER(WHERE NOT processed AND claimed_at IS NOT NULL)::int claimed FROM public.call_webhook_events");
 for(const [table,col] of [['provider_gif_clearances','cleared_at'],['media_admissions','released_at'],['media_upload_stages','created_at'],['verse_text_post_operations','created_at'],['call_sessions','started_at'],['call_sessions','ended_at'],['call_sessions','answered_at'],['call_sessions','provider_closed_at'],['account_deletion_verifications','completed_at'],['account_deletion_verifications','alerted_at']]){
  const since=table==='call_sessions'?'2026-11-06T19:27:00Z':table==='account_deletion_verifications'?'-infinity':'2026-11-06T16:56:22Z';
  await ask(table+' since '+col,'SELECT sweep_audit.row_count($1::regclass,$2::name,$3::timestamptz) count',[`public.${table}`,col,since]);
 }
 for(const [table,col] of [['call_webhook_events','processed'],['media_admissions','state'],['media_admissions','hold_reason'],['media_upload_stages','status'],['moderation_media_jobs','status'],['account_deletion_requests','status'],['essential_worker_state','error_code'],['verses','allow_image_save']])await ask(table+' '+col,'SELECT value,row_count FROM sweep_audit.value_counts($1::regclass,$2::name)',[`public.${table}`,col]);
 for(const table of ['media_object_withholds','provider_gif_clearances','verse_text_post_operations','account_deletion_verifications','media_recheck_control'])await ask(table+' total','SELECT sweep_audit.row_count($1::regclass) count',[`public.${table}`]);
 await ask('text receipt duplicate keys',"SELECT count(*)::int duplicate_groups FROM (SELECT user_id,operation_id FROM public.verse_text_post_operations GROUP BY user_id,operation_id HAVING count(*)>1) x");
 await ask('phone posts removed',"SELECT count(*)::int retained FROM public.rora_posts WHERE id IN (3515,3516,3517)");
 await ask('phone messages removed',"SELECT count(*)::int retained FROM public.main_messages WHERE id IN (356,357,358)");
 return {};
});
const out={at:new Date().toISOString(),identity:raw.sessionRole,readOnly:raw.readOnly,transaction:'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; per-query savepoints; ROLLBACK',queries,results};
fs.writeFileSync(new URL('catalog.json',import.meta.url),JSON.stringify(out,null,2)+'\n');
process.stdout.write(JSON.stringify({identity:out.identity,readOnly:out.readOnly,results:results.filter(x=>x.label!=='columns')})+'\n');
