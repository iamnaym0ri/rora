// Remaining aggregate reversal/queue observations; no individual rows or values.
import fs from 'node:fs';
import {withReadOnly} from '../catalog/ro-client.mjs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE='1';
const since='2026-11-03T01:04:00Z'; // before either phone's first upload
const queries=[];
const out=await withReadOnly(async q=>{
 const r={};
 for(const [label,table,col,time] of [
  ['posts_remaining','rora_posts','created_at',since],['messages_remaining','verse_chat_messages','created_at',since],
  ['owned_created','owned_media_objects','created_at',since],['owned_deleted','owned_media_objects','deleted_at',since],
  ['screening_created','media_screening_results','created_at',since],['screening_completed','media_screening_results','completed_at',since],
 ]){const sql='SELECT sweep_audit.row_count($1::regclass,$2::name,$3::timestamptz) AS n',params=[`public.${table}`,col,time];queries.push({label,sql,params});r[label]=await q(label,sql,params);}
 for(const [label,table,col] of [['reports','content_reports','status'],['child_safety','child_safety_cases','state'],['takedowns','takedown_requests','status'],['parent_links','parent_links','state'],['account_deletion','account_deletion_requests','status'],['subject_states','moderation_subject_state','decision_state']]){
  const sql='SELECT value,row_count FROM sweep_audit.value_counts($1::regclass,$2::name)',params=[`public.${table}`,col];queries.push({label,sql,params});r[label]=await q(label,sql,params);
 }
 return r;
});
out.queries=queries;out.since=since;fs.writeFileSync(new URL('reversal-counts.json',import.meta.url),JSON.stringify(out,null,2)+'\n');
process.stdout.write(JSON.stringify(out,null,2)+'\n');
