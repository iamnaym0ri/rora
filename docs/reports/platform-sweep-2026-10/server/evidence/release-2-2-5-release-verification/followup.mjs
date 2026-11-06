// Bounded follow-up: use live catalog names; never change role or authorization.
import fs from 'node:fs';
import {withReadOnly} from '../catalog/ro-client.mjs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE='1';
const queries=[],results=[];
const raw=await withReadOnly(async q=>{
 const ask=async(label,sql,params=[])=>{queries.push({label,sql,params});const r=await q(label,sql,params);results.push(r.ok?{label,ok:true,rows:r.rows}:{label,ok:false,code:r.code});};
 await ask('calls59-60 corrected column','SELECT id,status,end_reason,count(*)::int rows,bool_and(ended_at IS NOT NULL) ended,bool_and(provider_closed_at IS NOT NULL) provider_closed,floor(extract(epoch FROM max(ended_at)-min(created_at)))::int duration_seconds FROM public.call_sessions WHERE id=ANY($1::bigint[]) GROUP BY id,status,end_reason ORDER BY id',[[59,60]]);
 await ask('call test window created',"SELECT sweep_audit.row_count('public.call_sessions','created_at','2026-11-06T19:27:00Z') count");
 await ask('webhook total',"SELECT sweep_audit.row_count('public.call_webhook_events') count");
 await ask('text receipt uniqueness',"SELECT conname,contype,convalidated,pg_get_constraintdef(oid) definition FROM pg_constraint WHERE conrelid='public.verse_text_post_operations'::regclass AND contype='p'");
 await ask('verification completed reviewed',"SELECT sweep_audit.row_count('public.account_deletion_verifications','verified_at','-infinity') count");
 await ask('provider GIF no slower assessment',"SELECT count(*)::int released_provider_only,count(*) FILTER (WHERE required_context ? 'suitability.image')::int requiring_l2 FROM public.media_admissions WHERE created_at>='2026-11-06T16:56:22Z' AND required_context ? 'known_content.provider_gif'");
 await ask('deletion due',"SELECT count(*)::int due FROM public.account_deletion_requests WHERE status <> 'purged' AND purge_after<=now()");
 await ask('recheck mode',"SELECT mode FROM public.media_recheck_control");
 return {};
});
const out={at:new Date().toISOString(),identity:raw.sessionRole,readOnly:raw.readOnly,queries,results,notes:['Initial call started_at and webhook claimed_at names were incorrect in the read harness; no such schema change was inferred. Corrected call query uses created_at. Direct table reads remain refused; no fallback.']};
fs.writeFileSync(new URL('followup.json',import.meta.url),JSON.stringify(out,null,2)+'\n');process.stdout.write(JSON.stringify(out)+'\n');
