// Release 2.2.8 post-apply verification for migrations 48, 50 and 49 (retarget of release-2-2-7-application/tools/
// verify227.mjs 42345928…). The live catalog (functions: SECURITY INVOKER, pinned search_path, EXECUTE for service_role
// only, nothing for PUBLIC/anon/authenticated, result types, comments) against the exact SQL; every other public
// function and every target relation's ACL, RLS, policies, indexes, triggers and table privileges unchanged against
// the P0 capture (p0/catalog.json); and the D-066 runtime calls through the backend's own identity exactly as proposal
// section 5 states. Names, booleans, md5s and counts only.
// D-066 framing: SET LOCAL ROLE service_role in a transaction that is ROLLED BACK (proposal section 5). It is not
// READ ONLY because the carry takes FOR SHARE and promote takes FOR UPDATE, which PostgreSQL refuses in a read-only
// transaction; instead the receipt records txid_current_if_assigned() IS NULL at the end: no transaction id was ever
// assigned, so nothing was written. Each call runs under its own savepoint.
//   node verify228.mjs <48|50|49>
import fs from 'node:fs';import assert from 'node:assert/strict';
import {ro,save,BASE,pg,env} from './db.mjs';
const n=process.argv[2];assert.ok(['48','50','49'].includes(n));
const out='apply/verify-'+n+'.json';assert.ok(!fs.existsSync(BASE+'/'+out),'already verified once; keep the first receipt');
const J=f=>JSON.parse(fs.readFileSync(BASE+'/'+f));
assert.equal(J('apply/apply-'+n+'.json').ok,true,'apply '+n+' not ok');
assert.equal(J('apply/apply-'+n+'v.json').ok,true,'verify script '+n+'v not passed');
const p0=J('p0/catalog.json');
const checks=[];const check=(label,pass,details)=>checks.push({label,pass:!!pass,...(details!==undefined?{details}:{})});
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const TABLES=p0.audit.relations.map(r=>r.name);
const SIG={ensure:'public.ensure_post_like_v1(bigint, bigint)',carry:'public.carry_seed_asset_likes_v1(uuid)',promote:'public.promote_seed_asset_with_likes_v1(uuid, bigint, bigint, text, text, jsonb, text[], jsonb)'};
const NEWSIG={ensure:'ensure_post_like_v1(bigint,bigint)',carry:'carry_seed_asset_likes_v1(uuid)',promote:'promote_seed_asset_with_likes_v1(uuid,bigint,bigint,text,text,jsonb,text[],jsonb)'};
const fnq=sig=>`SELECT p.oid::regprocedure::text sig,p.prosecdef definer,p.provolatile::text vol,p.proretset retset,array_to_string(p.proconfig,'|') config,cardinality(p.proconfig) nconfig,pg_get_userbyid(p.proowner) owner,
 has_function_privilege('service_role',p.oid,'EXECUTE') svc,has_function_privilege('anon',p.oid,'EXECUTE') anon,has_function_privilege('authenticated',p.oid,'EXECUTE') auth,
 EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee=0 AND a.privilege_type='EXECUTE') public_exec,p.proacl::text acl,
 obj_description(p.oid,'pg_proc') comment,md5(pg_get_functiondef(p.oid)) def_md5,pg_get_function_result(p.oid) result
 FROM pg_proc p WHERE p.oid=to_regprocedure('${sig}')`;
