// Release 2.2.7 post-apply verification for migrations 46 and 47 (retarget of release-2-2-6-application/tools/
// verify226.mjs fe0b8d8c…). The live catalog (indexes, trigger, functions, ACL, RLS, policies, table privileges)
// against the exact SQL, existing objects unchanged against the P0 capture (p0/catalog.json), and the D-066 runtime
// read through the backend's own identity exactly as proposal section 5 states (SET LOCAL ROLE service_role, READ
// ONLY, rolled back). Names, booleans and counts only.
//   node verify227.mjs <46|47>
import fs from 'node:fs';import assert from 'node:assert/strict';
import {ro,save,BASE} from './db.mjs';
const n=process.argv[2];assert.ok(['46','47'].includes(n));
const out='apply/verify-'+n+'.json';assert.ok(!fs.existsSync(BASE+'/'+out),'already verified once; keep the first receipt');
const J=f=>JSON.parse(fs.readFileSync(BASE+'/'+f));
assert.equal(J('apply/apply-'+n+'.json').ok,true,'apply '+n+' not ok');
assert.equal(J('apply/apply-'+n+'v.json').ok,true,'verify script '+n+'v not passed');
const p0=J('p0/catalog.json');
const checks=[];const check=(label,pass,details)=>checks.push({label,pass:!!pass,...(details!==undefined?{details}:{})});
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const TABLES=p0.audit.relations.map(r=>r.name);
const fnq=sig=>`SELECT p.oid::regprocedure::text sig,p.prosecdef definer,p.provolatile::text vol,p.proretset retset,array_to_string(p.proconfig,'|') config,cardinality(p.proconfig) nconfig,pg_get_userbyid(p.proowner) owner,
 has_function_privilege('service_role',p.oid,'EXECUTE') svc,has_function_privilege('anon',p.oid,'EXECUTE') anon,has_function_privilege('authenticated',p.oid,'EXECUTE') auth,
 EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee=0 AND a.privilege_type='EXECUTE') public_exec,p.proacl::text acl,
 obj_description(p.oid,'pg_proc') comment,md5(pg_get_functiondef(p.oid)) def_md5,pg_get_function_result(p.oid) result
 FROM pg_proc p WHERE p.oid=to_regprocedure('${sig}')`;
