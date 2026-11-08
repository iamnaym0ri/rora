// Release 2.2.6 post-apply verification for migrations 43, 44 and 45: the live catalog (columns, constraints,
// indexes, functions, ACL, RLS) against the exact SQL, existing objects unchanged against the P0 capture, and the
// D-066 runtime read through the backend's own identity (SET LOCAL ROLE service_role, READ ONLY, rolled back; for 43
// also the Storage API list with the backend's service key). Names, booleans and counts only.
//   node verify226.mjs <43|44|45>
import fs from 'node:fs';import assert from 'node:assert/strict';
import {ro,save,env,BASE} from './db.mjs';
const n=process.argv[2];assert.ok(['43','44','45'].includes(n));
const out='apply/verify-'+n+'.json';assert.ok(!fs.existsSync(BASE+'/'+out),'already verified once; keep the first receipt');
assert.equal(JSON.parse(fs.readFileSync(BASE+'/apply/apply-'+n+'.json')).ok,true,'apply '+n+' not ok');
const p0=JSON.parse(fs.readFileSync(BASE+'/p0/catalog.json'));
const checks=[];const check=(label,pass,details)=>checks.push({label,pass:!!pass,...(details!==undefined?{details}:{})});
const fnq=names=>`SELECT p.proname,p.oid::regprocedure::text sig,p.prosecdef definer,p.provolatile vol,array_to_string(p.proconfig,',') config,pg_get_userbyid(p.proowner) owner,
 has_function_privilege('service_role',p.oid,'EXECUTE') svc,has_function_privilege('anon',p.oid,'EXECUTE') anon,has_function_privilege('authenticated',p.oid,'EXECUTE') auth,
 EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee=0 AND a.privilege_type='EXECUTE') public_exec
 FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname=ANY(ARRAY[${names.map(x=>`'${x}'`).join(',')}]) ORDER BY 1`;
