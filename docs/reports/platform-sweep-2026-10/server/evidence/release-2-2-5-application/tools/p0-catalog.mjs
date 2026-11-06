// Re-run each pinned migration's prerequisite reads, in one rolled-back READ ONLY snapshot.
import fs from 'node:fs';
import crypto from 'node:crypto';
import {BASE,ro} from './db.mjs';
const evidence='/home/iamnaym0ri/rora-ps-release225/src/docs/reports/platform-sweep-2026-10/server/evidence';
const groups={31:'provider-gif',32:'gif-delivery',33:'gif-mixed',34:'hub-gif-stage',35:'hub-gif-delivery',36:'counts',37:'image-save',38:'call-lifecycle',39:'call-review',40:'text-receipt'};
const hash=v=>crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const queries=[];
for(const [number,suffix] of Object.entries(groups)) {
 const old=JSON.parse(fs.readFileSync(`${evidence}/release-2-2-5-${suffix}/catalog.json`));
 if(old.queries)for(const [label,sql] of Object.entries(old.queries))queries.push({number:Number(number),label,sql,expected:old.result[label].rows});
 else for(const q of old.result)queries.push({number:Number(number),label:q.label,sql:q.sql,expected:q.rows});
}
if(queries.some(q=>!/^\s*(SELECT|WITH)\b/i.test(q.sql)))throw Error('Non-read catalog query refused');
const extra={
 tables:`SELECT c.relname name,pg_get_userbyid(c.relowner) owner,c.relrowsecurity rls,c.relforcerowsecurity force_rls,c.relacl::text acl,pg_total_relation_size(c.oid)::text total_bytes FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=ANY($1) ORDER BY 1`,
 locks:`SELECT c.relname name,l.mode,l.granted,count(*)::int count FROM pg_locks l JOIN pg_class c ON c.oid=l.relation JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=ANY($1) AND l.pid<>pg_backend_pid() GROUP BY 1,2,3 ORDER BY 1,2,3`,
 additions:`SELECT c.relname table_name,a.attname name FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND NOT a.attisdropped AND ((c.relname='channel_hub_attachment_stages' AND a.attname='provider_gif') OR (c.relname='verses' AND a.attname IN ('allow_image_save','content_policy_revision')) OR (c.relname='call_sessions' AND a.attname IN ('lifecycle_version','ringing_until','unanswered_until','answered_at','end_reason','create_operation_id','provider_closed_at','provider_cleanup_attempted_at')) OR (c.relname='call_webhook_events' AND a.attname='next_attempt_at')) ORDER BY 1,2`,
 newTables:`SELECT c.relname name FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('provider_gif_clearances','verse_text_post_operations') ORDER BY 1`,
 prerequisites:`SELECT to_regclass('public.media_upload_stages') IS NOT NULL stages,to_regclass('public.known_content_clearances') IS NOT NULL known_clearances,to_regprocedure('public.known_content_prior_match_v1(text)') IS NOT NULL known_match,to_regprocedure('public.media_account_unavailable_v1(bigint)') IS NOT NULL account_guard`,
 functionPreimages:`SELECT p.oid::regprocedure::text signature,md5(pg_get_functiondef(p.oid)) md5,pg_get_userbyid(p.proowner) owner,p.prosecdef definer,p.proconfig config,p.proacl::text acl FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=ANY($1) ORDER BY 1`
};
const tables=['main_messages','dm_messages','verse_chat_messages','media_admissions','media_upload_stages','moderation_media_jobs','channel_hub_send_receipts','channel_hub_message_attachments','channel_hub_attachment_stages','verses','call_sessions','call_webhook_events','rora_posts','rora'];
const expectedHashes={
 'media_safety_release_v1(uuid,text,jsonb)':'0d0b3347e46a7ed32af459abf49874a3',
 'media_safety_admission_record_v1()':'c474aaca98b24442e98c9225cabf936d',
 'commit_staged_verse_dm_v1(bigint,uuid,text,jsonb,jsonb,jsonb)':'b003537c309b596d2ecc85527abf76b0',
 'media_safety_apply_automated_decision_v1(bigint,text,integer,uuid,text,uuid,jsonb)':'d1dbb3a6b8e85b31aa82f01fb7d25b6b',
 'media_safety_assessment_releasable_v1(media_admissions)':'a3b72826c2862708cc4f92c8fd214900',
 'allocate_channel_hub_attachment_stage(uuid,bigint,bigint,bigint,bigint,bigint,uuid,smallint,text,text,text,text,text,bigint,text)':'336032409f667f9033d2ce626d9cb4ca',
 'apply_channel_hub_message_send(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid,uuid,uuid,text)':'88ce99fc3ccbbd42d1ea760b4dceb374',
 'apply_channel_hub_message_send_v2(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid,uuid[],uuid,text)':'cd0b55f5314d0589a9e3e8455132d9c5'
};
const result=await ro('audit',async q=>{
 const results=[];
 for(const spec of queries){const actual=await q(spec.sql);results.push({...spec,actual,pass:JSON.stringify(actual)===JSON.stringify(spec.expected),expectedHash:hash(spec.expected),actualHash:hash(actual)});}
 const facts={};for(const [label,sql] of Object.entries(extra))facts[label]=await q(sql,['tables','locks'].includes(label)?[tables]:label==='functionPreimages'?[Object.keys(expectedHashes).map(x=>x.split('(')[0])]:[]);
 return {results,facts};
});
const checks=result.results.map(x=>({migration:x.number,label:x.label,rows:x.actual.length,pass:x.pass}));
checks.push({label:'new columns absent',pass:result.facts.additions.length===0},{label:'new tables absent',pass:result.facts.newTables.length===0},{label:'31 prerequisites',pass:Object.values(result.facts.prerequisites[0]).every(x=>x===true)});
for(const [signature,expected] of Object.entries(expectedHashes))checks.push({label:'guard '+signature,pass:result.facts.functionPreimages.find(x=>x.signature.replace(/^public\./,'')===signature)?.md5===expected});
const out={at:new Date().toISOString(),...result,extraQueries:extra,tables,checks,pass:checks.every(x=>x.pass)};
fs.writeFileSync(BASE+'/p0/catalog.json',JSON.stringify(out,null,2)+'\n');
console.log(JSON.stringify({at:out.at,identity:out.identity,pass:out.pass,checks,locks:out.facts.locks}));
if(!out.pass)process.exitCode=1;
