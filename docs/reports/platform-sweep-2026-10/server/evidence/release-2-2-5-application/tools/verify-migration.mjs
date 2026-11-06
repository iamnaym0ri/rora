import fs from 'node:fs';
import crypto from 'node:crypto';
import {BASE,ro,source,definitions,patches,snapshot,save,sha} from './migration-common.mjs';
const n=Number(process.argv[2]);source(n);
const prior=JSON.parse(fs.readFileSync(BASE+(n===31?'/p0/schema-before.json':`/apply/verify-${n-1}.json`)));
const before=n===31?prior:prior.catalog;
const checks=[];const check=(name,pass)=>checks.push({name,pass:Boolean(pass)});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const result=await ro('audit',async q=>({catalog:await snapshot(q)}));
const cat=result.catalog;
for(const group of ['relations','columns','constraints','indexes','policies','triggers']){
 const afterSet=new Set(cat[group].map(x=>JSON.stringify(x)));
 check('existing '+group+' preserved',before[group].every(x=>afterSet.has(JSON.stringify(x))));
}
const added={};for(const group of ['relations','columns','constraints','indexes','policies','triggers']){
 const oldSet=new Set(before[group].map(x=>JSON.stringify(x)));added[group]=cat[group].filter(x=>!oldSet.has(JSON.stringify(x)));
}
check('no new policies or triggers',added.policies.length===0&&added.triggers.length===0);
const newTables={31:'provider_gif_clearances',40:'verse_text_post_operations',41:'account_deletion_verifications'};
const newTable=newTables[n];
check('exact added tables',same(added.relations.map(x=>x.name),newTable?[newTable]:[]));
if(newTable){const t=added.relations[0];check('new table private RLS and owner',t?.rls===true&&t.force_rls===false&&t.owner==='postgres');}
const changedTables={31:['provider_gif_clearances'],34:['channel_hub_attachment_stages'],37:['verses'],38:['call_sessions'],39:['call_webhook_events'],40:['verse_text_post_operations'],41:['account_deletion_verifications']};
check('added columns scoped',added.columns.every(x=>(changedTables[n]||[]).includes(x.table_name)));
const specs={
31:[['stage_id','uuid',true],['owner_user_id','bigint',true],['provider','text',true],['provider_id','text',true],['source_sha256','text',true],['sha256','text',true],['mime_type','text',true],['size_bytes','bigint',true],['matchers','text',true],['cleared_at','timestamp with time zone',true],['expires_at','timestamp with time zone',true],['recorded_at','timestamp with time zone',true,'clock_timestamp()']],
34:[['provider_gif','jsonb',false]],37:[['allow_image_save','boolean',true,'true'],['content_policy_revision','bigint',true,'0']],
38:[['lifecycle_version','smallint',false],...['ringing_until','unanswered_until','answered_at'].map(x=>[x,'timestamp with time zone',false]),['end_reason','text',false],['create_operation_id','uuid',false],...['provider_closed_at','provider_cleanup_attempted_at'].map(x=>[x,'timestamp with time zone',false])],
39:[['next_attempt_at','timestamp with time zone',false]],
40:[['user_id','bigint',true],['operation_id','uuid',true],['persona_id','bigint',true],['verse_type','text',true],['verse_id','text',false],['request_hash','text',true],['state','text',true],['post_id','bigint',false],['created_at','timestamp with time zone',true,'clock_timestamp()']],
41:[['request_id','bigint',true],['completed_at','timestamp with time zone',false],['inventory','jsonb',true,"'{}'::jsonb"],['state','text',true,"'pending'::text"],['copy_findings','jsonb',true,"'{}'::jsonb"],['revision','bigint',true,'1'],['verified_by','uuid',false],['verified_at','timestamp with time zone',false],['alerted_at','timestamp with time zone',false]]
};
check('exact added column types/nullability/defaults',same(added.columns.map(x=>[x.name,x.type,x.not_null,x.default_sql]),(specs[n]||[]).map(([name,type,notnull,def=null])=>[name,type,notnull,def])));
const constraintCounts={31:11,37:1,40:8,41:8};check('exact constraint count and validated',added.constraints.length===(constraintCounts[n]||0)&&added.constraints.every(x=>x.validated));
const indexes={31:['provider_gif_clearances_expiry','provider_gif_clearances_pkey'],38:['call_cleanup_due_v2','call_create_sub_operation_v2','call_create_user_operation_v2','call_history_v2','call_unanswered_due_v2'],39:['call_webhooks_pending_v2'],40:['verse_text_post_operations_pkey'],41:['account_deletion_verifications_pending','account_deletion_verifications_pkey']};
check('exact added indexes',same(added.indexes.map(x=>x.name).sort(),(indexes[n]||[]).sort()));
if(newTable){check('new table constraints typed',added.constraints.filter(x=>x.type==='p').length===1&&added.constraints.filter(x=>x.type==='f').length===(n===40?1:2));}
if(n===37)check('revision bounds',added.constraints[0]?.definition.includes('9007199254740991')&&added.constraints[0]?.definition.includes('>= 0'));
const affected=new Set([...definitions(n).map(x=>x.name),...patches(n).map(x=>x.signature.replace('public.','').split('(')[0])]);
check('unaffected functions unchanged',before.functions.filter(x=>!affected.has(x.name)).every(x=>cat.functions.some(y=>same(x,y))));
for(const p of patches(n)){
 const f=cat.functions.find(x=>x.signature===p.signature.replaceAll('public.',''));const old=before.functions.find(x=>x.signature===f?.signature)||JSON.parse(fs.readFileSync(BASE+'/p0/catalog.json')).facts.functionPreimages.find(x=>x.signature===f?.signature);
 check('patched hash '+p.signature,f?.md5===p.md5);
 check('patched ACL/config preserved '+p.signature,old&&['owner','definer','config','acl'].every(k=>same(old[k],f[k])));
}
for(const d of definitions(n)){
 const matches=cat.functions.filter(x=>x.name===d.name&&x.body===d.body);check('exact function body '+d.name,matches.length===1);
 const f=matches[0];if(!f)continue;
 check('function owner/security '+d.name,f.owner==='postgres'&&f.definer===/SECURITY DEFINER/i.test(d.header));
 const path=/SET search_path\s*(?:TO|=)\s*([^\n]*?)(?= SET |$)/im.exec(d.header)?.[1]?.replaceAll("'",'').replaceAll(' ','').trim();
 check('function fixed path '+d.name,f.config?.some(x=>x.replaceAll(' ','')==='search_path='+path));
 check('function client ACL '+d.name,!f.anon&&!f.authenticated&&!(f.acl||'').match(/(?:^\{|,)=/));
 const old=before.functions.find(x=>x.signature===f.signature);
 for(const role of ['service_role','rora_media_worker']){
  const grants=[...source(n).matchAll(/GRANT EXECUTE ON FUNCTION ([\s\S]*?) TO ([\s\S]*?);/g)];
  const revokes=[...source(n).matchAll(/REVOKE ALL ON FUNCTION ([\s\S]*?) FROM ([\s\S]*?);/g)];
  let expected=old?.[role]||false;
  if(revokes.some(m=>m[1].includes('public.'+d.name+'(')&&m[2].split(',').map(x=>x.trim()).includes(role)))expected=false;
  if(grants.some(m=>m[1].includes('public.'+d.name+'(')&&m[2].split(',').map(x=>x.trim()).includes(role)))expected=true;
  check('function '+role+' ACL '+d.name,f[role]===expected);
 }
}
let grants;
if(newTable){grants=await ro('audit',async q=>({rows:await q(`SELECT role,privilege,has_table_privilege(role,$1,privilege) allowed FROM unnest(ARRAY['anon','authenticated','service_role']) role CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) privilege ORDER BY 1,2`,['public.'+newTable])}));
 const expected=n===31?[]:n===40?['SELECT','DELETE']:['SELECT','UPDATE','DELETE'];check('new table exact privileges',grants.rows.every(x=>x.allowed===(x.role==='service_role'&&expected.includes(x.privilege))));}
const absent=crypto.randomUUID();
const queries={
31:[['provider proof absent','SELECT public.provider_gif_clearance_v1($1,50,$2,$3) allowed',[absent,'a'.repeat(64),'v1:arachnid_shield'],r=>r[0].allowed===false]],
32:[['provider-only absent','SELECT public.media_safety_provider_gif_only_v1(NULL::public.media_admissions) allowed',[],r=>r[0].allowed===false]],
33:[['provider objects absent','SELECT public.media_safety_provider_objects_v1($1,$2) objects',[absent,'release225-nonexistent'],r=>same(r[0].objects,[])]],
34:[['hub stage absent','SELECT public.read_hub_provider_gif_stage_v1(50,293,164,225,378,$1,0::smallint,$2) stage',[absent,'a'.repeat(64)],r=>r[0].stage===null]],
35:[['stage/receipt counts','SELECT (SELECT count(*)::int FROM public.channel_hub_attachment_stages) stages,(SELECT count(*)::int FROM public.channel_hub_send_receipts) receipts',[],r=>r.length===1]],
36:[['post counts absent','SELECT * FROM public.post_counts_for_reader_v1(50,ARRAY[9007199254740990]::bigint[])',[],r=>r.length===0]],
37:[['content policy columns','SELECT allow_image_save,content_policy_revision FROM public.verses LIMIT 0',[],r=>r.length===0]],
38:[['call columns','SELECT lifecycle_version,ringing_until,unanswered_until,answered_at,end_reason,create_operation_id,provider_closed_at,provider_cleanup_attempted_at FROM public.call_sessions LIMIT 0',[],r=>r.length===0]],
39:[['webhook column','SELECT next_attempt_at FROM public.call_webhook_events LIMIT 0',[],r=>r.length===0]],
40:[['D-066 text receipts','SELECT count(*)::int count FROM public.verse_text_post_operations',[],r=>r.length===1]],
41:[['D-066 deletion verifications','SELECT count(*)::int count FROM public.account_deletion_verifications',[],r=>r.length===1]]
};
if(n===33){
 const publicReaders=['media_safety_provider_objects_v1','media_safety_provider_result_valid_v1','media_safety_provider_required_v1'];
 const privateHelpers=['media_safety_provider_object_v1','media_safety_object_identity_v1'];
 for(const name of publicReaders){const f=cat.functions.find(x=>x.name===name);check('coordinator worker reader '+name,f?.rora_media_worker===true&&f.anon===false&&f.authenticated===false);}
 for(const name of privateHelpers){const f=cat.functions.find(x=>x.name===name);check('coordinator private helper '+name,f?.rora_media_worker===false&&f.anon===false&&f.authenticated===false);}
}
const runtime=[];
if(checks.every(x=>x.pass)){
 // Coordinator-approved Release 2 precedent: worker ACL now, its runtime after deploy.
 for(const role of ['service_role']){
  try{runtime.push(await ro(role,async q=>{const reads=[];for(const [name,sql,args,accept] of queries[n]){const rows=await q(sql,args);reads.push({name,sql,rows,pass:accept(rows)});}return {reads};}));}catch(e){runtime.push({role,errorCode:e.code||e.name,errorMessage:/^[a-z_ ]+$/i.test(e.message)?e.message:'runtime_read_refused',pass:false});}
 }
}
const out={at:new Date().toISOString(),number:n,...(n===33?{proofMethod:'Coordinator-approved Release 2 migration20 precedent: worker catalog ACL plus service_role runtime; worker health/heartbeat and permission-error logs after deploy',workerPostDeployProofPending:true}:{}),sourceSha256:sha(source(n)),identity:result.identity,catalog:cat,added,grants,checks,runtime,pass:checks.every(x=>x.pass)&&runtime.length>0&&runtime.every(x=>x.reads?.every(r=>r.pass))};
save(`apply/verify-${n}.json`,out);
console.log(JSON.stringify({at:out.at,number:n,pass:out.pass,checks:checks.length,failed:checks.filter(x=>!x.pass),added: Object.fromEntries(Object.entries(added).map(([k,v])=>[k,v.length])),runtime}));if(!out.pass)process.exitCode=1;