const cat=await ro('audit',async q=>({
 relations:await q(`SELECT c.relname name,pg_get_userbyid(c.relowner) owner,c.relrowsecurity rls,c.relforcerowsecurity force_rls,c.relacl::text acl FROM pg_class c WHERE c.relnamespace='public'::regnamespace AND c.relname=ANY($1) ORDER BY 1`,[TABLES]),
 policies:await q(`SELECT tablename table_name,policyname name,roles::text roles,cmd,md5(coalesce(qual,'')||'|'||coalesce(with_check,'')) expr_md5 FROM pg_policies WHERE schemaname='public' AND tablename=ANY($1) ORDER BY 1,2`,[TABLES]),
 indexes:await q(`SELECT tablename table_name,indexname name,indexdef definition FROM pg_indexes WHERE schemaname='public' AND tablename=ANY($1) ORDER BY 1,2`,[TABLES]),
 triggers:await q(`SELECT c.relname table_name,t.tgname name,t.tgenabled::text enabled,pg_get_triggerdef(t.oid) definition FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid WHERE c.relnamespace='public'::regnamespace AND c.relname=ANY($1) AND NOT t.tgisinternal ORDER BY 1,2`,[TABLES]),
 tablePrivileges:await q(`SELECT t tbl,r role,has_table_privilege(r,('public.'||t)::regclass,'SELECT') sel,has_table_privilege(r,('public.'||t)::regclass,'INSERT') ins,has_table_privilege(r,('public.'||t)::regclass,'UPDATE') upd,has_table_privilege(r,('public.'||t)::regclass,'DELETE') del FROM unnest($1::text[]) t,unnest(ARRAY['anon','authenticated','service_role']) r ORDER BY 1,2`,[TABLES]),
 functions:await q(`SELECT p.oid::regprocedure::text sig,md5(pg_get_functiondef(p.oid)) def_md5,p.proacl::text acl,p.prosecdef definer,array_to_string(p.proconfig,'|') config FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.prokind IN ('f','p') ORDER BY 1`),
 anywhere:await q(`SELECT p.oid::regprocedure::text sig,n.nspname schema FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE p.proname IN ('ensure_post_like_v1','carry_seed_asset_likes_v1','promote_seed_asset_with_likes_v1') ORDER BY 1`),
 ensure:await q(fnq(SIG.ensure)),carry:await q(fnq(SIG.carry)),promote:await q(fnq(SIG.promote)),
}));
// Unchanged existing objects vs P0
check('relations: owner, RLS, forced RLS and ACL unchanged since P0',eq(cat.relations,p0.audit.relations));
check('policies unchanged since P0',eq(cat.policies,p0.audit.policies));
check('table privileges (anon, authenticated, service_role) unchanged since P0',eq(cat.tablePrivileges,p0.audit.tablePrivileges));
check('indexes on the target relations unchanged since P0',eq(cat.indexes,p0.audit.indexes));
check('triggers on the target relations unchanged since P0',eq(cat.triggers,p0.audit.triggers));
const expectedNew=n==='48'?[NEWSIG.carry,NEWSIG.ensure]:[NEWSIG.carry,NEWSIG.ensure,NEWSIG.promote].sort();
const before=new Map(p0.audit.functions.map(f=>[f.sig,f])),now=new Map(cat.functions.map(f=>[f.sig,f]));
const added=[...now.keys()].filter(k=>!before.has(k)).sort(),removed=[...before.keys()].filter(k=>!now.has(k));
const changed=[...before.keys()].filter(k=>now.has(k)&&!eq(before.get(k),now.get(k)));
check('public functions: exactly the expected new ones added, none removed, every other function byte-identical (md5, ACL, SECURITY, config) since P0',eq(added,expectedNew.slice().sort())&&removed.length===0&&changed.length===0,{added,removed,changed,total:cat.functions.length});
check('the new functions exist only in public',cat.anywhere.length===expectedNew.length&&cat.anywhere.every(f=>f.schema==='public'),cat.anywhere);
const invoker=(f,result,label)=>{check(label+': SECURITY INVOKER, VOLATILE, exactly search_path=pg_catalog, public, owner postgres, result '+result,f&&f.definer===false&&f.vol==='v'&&f.config==='search_path=pg_catalog, public'&&f.nconfig===1&&f.owner==='postgres'&&f.result===result,f&&{sig:f.sig,definer:f.definer,vol:f.vol,config:f.config,owner:f.owner,result:f.result});
 check(label+': EXECUTE for service_role only (not PUBLIC, anon, authenticated)',f&&f.svc===true&&f.anon===false&&f.auth===false&&f.public_exec===false,f&&{acl:f.acl});
 check(label+': comment present (PLATFORM-SWEEP 2.2.8)',f&&/^PLATFORM-SWEEP 2\.2\.8: /.test(f.comment||''));};
