// Before/after migration 30: only catalog facts, fingerprints, counts and booleans.
import fs from 'node:fs';
import crypto from 'node:crypto';
import {BASE,ro} from './db.mjs';
const phase=process.argv[2]; if(!['before','after'].includes(phase)) throw Error('before/after required');
const statements={
 function:`SELECT md5(pg_get_functiondef(p.oid)) md5, pg_get_userbyid(p.proowner) owner, p.prosecdef definer, p.proconfig config, p.proacl::text acl,
 (length(p.prosrc)-length(replace(p.prosrc,'/* PS-SWEEP 30 732 */','')))/length('/* PS-SWEEP 30 732 */') marker30,
 (length(p.prosrc)-length(replace(p.prosrc,'/* PS-SWEEP 28 732 */','')))/length('/* PS-SWEEP 28 732 */') marker28
 FROM pg_proc p WHERE p.oid='public.authorize_owned_media_v4(uuid,bigint)'::regprocedure`,
 wrapper:`SELECT p.oid::regprocedure::text signature,md5(pg_get_functiondef(p.oid)) md5,pg_get_userbyid(p.proowner) owner,p.proacl::text acl,p.proconfig config,p.prosecdef definer, position('authorize_owned_media_v4(' IN p.prosrc)>0 calls_v4,position('authorize_owned_media_v2(' IN p.prosrc)>0 OR position('authorize_owned_media_v3(' IN p.prosrc)>0 calls_old FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='authorize_owned_media' ORDER BY signature`,
 resolver:`SELECT count(*)::int n FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='media_resolve_verse_v1'`,
 execute:`SELECT coalesce(g.rolname::text,'PUBLIC') grantee,a.privilege_type privilege FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a LEFT JOIN pg_roles g ON g.oid=a.grantee WHERE p.oid='public.authorize_owned_media_v4(uuid,bigint)'::regprocedure ORDER BY 1,2`,
 tables:`SELECT n.nspname schema,c.relname name,c.relkind kind,pg_get_userbyid(c.relowner) owner,c.relrowsecurity rls,c.relforcerowsecurity force_rls,c.relacl::text acl FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','storage') AND c.relkind IN ('r','p','v','m','S') ORDER BY 1,2`,
 columns:`SELECT n.nspname schema,c.relname name,a.attname column_name,format_type(a.atttypid,a.atttypmod) type,a.attnotnull not_null,a.attidentity identity,a.attgenerated generated,md5(pg_get_expr(d.adbin,d.adrelid)) default_md5,a.attacl::text acl FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE n.nspname IN ('public','storage') AND c.relkind IN ('r','p','v','m','S') AND a.attnum>0 AND NOT a.attisdropped ORDER BY n.nspname,c.relname,a.attnum`,
 constraints:`SELECT n.nspname schema,c.relname table_name,k.conname name,k.contype type,k.convalidated validated,md5(pg_get_constraintdef(k.oid)) md5 FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','storage') ORDER BY 1,2,3`,
 indexes:`SELECT schemaname,tablename,indexname,md5(indexdef) md5 FROM pg_indexes WHERE schemaname IN ('public','storage') ORDER BY 1,2,3`,
 policies:`SELECT n.nspname schema,c.relname table_name,p.polname name,p.polcmd command,p.polpermissive permissive,p.polroles::text roles,md5(pg_get_expr(p.polqual,p.polrelid)) using_md5,md5(pg_get_expr(p.polwithcheck,p.polrelid)) check_md5 FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','storage') ORDER BY 1,2,3`,
 triggers:`SELECT n.nspname schema,c.relname table_name,t.tgname name,t.tgenabled enabled,md5(pg_get_triggerdef(t.oid)) md5 FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','storage') AND NOT t.tgisinternal ORDER BY 1,2,3`
};
const result=await ro('audit',async q=>{const facts={};for(const [label,sql] of Object.entries(statements)) facts[label]=await q(sql);return {facts};});
const f=result.facts.function[0], checks=[];
const check=(label,pass)=>checks.push({label,pass});
check('function md5',f.md5===(phase==='before'?'24efe4ded642666129bc61c2e184ef2d':'0f1a1d8cc0bf1190472b7b4988d2e0ab'));
check('markers',f.marker30===(phase==='before'?0:4)&&f.marker28===3);
check('owner/definer/config',f.owner==='postgres'&&f.definer&&JSON.stringify(f.config)==='["search_path=public"]');
check('execute only postgres/service_role',JSON.stringify(result.facts.execute.map(x=>x.grantee))==='["postgres","service_role"]'&&result.facts.execute.every(x=>x.privilege==='EXECUTE'));
check('wrapper delegates only v4',result.facts.wrapper.length>0&&result.facts.wrapper.every(x=>x.calls_v4&&!x.calls_old));
check('resolver exists',result.facts.resolver[0].n>0);
const hashes={};for(const k of ['tables','columns','constraints','indexes','policies','triggers'])hashes[k]={count:result.facts[k].length,sha256:crypto.createHash('sha256').update(JSON.stringify(result.facts[k])).digest('hex')};
if(phase==='after') {const before=JSON.parse(fs.readFileSync(BASE+'/apply/catalog-before.json'));for(const k of ['owner','definer','config','acl'])check('unchanged function '+k,JSON.stringify(f[k])===JSON.stringify(before.facts.function[0][k]));for(const k of ['wrapper','resolver','execute','tables','columns','constraints','indexes','policies','triggers'])check('unchanged '+k,JSON.stringify(result.facts[k])===JSON.stringify(before.facts[k]));}
const out={at:new Date().toISOString(),phase,queries:statements,...result,hashes,checks,pass:checks.every(x=>x.pass)};
fs.writeFileSync(BASE+'/apply/catalog-'+phase+'.json',JSON.stringify(out,null,2)+'\n');
console.log(JSON.stringify({at:out.at,phase,identity:result.identity,function:f,hashes,checks,pass:out.pass},null,2));if(!out.pass)process.exitCode=1;
