// Dedicated audit identity only. Catalog/aggregate reads, one READ ONLY transaction, rolled back.
import fs from 'node:fs';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {withReadOnly} from '../catalog/ro-client.mjs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE='1';
const QUERIES={
 relations:`SELECT c.relname name,pg_get_userbyid(c.relowner) owner,c.relrowsecurity rls,c.relforcerowsecurity force_rls,c.relacl::text acl FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=ANY($1) ORDER BY 1`,
 columns:`SELECT c.relname table_name,a.attname name,format_type(a.atttypid,a.atttypmod) type,a.attnotnull not_null,pg_get_expr(d.adbin,d.adrelid) default_sql FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE n.nspname='public' AND c.relname=ANY($1) AND a.attnum>0 AND NOT a.attisdropped ORDER BY 1,a.attnum`,
 constraints:`SELECT c.relname table_name,k.conname name,k.contype type,pg_get_constraintdef(k.oid) definition,k.convalidated validated FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=ANY($1) ORDER BY 1,2`,
 indexes:`SELECT tablename table_name,indexname name,indexdef definition FROM pg_indexes WHERE schemaname='public' AND tablename=ANY($1) ORDER BY 1,2`,
 policies:`SELECT tablename table_name,policyname name,roles,cmd,qual,with_check FROM pg_policies WHERE schemaname='public' AND tablename=ANY($1) ORDER BY 1,2`,
 triggers:`SELECT c.relname table_name,t.tgname name,t.tgenabled enabled,pg_get_triggerdef(t.oid) definition FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname=ANY($1) AND NOT t.tgisinternal ORDER BY 1,2`,
 functions:`SELECT p.oid::regprocedure::text signature,p.proname name,pg_get_userbyid(p.proowner) owner,p.prosecdef definer,p.provolatile volatility,p.proconfig config,p.proacl::text acl,md5(pg_get_functiondef(p.oid)) md5,p.prosrc body,has_function_privilege('anon',p.oid,'EXECUTE') anon,has_function_privilege('authenticated',p.oid,'EXECUTE') authenticated,has_function_privilege('service_role',p.oid,'EXECUTE') service_role,has_function_privilege('rora_media_worker',p.oid,'EXECUTE') rora_media_worker FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=ANY($1) ORDER BY 1`
};
const root='docs/reports/platform-sweep-2026-10/server/evidence/';
const read=(ref,p)=>JSON.parse(execFileSync('git',['show',ref+':'+root+p],{maxBuffer:20*1024*1024}));
const previous=read('c9f168872788876c62354c691bb503ab2969e988','release-2-2-5-application/apply/verify-41.json');
const latest=read('c9f168872788876c62354c691bb503ab2969e988','release-2-2-5-canonical-erasure-application/catalog-after.json');
const baseline=read('ddfbe34e8a03efd6bb8284e139cfc19375f7c678','release-2-2-4-application/apply/catalog-after.json');
const expected=structuredClone(previous.catalog);
for(const f of expected.functions){delete f.body;const changed=latest.functions.find(x=>x.signature===f.signature);if(changed)f.md5=changed.md5;}
QUERIES.functions=QUERIES.functions.replace(',p.prosrc body','');
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const checks=[],queries=[],counts={};
const compare=(label,actual,wanted)=>checks.push({label,count:actual?.length,sha256:hash(actual),expectedSha256:hash(wanted),pass:JSON.stringify(actual)===JSON.stringify(wanted)});
const raw=await withReadOnly(async q=>{
 const query=async(label,sql,params=[])=>{queries.push({label,sql,params});const r=await q(label,sql,params);if(!r.ok){checks.push({label,pass:false,code:r.code});return null}return r.rows;};
 const tables=expected.relations.map(x=>x.name),names=[...new Set(expected.functions.map(x=>x.name))];
 for(const [label,sql] of Object.entries(QUERIES)){
  const rows=await query('31-41 '+label,sql,[label==='functions'?names:tables]);
  if(rows)compare('31-41 '+label+' (42 hash overrides)',rows,expected[label]);
 }
 const f42=await query('42 functions','SELECT p.oid::regprocedure::text signature,md5(pg_get_functiondef(p.oid)) md5,pg_get_userbyid(p.proowner) owner,p.prosecdef,p.proconfig,p.proacl::text acl FROM pg_proc p WHERE p.oid=ANY($1::regprocedure[]) ORDER BY p.proname',[latest.functions.map(x=>x.signature)]);
 if(f42)compare('42 functions',f42,latest.functions);
 const t42=await query('42 triggers',"SELECT c.relname table_name,t.tgname name,pg_get_triggerdef(t.oid) definition,t.tgenabled enabled FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid WHERE NOT t.tgisinternal AND c.relnamespace='public'::regnamespace AND c.relname=ANY($1::text[]) ORDER BY 1,2",[['verses','verse_configs','verse_config_revisions','verse_events']]);
 if(t42)compare('42 triggers',t42,latest.triggers);
 const contextQueries={
  context:"SELECT pg_get_userbyid(relowner) owner,relrowsecurity rls,relforcerowsecurity forced,relacl::text acl FROM pg_class WHERE oid='public.canonical_erasure_context'::regclass",
  columns:"SELECT attname name,format_type(atttypid,atttypmod) type,attnotnull required FROM pg_attribute WHERE attrelid='public.canonical_erasure_context'::regclass AND attnum>0 AND NOT attisdropped ORDER BY attnum",
  constraints:"SELECT conname name,contype type,convalidated valid,pg_get_constraintdef(oid) definition FROM pg_constraint WHERE conrelid='public.canonical_erasure_context'::regclass ORDER BY conname",
  indexes:"SELECT c.relname name,i.indisvalid valid,i.indisready ready,i.indisunique is_unique FROM pg_index i JOIN pg_class c ON c.oid=i.indexrelid WHERE i.indrelid='public.canonical_erasure_context'::regclass ORDER BY c.relname",
  policies:"SELECT count(*)::int count FROM pg_policy WHERE polrelid='public.canonical_erasure_context'::regclass"
 };
 for(const [label,sql] of Object.entries(contextQueries)){
  const rows=await query('42 '+label,sql);if(rows)compare('42 '+label,rows,label==='context'?[latest.context]:label==='policies'?[{count:latest.policies}]:latest[label]);
 }
 for(const [table,allowed] of Object.entries({provider_gif_clearances:[],verse_text_post_operations:['SELECT','DELETE'],account_deletion_verifications:['SELECT','UPDATE','DELETE'],canonical_erasure_context:['SELECT']})){
  const rows=await query(table+' privileges',"SELECT role,privilege,has_table_privilege(role,$1,privilege) allowed FROM unnest(ARRAY['anon','authenticated','service_role']) role CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) privilege ORDER BY 1,2",['public.'+table]);
  if(rows)checks.push({label:table+' exact role privileges',count:rows.length,pass:rows.length===21&&rows.every(x=>x.allowed===(x.role==='service_role'&&allowed.includes(x.privilege)))});
 }
 const h=await query('42 private helper execute',"SELECT signature,role,has_function_privilege(role,'public.'||signature,'EXECUTE') allowed FROM unnest($1::text[]) signature CROSS JOIN unnest(ARRAY['anon','authenticated','service_role']) role ORDER BY 1,2",[[...new Set(latest.helperPrivileges.map(x=>x.signature))]]);
 if(h)checks.push({label:'42 private helpers denied to clients and API',count:h.length,pass:h.length===9&&h.every(x=>!x.allowed)});
 for(const [label,sql] of Object.entries(baseline.queries)){
  const rows=await query('224 unchanged '+label,sql);if(rows)compare('224 unchanged '+label,rows,baseline.facts[label]);
 }
 const aggregateQueries={
  withholds_total:"SELECT sweep_audit.row_count('public.media_object_withholds') AS n",
  withholds_released:"SELECT sweep_audit.row_count('public.media_object_withholds','released_at','-infinity') AS n",
  recheck_control_count:"SELECT sweep_audit.row_count('public.media_recheck_control') AS n",
  essential_errors:"SELECT value,row_count FROM sweep_audit.value_counts('public.essential_worker_state','error_code')",
  deletion_statuses:"SELECT value,row_count FROM sweep_audit.value_counts('public.account_deletion_requests','status')",
  recheck_mode:"SELECT mode FROM public.media_recheck_control"
 };
 for(const [label,sql] of Object.entries(aggregateQueries)){
  queries.push({label,sql,params:[]});const r=await q(label,sql);counts[label]=r.ok?{ok:true,rows:r.rows}:{ok:false,code:r.code};
 }
 return {};
});
const out={at:new Date().toISOString(),source:'868614a3c9e0fd38f6a840324501eeb134aa8393',receipt:'c9f168872788876c62354c691bb503ab2969e988',identity:raw.identity,sessionRole:raw.sessionRole,readOnly:raw.readOnly,transaction:'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL statement_timeout=30s; per-query savepoints; ROLLBACK',queries,checks,counts,pass:raw.sessionRole==='rora_audit_ro'&&raw.readOnly==='on'&&checks.every(x=>x.pass),runtime:'D-066 service_role reads carried explicitly from numbered operator receipts; no privileged fallback or role switching.'};
fs.writeFileSync(new URL('catalog.json',import.meta.url),JSON.stringify(out,null,2)+'\n');
process.stdout.write(JSON.stringify({pass:out.pass,queries:queries.length,checks:checks.length,failed:checks.filter(x=>!x.pass),identity:out.sessionRole,counts})+'\n');
if(!out.pass)process.exitCode=1;