invoker(cat.ensure[0],'TABLE(liked boolean, inserted boolean)','48 ensure_post_like_v1(bigint, bigint)');
invoker(cat.carry[0],'integer','48 carry_seed_asset_likes_v1(uuid)');
if(n==='48')check('50 function not yet present',cat.promote.length===0);
else invoker(cat.promote[0],'TABLE(post_id bigint, created boolean, carried integer)','50 promote_seed_asset_with_likes_v1(…)');
if(n!=='48'){const v48=J('apply/verify-48.json').catalog;check('48 functions unchanged since its verification (md5, ACL)',cat.ensure[0]?.def_md5===v48.ensure[0].def_md5&&cat.carry[0]?.def_md5===v48.carry[0].def_md5&&cat.ensure[0]?.acl===v48.ensure[0].acl&&cat.carry[0]?.acl===v48.carry[0].acl);}
if(n==='49'){
 const v50=J('apply/verify-50.json').catalog;check('50 function unchanged since its verification (md5, ACL)',cat.promote[0]?.def_md5===v50.promote[0].def_md5&&cat.promote[0]?.acl===v50.promote[0].acl);
 const a49=J('apply/apply-49.json').counts;const c=cat.carry[0]?.comment||'';
 check('49 applied record in the carry function comment, with the NOTICE counts',/migration_49_applied \d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ assets=\d+ likes=\d+$/.test(c)&&c.endsWith(` assets=${a49.assets} likes=${a49.likes_inserted}`),{comment:c,notice:a49});
} else check('49 not applied yet (no applied record)',!/migration_49_applied/.test(cat.carry[0]?.comment||''));
// D-066 (proposal section 5), through the backend's runtime identity, rolled back
async function rolledBack(fn){
 const c=new pg.Client({connectionString:env().DATABASE_URL,application_name:'rora-release228-d066',statement_timeout:30000});
 await c.connect();
 try{
  await c.query('BEGIN');await c.query("SET LOCAL lock_timeout = '5s'");await c.query('SET LOCAL ROLE service_role');
  const who=(await c.query("SELECT current_user AS role, current_setting('transaction_read_only') AS readonly")).rows[0];
  if(who.role!=='service_role')throw Error('runtime identity mismatch');
  const probe=async(label,sql,params=[])=>{await c.query('SAVEPOINT p');try{const r=await c.query(sql,params);await c.query('RELEASE SAVEPOINT p');return {label,ok:true,rows:r.rows};}
   catch(e){await c.query('ROLLBACK TO SAVEPOINT p');return {label,ok:false,code:e.code,message:String(e.message).slice(0,200)};}};
  const results=await fn(probe);
  const xid=(await c.query('SELECT txid_current_if_assigned()::text x')).rows[0].x;
  return {identity:who,results,xidAssigned:xid,ended:'ROLLBACK'};
 }finally{await c.query('ROLLBACK').catch(()=>{});await c.end().catch(()=>{});}
}
const Z='00000000-0000-4000-8000-000000000000';
let rt=null;
if(n==='48'){
 rt=await rolledBack(async p=>[await p('ensure_post_like_v1(0, 0)','SELECT * FROM public.ensure_post_like_v1(0, 0)'),await p(`carry_seed_asset_likes_v1('${Z}')`,`SELECT public.carry_seed_asset_likes_v1('${Z}') AS carried`)]);
 const [e,c]=rt.results;
 check('D-066: service_role SELECT * FROM ensure_post_like_v1(0, 0) raises 22023 ensure_post_like_invalid',rt.identity.role==='service_role'&&e.ok===false&&e.code==='22023'&&e.message==='ensure_post_like_invalid',e);
 check(`D-066: service_role carry_seed_asset_likes_v1('${Z}') answers 0`,c.ok===true&&c.rows.length===1&&c.rows[0].carried===0,c);
}else if(n==='50'){
 rt=await rolledBack(async p=>[await p('promote_seed_asset_with_likes_v1(zero uuid, …)',`SELECT * FROM public.promote_seed_asset_with_likes_v1('${Z}', 1, 1, 'aesthetics', NULL, '[]'::jsonb, NULL, '{}'::jsonb)`)]);
 const [e]=rt.results;
 check('D-066: service_role promote_seed_asset_with_likes_v1(zero uuid, 1, 1, \'aesthetics\', NULL, \'[]\', NULL, \'{}\') raises Seed asset … not found',rt.identity.role==='service_role'&&e.ok===false&&e.message===`Seed asset ${Z} not found`,e);
}
if(rt)check('D-066: nothing written (no transaction id was ever assigned; the transaction was rolled back)',rt.xidAssigned===null,{xidAssigned:rt.xidAssigned,readonly:rt.identity.readonly});
// 49: what it added (operator READ ONLY counts)
let counts=null;
if(n==='49')counts=await ro('operator',async q=>({likes:await q(`SELECT count(*)::int n FROM public.rora_post_likes`),duplicates:await q(`SELECT count(*)::int n FROM (SELECT 1 FROM public.rora_post_likes GROUP BY post_id,user_id HAVING count(*)>1) d`)}));
if(counts)check('49: no duplicate (post, user) like',counts.duplicates[0].n===0);
const res={at:new Date().toISOString(),migration:n,checks,catalog:{...cat,functions:undefined,functionCount:cat.functions.length,added,removed,changed},runtime:rt,counts,pass:checks.every(c=>c.pass)};
save(out,res);console.log(JSON.stringify({migration:n,pass:res.pass,checks:checks.length,failed:checks.filter(c=>!c.pass),runtime:rt&&{identity:rt.identity,results:rt.results.map(r=>({label:r.label,ok:r.ok,code:r.code,message:r.message,rows:r.rows})),xidAssigned:rt.xidAssigned},counts},null,1));
if(!res.pass)process.exitCode=1;