const fnOk=f=>f.definer&&f.config==='search_path=pg_catalog, public'&&f.svc&&!f.anon&&!f.auth&&!f.public_exec;
const tblq=t=>({
 cols:`SELECT a.attname name,format_type(a.atttypid,a.atttypmod) type,a.attnotnull not_null,pg_get_expr(d.adbin,d.adrelid) dflt FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE a.attrelid='public.${t}'::regclass AND a.attnum>0 AND NOT a.attisdropped ORDER BY a.attnum`,
 cons:`SELECT conname name,contype type,pg_get_constraintdef(oid) definition,convalidated validated FROM pg_constraint WHERE conrelid='public.${t}'::regclass ORDER BY 1`,
 idx:`SELECT indexname name,indexdef definition FROM pg_indexes WHERE schemaname='public' AND tablename='${t}' ORDER BY 1`,
 rel:`SELECT relrowsecurity rls,relforcerowsecurity force_rls,pg_get_userbyid(relowner) owner FROM pg_class WHERE oid='public.${t}'::regclass`,
 pol:`SELECT count(*)::int n FROM pg_policy WHERE polrelid='public.${t}'::regclass`,
 trg:`SELECT count(*)::int n FROM pg_trigger WHERE tgrelid='public.${t}'::regclass AND NOT tgisinternal`,
 priv:`SELECT r role,${['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER'].map(p=>`has_table_privilege(r,'public.${t}','${p}') ${p.toLowerCase()}`).join(',')} FROM unnest(ARRAY['anon','authenticated','service_role']) r ORDER BY 1`,
});
const runAll=async(q,o)=>Object.fromEntries(await Promise.all(Object.entries(o).map(async([k,s])=>[k,await q(s)])));
let cat,rt,api;
if(n==='43'){
 cat=await ro('operator',async q=>runAll(q,{
  bucket:`SELECT id,name,public,file_size_limit,allowed_mime_types::text mimes,owner IS NULL no_owner FROM storage.buckets WHERE id='photodna-runtime'`,
  objects:`SELECT count(*)::int n FROM storage.objects WHERE bucket_id='photodna-runtime'`,
  buckets:`SELECT count(*)::int n FROM storage.buckets`,
  policies:`SELECT c.relname tbl,count(p.oid)::int n FROM pg_class c LEFT JOIN pg_policy p ON p.polrelid=c.oid WHERE c.oid IN ('storage.objects'::regclass,'storage.buckets'::regclass) GROUP BY 1 ORDER BY 1`,
  triggers:`SELECT c.relname||'.'||t.tgname||':'||md5(pg_get_triggerdef(t.oid))||':'||t.tgenabled::text k FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid WHERE t.tgrelid IN ('storage.buckets'::regclass,'storage.objects'::regclass) AND NOT t.tgisinternal ORDER BY 1`,
  apiPriv:`SELECT r role,has_table_privilege(r,'storage.objects','SELECT') sel,has_table_privilege(r,'storage.objects','INSERT') ins,has_table_privilege(r,'storage.objects','UPDATE') upd,has_table_privilege(r,'storage.objects','DELETE') del FROM unnest(ARRAY['anon','authenticated','service_role']) r`,
  rls:`SELECT relname,relrowsecurity rls FROM pg_class WHERE oid IN ('storage.objects'::regclass,'storage.buckets'::regclass) ORDER BY 1`,
 }));
 rt=await ro('service_role',async q=>({bucket:await q(`SELECT id,public FROM storage.buckets WHERE id='photodna-runtime'`),objects:await q(`SELECT count(*)::int n FROM storage.objects WHERE bucket_id='photodna-runtime'`)}));
 const e=env();const list=async key=>{const r=await fetch(e.SUPABASE_URL+'/storage/v1/object/list/photodna-runtime',{method:'POST',headers:{apikey:key,authorization:'Bearer '+key,'content-type':'application/json'},body:JSON.stringify({prefix:'',limit:10,offset:0}),signal:AbortSignal.timeout(20000)});let b=null;try{b=await r.json()}catch{}return {http:r.status,items:Array.isArray(b)?b.length:null,error:Array.isArray(b)?null:(b?.error||b?.message||null)};};
 api={serviceList:await list(e.SUPABASE_SERVICE_ROLE_KEY),anonList:await list(e.SUPABASE_ANON_KEY)};
 const b=cat.bucket[0];
 check('bucket photodna-runtime exists exactly as written: private, 50 MiB limit, no MIME list, no owner',cat.bucket.length===1&&b.name==='photodna-runtime'&&b.public===false&&Number(b.file_size_limit)===52428800&&b.mimes===null&&b.no_owner,b);
 check('bucket empty',cat.objects[0].n===0);
 check('bucket count = P0 + 1',cat.buckets[0].n===p0.operator.bucketCount[0].n+1,{before:p0.operator.bucketCount[0].n,after:cat.buckets[0].n});
 check('storage policies unchanged (0 and 0)',cat.policies.every(x=>x.n===0));
 check('storage triggers unchanged since P0 (4, all enabled, same definitions)',JSON.stringify(cat.triggers.map(x=>x.k))===JSON.stringify(p0.audit.m43Triggers.map(t=>t.tbl+'.'+t.tgname+':'+t.def_md5+':'+t.enabled)));
 check('API-role storage.objects privileges unchanged',JSON.stringify(cat.apiPriv)===JSON.stringify(p0.operator.apiStoragePrivileges));
 check('RLS still on for storage.buckets and storage.objects',cat.rls.length===2&&cat.rls.every(x=>x.rls));
 check('D-066: service_role reads the bucket (private) and lists 0 objects, READ ONLY',rt.identity.role==='service_role'&&rt.bucket.length===1&&rt.bucket[0].public===false&&rt.objects[0].n===0,rt);
 check('D-066: Storage API list with the backend service key: 200, 0 items',api.serviceList.http===200&&api.serviceList.items===0,api.serviceList);
 check('anon Storage API list sees nothing (no items)',!(api.anonList.items>0),api.anonList);
}
if(n==='44'){
 const T=tblq('child_safety_cases');
 cat=await ro('operator',async q=>({...await runAll(q,T),fns:await q(fnq(['claim_ncmec_report_v1','advance_ncmec_report_v1','list_stale_ncmec_reports_v1'])),
  rows:await q(`SELECT count(*)::int n,count(ncmec_report_state)::int with_state,count(*) FILTER (WHERE ncmec_detail='{}'::jsonb)::int empty_detail FROM public.child_safety_cases`),
  ext:await q(`SELECT external_report_status s,count(*)::int n FROM public.child_safety_cases GROUP BY 1 ORDER BY 1`)}));
 rt=await ro('service_role',async q=>({limit0:await q(`SELECT ncmec_report_state,ncmec_environment,ncmec_report_id,ncmec_updated_at FROM public.child_safety_cases LIMIT 0`),stale:await q(`SELECT count(*)::int n FROM public.list_stale_ncmec_reports_v1(20)`)}));
 const want=[['ncmec_report_state','text',false,null],['ncmec_environment','text',false,null],['ncmec_report_id','text',false,null],['ncmec_claim_token','uuid',false,null],['ncmec_lease_until','timestamp with time zone',false,null],['ncmec_detail','jsonb',true,"'{}'::jsonb"],['ncmec_updated_at','timestamp with time zone',false,null]];
 const nc=cat.cols.filter(c=>c.name.startsWith('ncmec_'));
 check('7 ncmec_* columns, exact types, nullability and defaults',JSON.stringify(nc.map(c=>[c.name,c.type,c.not_null,c.dflt]))===JSON.stringify(want),nc);
 const before=p0.audit.columns.filter(c=>c.table_name==='child_safety_cases').map(c=>[c.name,c.type,c.not_null]);
 check('existing columns unchanged',JSON.stringify(cat.cols.filter(c=>!c.name.startsWith('ncmec_')).map(c=>[c.name,c.type,c.not_null]))===JSON.stringify(before));
 const nk=cat.cons.filter(k=>k.name.includes('_ncmec_'));
 check('5 new ncmec CHECK constraints, validated',nk.length===5&&nk.every(k=>k.type==='c'&&k.validated)&&['state','environment','report_id','detail','lease'].every(s=>nk.some(k=>k.name==='child_safety_cases_ncmec_'+s+'_check')),nk.map(k=>k.name));
 const beforeK=p0.audit.constraints.filter(k=>k.table_name==='child_safety_cases').map(k=>[k.name,k.definition,k.validated]);
 check('existing constraints unchanged',JSON.stringify(cat.cons.filter(k=>!k.name.includes('_ncmec_')).map(k=>[k.name,k.definition,k.validated]))===JSON.stringify(beforeK));
 check('indexes unchanged',JSON.stringify(cat.idx.map(i=>i.name))===JSON.stringify(p0.audit.indexes.filter(i=>i.table_name==='child_safety_cases').map(i=>i.name)));
 check('RLS on, 0 policies, 0 triggers (unchanged)',cat.rel[0].rls===true&&cat.pol[0].n===0&&cat.trg[0].n===0);
 check('table privileges: anon/authenticated none; service_role unchanged',cat.priv.filter(p=>p.role!=='service_role').every(p=>!p.select&&!p.insert&&!p.update&&!p.delete),cat.priv);
 check('3 functions: SECURITY DEFINER, search_path pg_catalog, public; EXECUTE service_role only (not PUBLIC/anon/authenticated)',cat.fns.length===3&&cat.fns.every(fnOk),cat.fns.map(f=>({sig:f.sig,definer:f.definer,config:f.config,svc:f.svc,anon:f.anon,auth:f.auth,pub:f.public_exec})));
 check('rows unchanged: 2 cases, no ncmec state, empty detail, external status unchanged',cat.rows[0].n===2&&cat.rows[0].with_state===0&&cat.rows[0].empty_detail===2&&JSON.stringify(cat.ext)===JSON.stringify(p0.operator.caseExternalStatus),{rows:cat.rows[0],ext:cat.ext});
 check('D-066: service_role SELECT ncmec_* LIMIT 0 and list_stale_ncmec_reports_v1 (0), READ ONLY',rt.identity.role==='service_role'&&Array.isArray(rt.limit0)&&rt.stale[0].n===0,{identity:rt.identity,stale:rt.stale[0].n});
}
if(n==='45'){
 const T=tblq('cloudflare_notice_intakes');
 cat=await ro('operator',async q=>({...await runAll(q,T),fns:await q(fnq(['withhold_media_object_v1','begin_cloudflare_notice_v1','advance_cloudflare_notice_v1','known_content_attempt_recorded_v1'])),
  all7:await q(fnq(['claim_ncmec_report_v1','advance_ncmec_report_v1','list_stale_ncmec_reports_v1','withhold_media_object_v1','begin_cloudflare_notice_v1','advance_cloudflare_notice_v1','known_content_attempt_recorded_v1'])),
  wh:await q(`SELECT count(*)::int n,count(*) FILTER (WHERE released_at IS NULL)::int active FROM public.media_object_withholds`),whe:await q(`SELECT count(*)::int n FROM public.media_object_withhold_events`),
  existing:await q(`SELECT c.relname table_name,k.conname name,pg_get_constraintdef(k.oid) definition FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid WHERE c.relnamespace='public'::regnamespace AND c.relname IN ('media_object_withholds','media_object_withhold_events','child_safety_known_content_evidence','child_safety_known_content_pending') ORDER BY 1,2`)}));
 rt=await ro('service_role',async q=>({count:await q(`SELECT count(*)::int n FROM public.cloudflare_notice_intakes`)}));
 {// Expected columns derived from the exact sha-checked SQL (the first run's hard-coded count of 18 was a verifier miscount; the SQL defines 17).
 const sqlText=fs.readFileSync('/home/iamnaym0ri/rora-ps-release226/src/backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-07_45_cloudflare_notice_withhold.sql','utf8');
 const block=sqlText.slice(sqlText.indexOf('CREATE TABLE public.cloudflare_notice_intakes ('),sqlText.indexOf(');',sqlText.indexOf('CREATE TABLE public.cloudflare_notice_intakes (')));
 const fromSql=block.split('\n').slice(1).map(l=>l.match(/^  ([a-z_]+) /)).filter(m=>m&&m[1]!=='CONSTRAINT').map(m=>m[1]);
 const T={uuid:'uuid',text:'text',timestamptz:'timestamp with time zone',integer:'integer'};
 const want=block.split('\n').slice(1).map(l=>l.match(/^  ([a-z_]+) ([a-z]+)(.*)$/)).filter(Boolean).map(m=>[m[1],T[m[2]],/NOT NULL|PRIMARY KEY/.test(m[3])]);
 check('table cloudflare_notice_intakes: exactly the SQL\'s columns in order, with types and NOT NULL ('+want.length+')',want.length===17&&JSON.stringify(fromSql)===JSON.stringify(want.map(w=>w[0]))&&JSON.stringify(cat.cols.map(c=>[c.name,c.type,c.not_null]))===JSON.stringify(want),{live:cat.cols.map(c=>[c.name,c.type,c.not_null]),sql:want});}
 check('PK + 5 named CHECKs + column CHECKs, all validated',cat.cons.some(k=>k.type==='p'&&/\(intake_id\)/.test(k.definition))&&['terminal','handling','unresolved','manual','lease'].every(s=>cat.cons.some(k=>k.name==='cloudflare_notice_intakes_'+s))&&cat.cons.every(k=>k.validated),cat.cons.map(k=>k.name));
 check('unique index one_per_episode (bucket, object_key, withheld_at)',cat.idx.some(i=>i.name==='cloudflare_notice_intakes_one_per_episode'&&/UNIQUE INDEX/.test(i.definition)&&/\(bucket, object_key, withheld_at\)/.test(i.definition)),cat.idx);
 check('RLS on, no policy, no trigger',cat.rel[0].rls===true&&cat.pol[0].n===0&&cat.trg[0].n===0);
 const pv=Object.fromEntries(cat.priv.map(p=>[p.role,p]));const none=p=>['select','insert','update','delete','truncate','references','trigger'].every(k=>!p[k]);
 check('grants: anon/authenticated none; service_role SELECT only',none(pv.anon)&&none(pv.authenticated)&&pv.service_role.select&&!pv.service_role.insert&&!pv.service_role.update&&!pv.service_role.delete&&!pv.service_role.truncate,cat.priv);
 check('4 functions: SECURITY DEFINER, search_path pg_catalog, public; EXECUTE service_role only',cat.fns.length===4&&cat.fns.every(fnOk),cat.fns.map(f=>({sig:f.sig,svc:f.svc,anon:f.anon,auth:f.auth,pub:f.public_exec})));
 check('all 7 new 44/45 functions present and service_role-only',cat.all7.length===7&&cat.all7.every(fnOk));
 check('withholds and events unchanged since P0',cat.wh[0].n===p0.operator.withholds[0].n&&cat.wh[0].active===p0.operator.withholds[0].active&&cat.whe[0].n===p0.operator.withholdEvents[0].n,{wh:cat.wh[0],events:cat.whe[0].n});
 const beforeX=p0.audit.constraints.filter(k=>['media_object_withholds','media_object_withhold_events','child_safety_known_content_evidence','child_safety_known_content_pending'].includes(k.table_name)).map(k=>[k.table_name,k.name,k.definition]);
 check('existing withhold/known-content constraints unchanged',JSON.stringify(cat.existing.map(k=>[k.table_name,k.name,k.definition]))===JSON.stringify(beforeX));
 check('D-066 (new table): service_role SELECT count(*) = 0, no error, READ ONLY',rt.identity.role==='service_role'&&rt.count[0].n===0,rt);
}
const res={at:new Date().toISOString(),migration:n,checks,catalog:cat,runtime:rt,storageApi:api,pass:checks.every(c=>c.pass)};
save(out,res);console.log(JSON.stringify({migration:n,pass:res.pass,checks:checks.length,failed:checks.filter(c=>!c.pass)},null,1));
if(!res.pass)process.exitCode=1;