const shared=async q=>({
 relations:await q(`SELECT c.relname name,pg_get_userbyid(c.relowner) owner,c.relrowsecurity rls,c.relforcerowsecurity force_rls,c.relacl::text acl FROM pg_class c WHERE c.relnamespace='public'::regnamespace AND c.relname=ANY($1) ORDER BY 1`,[TABLES]),
 policies:await q(`SELECT tablename table_name,policyname name,roles::text roles,cmd,md5(coalesce(qual,'')||'|'||coalesce(with_check,'')) expr_md5 FROM pg_policies WHERE schemaname='public' AND tablename=ANY($1) ORDER BY 1,2`,[TABLES]),
 indexes:await q(`SELECT tablename table_name,indexname name,indexdef definition FROM pg_indexes WHERE schemaname='public' AND tablename=ANY($1) ORDER BY 1,2`,[TABLES]),
 triggers:await q(`SELECT c.relname table_name,t.tgname name,t.tgenabled::text enabled,pg_get_triggerdef(t.oid) definition FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid WHERE c.relnamespace='public'::regnamespace AND c.relname=ANY($1) AND NOT t.tgisinternal ORDER BY 1,2`,[TABLES]),
 tablePrivileges:await q(`SELECT t tbl,r role,has_table_privilege(r,('public.'||t)::regclass,'SELECT') sel,has_table_privilege(r,('public.'||t)::regclass,'INSERT') ins,has_table_privilege(r,('public.'||t)::regclass,'UPDATE') upd,has_table_privilege(r,('public.'||t)::regclass,'DELETE') del FROM unnest($1::text[]) t,unnest(ARRAY['anon','authenticated','service_role']) r ORDER BY 1,2`,[TABLES]),
});
const cat=await ro('audit',async q=>({...await shared(q),
 indexValid:await q(`SELECT i.indexrelid::regclass::text name,i.indrelid::regclass::text tbl,i.indisunique uniq,i.indisvalid valid,i.indisready ready FROM pg_index i WHERE i.indexrelid IN (SELECT oid FROM pg_class WHERE relname IN ('verse_owner_audit_post_removed_once','verse_owner_audit_post_operation_once')) ORDER BY 1`),
 fn46:await q(fnq('public.verse_post_outcome_note_removed_v1()')),
 fn47:await q(fnq('public.composer_stage_consumer_v1(bigint, text[])')),
 newFunctions:await q(`SELECT p.oid::regprocedure::text sig FROM pg_proc p WHERE p.proname LIKE 'verse_post_outcome%' OR p.proname='composer_stage_consumer_v1' ORDER BY 1`),
}));
// Unchanged existing objects (everything not created by this migration) vs P0
const NEW46={indexes:['verse_owner_audit_post_removed_once','verse_owner_audit_post_operation_once'],triggers:['verse_post_outcome_removed']};
const strip=(list,k,names)=>list.filter(x=>!names.includes(x[k]));
const newIdx=n==='46'||n==='47'?NEW46.indexes:[],newTrg=NEW46.triggers;
check('relations: owner, RLS, forced RLS and ACL unchanged since P0',eq(cat.relations,p0.audit.relations));
check('policies unchanged since P0',eq(cat.policies,p0.audit.policies));
check('table privileges (anon, authenticated, service_role) unchanged since P0',eq(cat.tablePrivileges,p0.audit.tablePrivileges));
check('existing indexes unchanged since P0 (excluding the two 46 indexes)',eq(strip(cat.indexes,'name',newIdx),p0.audit.indexes));
check('existing triggers unchanged since P0 (excluding the 46 trigger)',eq(strip(cat.triggers,'name',newTrg),p0.audit.triggers));
// Migration 46 objects (must be present after 46 and still present after 47)
const idx=nm=>cat.indexes.find(i=>i.name===nm);
check('46: verse_owner_audit_post_removed_once on the owner log, exact definition',idx('verse_owner_audit_post_removed_once')?.table_name==='verse_owner_audit_events'&&idx('verse_owner_audit_post_removed_once').definition==="CREATE UNIQUE INDEX verse_owner_audit_post_removed_once ON public.verse_owner_audit_events USING btree (verse_id, target_id) WHERE (action_type = 'verse.post.removed'::text)",idx('verse_owner_audit_post_removed_once'));
check('46: verse_owner_audit_post_operation_once on the owner log, exact definition',idx('verse_owner_audit_post_operation_once')?.table_name==='verse_owner_audit_events'&&idx('verse_owner_audit_post_operation_once').definition==="CREATE UNIQUE INDEX verse_owner_audit_post_operation_once ON public.verse_owner_audit_events USING btree (verse_id, action_type, ((metadata ->> 'operation'::text))) WHERE ((action_type = ANY (ARRAY['verse.post.refused'::text, 'verse.post.failed'::text])) AND (metadata ? 'operation'::text))",idx('verse_owner_audit_post_operation_once'));
check('46: both indexes unique, valid, ready, on verse_owner_audit_events (by indrelid)',cat.indexValid.length===2&&cat.indexValid.every(i=>i.tbl==='verse_owner_audit_events'&&i.uniq&&i.valid&&i.ready),cat.indexValid);
const trg=cat.triggers.find(t=>t.name==='verse_post_outcome_removed');
check('46: trigger verse_post_outcome_removed on moderation_subject_state, enabled, AFTER INSERT OR UPDATE OF visibility_state, row level',trg?.table_name==='moderation_subject_state'&&trg.enabled==='O'&&/AFTER INSERT OR UPDATE OF visibility_state ON public\.moderation_subject_state FOR EACH ROW EXECUTE FUNCTION (public\.)?verse_post_outcome_note_removed_v1\(\)$/.test(trg.definition),trg);
check('46: moderation_subject_state triggers = the 3 existing + verse_post_outcome_removed',eq(cat.triggers.filter(t=>t.table_name==='moderation_subject_state').map(t=>t.name),['media_cache_invalidation','media_safety_release_guard','reader_work_file_release_guard','verse_post_outcome_removed']));
const f46=cat.fn46[0];
check('46: function SECURITY DEFINER, exactly search_path=pg_catalog, public, no PUBLIC EXECUTE, owner postgres',f46&&f46.definer&&f46.config==='search_path=pg_catalog, public'&&f46.nconfig===1&&!f46.public_exec&&f46.owner==='postgres'&&f46.result==='trigger',f46&&{sig:f46.sig,owner:f46.owner,acl:f46.acl,svc:f46.svc,anon:f46.anon,auth:f46.auth});
if(n==='46'){
 check('46: composer_stage_consumer_v1 not yet present',cat.fn47.length===0);
 check('46: new functions = exactly verse_post_outcome_note_removed_v1()',eq(cat.newFunctions.map(f=>f.sig),['verse_post_outcome_note_removed_v1()']));
}
if(n==='47'){
 const f=cat.fn47[0];
 check('47: composer_stage_consumer_v1(bigint, text[]) SECURITY DEFINER, STABLE, set-returning, exactly search_path=pg_catalog, public',f&&f.definer&&f.vol==='s'&&f.retset&&f.config==='search_path=pg_catalog, public'&&f.nconfig===1&&f.result==='TABLE(request_key text, parent_table text, parent_id text)',f&&{sig:f.sig,vol:f.vol,retset:f.retset,result:f.result});
 check('47: EXECUTE for service_role only (not PUBLIC, anon, authenticated)',f&&f.svc===true&&f.anon===false&&f.auth===false&&f.public_exec===false,f&&{acl:f.acl});
 check('47: owner postgres, comment present',f&&f.owner==='postgres'&&/PS-FUNC-WEB-492/.test(f.comment||''));
 const priv=cat.tablePrivileges.filter(p=>p.tbl==='composer_stage_consumers');
 check('47: composer_stage_consumers still private (no SELECT/INSERT/UPDATE/DELETE for anon, authenticated, service_role) and RLS on',priv.length===3&&priv.every(p=>!p.sel&&!p.ins&&!p.upd&&!p.del)&&cat.relations.find(r=>r.name==='composer_stage_consumers').rls===true,priv);
 check('47: new functions = exactly the 46 trigger function and composer_stage_consumer_v1',eq(cat.newFunctions.map(f=>f.sig),['composer_stage_consumer_v1(bigint,text[])','verse_post_outcome_note_removed_v1()']),cat.newFunctions);
}
// D-066 (proposal section 5), through the backend's runtime identity, READ ONLY, rolled back
let rt;
if(n==='46') rt=await ro('service_role',async q=>({count:await q(`SELECT count(*)::int n FROM public.verse_owner_audit_events WHERE action_type LIKE 'verse.post.%'`)}));
else rt=await ro('service_role',async q=>({rows:await q(`SELECT * FROM public.composer_stage_consumer_v1(30, ARRAY['receipt-probe-not-a-key'])`)}));
if(n==='46') check('D-066: service_role (READ ONLY) SELECT count(*) of verse.post.% owner-log rows answers without error (expected 0)',rt.identity.role==='service_role'&&rt.identity.readonly==='on'&&rt.count[0].n===0,{identity:rt.identity,count:rt.count[0].n});
else check("D-066: service_role (READ ONLY) composer_stage_consumer_v1(30, ARRAY['receipt-probe-not-a-key']) answers 0 rows without error",rt.identity.role==='service_role'&&rt.identity.readonly==='on'&&rt.rows.length===0,{identity:rt.identity,rows:rt.rows.length});
const res={at:new Date().toISOString(),migration:n,checks,catalog:cat,runtime:n==='46'?{identity:rt.identity,count:rt.count[0].n}:{identity:rt.identity,rows:rt.rows.length},pass:checks.every(c=>c.pass)};
save(out,res);console.log(JSON.stringify({migration:n,pass:res.pass,checks:checks.length,failed:checks.filter(c=>!c.pass)},null,1));
if(!res.pass)process.exitCode=1;
