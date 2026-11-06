// Operator proof only. All database transactions READ ONLY and rolled back.
// Identity/content is inspected in memory; output contains catalog names and counts only.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {ro,env} from '../release-2-2-5-application/tools/db.mjs';
import {resolveEmail} from '/home/iamnaym0ri/rora-ps-release22/wt/backend-logic/roraArch/contracts/protectedFields.js';
const dir=new URL('./',import.meta.url),mode=process.argv[2];
assert.ok(['before','after'].includes(mode));
const read=n=>JSON.parse(fs.readFileSync(new URL(n,dir),'utf8'));
const save=(n,v)=>fs.writeFileSync(new URL(n,dir),JSON.stringify(v,null,2)+'\n');
const original=read('../release-2-2-5-canonical-erasure/guard-catalog.json');
const postHashes=read('../release-2-2-5-canonical-erasure/post-function-hashes.json');
const oldSignatures=original.functions.map(x=>x.signature);
const tables=['account_deletion_requests','verses','verse_configs','verse_config_revisions','verse_events'];
try {
 const out={at:new Date().toISOString(),mode,...await ro('operator',async q=>{
  const functions=await q("SELECT p.oid::regprocedure::text signature,md5(pg_get_functiondef(p.oid)) md5,pg_get_userbyid(p.proowner) owner,p.prosecdef,p.proconfig,p.proacl::text acl FROM pg_proc p WHERE p.oid=ANY($1::regprocedure[]) ORDER BY p.proname",[mode==='before'?oldSignatures:Object.keys(postHashes)]);
  for(const old of original.functions){const f=functions.find(x=>x.signature===old.signature);assert.ok(f);for(const k of ['owner','prosecdef','proconfig','acl'])assert.deepEqual(f[k],old[k]);assert.equal(f.md5,mode==='before'?old.md5:postHashes[f.signature]);}
  if(mode==='after')for(const f of functions)assert.equal(f.md5,postHashes[f.signature]);
  const triggers=await q("SELECT c.relname table_name,t.tgname name,pg_get_triggerdef(t.oid) definition,t.tgenabled enabled FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid WHERE NOT t.tgisinternal AND c.relnamespace='public'::regnamespace AND c.relname=ANY($1::text[]) ORDER BY 1,2",[tables.slice(1)]);
  assert.deepEqual(triggers.filter(x=>x.name!=='verse_configs_erasure_actor_only'),original.triggers);
  const existingTables=await q("SELECT relname name,pg_get_userbyid(relowner) owner,relrowsecurity rls,relforcerowsecurity forced,relacl::text acl FROM pg_class WHERE relnamespace='public'::regnamespace AND relname=ANY($1::text[]) ORDER BY relname",[tables]);
  const absent=(await q("SELECT to_regclass('public.canonical_erasure_context') IS NULL absent"))[0].absent;
  const roles=await q("SELECT rolname name,rolsuper superuser,rolbypassrls bypass_rls FROM pg_roles WHERE rolname IN ('postgres','service_role') ORDER BY rolname");
  assert.ok(roles.every(x=>!x.superuser&&x.bypass_rls));
  const details={functions,triggers,existingTables,roles};
  if(mode==='before'){
   assert.equal(absent,true);assert.equal(triggers.length,original.triggers.length);
  }else{
   assert.equal(absent,false);assert.deepEqual(existingTables,read('catalog-before.json').existingTables);
   assert.equal(triggers.length,original.triggers.length+1);
   assert.deepEqual(triggers.find(x=>x.name==='verse_configs_erasure_actor_only'),{table_name:'verse_configs',name:'verse_configs_erasure_actor_only',definition:'CREATE TRIGGER verse_configs_erasure_actor_only BEFORE UPDATE ON public.verse_configs FOR EACH ROW EXECUTE FUNCTION canonical_erasure_guard_config_v1()',enabled:'O'});
   details.context=(await q("SELECT pg_get_userbyid(relowner) owner,relrowsecurity rls,relforcerowsecurity forced,relacl::text acl FROM pg_class WHERE oid='canonical_erasure_context'::regclass"))[0];
   assert.equal(details.context.owner,'postgres');assert.equal(details.context.rls,true);assert.equal(details.context.forced,true);
   details.columns=await q("SELECT attname name,format_type(atttypid,atttypmod) type,attnotnull AS required FROM pg_attribute WHERE attrelid='canonical_erasure_context'::regclass AND attnum>0 AND NOT attisdropped ORDER BY attnum");
   assert.deepEqual(details.columns,[['nonce','uuid'],['backend_pid','integer'],['transaction_id','bigint'],['request_id','bigint'],['subject_id','bigint'],['claim_hash','bytea']].map(([name,type])=>({name,type,required:true})));
   details.constraints=await q("SELECT conname name,contype type,convalidated valid,pg_get_constraintdef(oid) definition FROM pg_constraint WHERE conrelid='canonical_erasure_context'::regclass ORDER BY conname");
   assert.equal(details.constraints.length,4);assert.ok(details.constraints.every(x=>x.valid));
   for(const def of ['CHECK ((octet_length(claim_hash) = 32))','UNIQUE (backend_pid, transaction_id)','PRIMARY KEY (nonce)','FOREIGN KEY (request_id) REFERENCES account_deletion_requests(id)'])assert.ok(details.constraints.some(x=>x.definition===def));
   details.indexes=await q("SELECT indexrelid::regclass::text name,indisvalid valid,indisready ready,indisunique AS is_unique FROM pg_index WHERE indrelid='canonical_erasure_context'::regclass ORDER BY 1");
   assert.equal(details.indexes.length,2);assert.ok(details.indexes.every(x=>x.valid&&x.ready&&x.is_unique));
   details.policies=(await q("SELECT count(*)::int count FROM pg_policy WHERE polrelid='canonical_erasure_context'::regclass"))[0].count;assert.equal(details.policies,0);
   details.privileges=[];
   for(const role of ['anon','authenticated','service_role'])for(const priv of ['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']){
    const yes=(await q('SELECT has_table_privilege($1,$2,$3) yes',[role,'public.canonical_erasure_context',priv]))[0].yes;
    assert.equal(yes,role==='service_role'&&priv==='SELECT');details.privileges.push({role,privilege:priv,allowed:yes});
   }
   details.publicAcl=(await q("SELECT count(*)::int count FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a WHERE c.oid='canonical_erasure_context'::regclass AND a.grantee=0"))[0].count;assert.equal(details.publicAcl,0);
   details.helperPrivileges=[];
   for(const sig of Object.keys(postHashes).filter(x=>x.startsWith('canonical_erasure_')))for(const role of ['anon','authenticated','service_role']){
    const yes=(await q('SELECT has_function_privilege($1,$2,$3) yes',[role,'public.'+sig,'EXECUTE']))[0].yes;assert.equal(yes,false);details.helperPrivileges.push({signature:sig,role,allowed:yes});
   }
  }
  return details;
 })};
 out.pass=true;save('catalog-'+mode+'.json',out);console.log(JSON.stringify({step:'catalog-'+mode,pass:true,functions:out.functions.length,triggers:out.triggers.length}));
 if(mode==='after'){
  const runtime={at:new Date().toISOString(),...await ro('service_role',async q=>({rows:(await q('SELECT count(*)::int count FROM public.canonical_erasure_context'))[0].count}))};
  assert.equal(runtime.identity.role,'service_role');assert.equal(runtime.rows,0);runtime.pass=true;save('d066.json',runtime);console.log(JSON.stringify({step:'D-066',...runtime}));
 }else{
  const audit={at:new Date().toISOString(),...await ro('operator',async q=>{
   const subjects=await q("SELECT a.id,a.username,a.name,a.email,a.email_enc FROM rora a JOIN account_deletion_requests r ON r.cleanup_user_id=a.id WHERE r.status='purging' AND r.purge_after<clock_timestamp()");
   assert.equal(subjects.length,1);const s=subjects[0],email=resolveEmail({row:s,env:env(),mode:'sealed'});
   const subs=(await q('SELECT id FROM verse_sub_accounts WHERE user_id=$1',[s.id])).map(x=>String(x.id));
   const refs=(await q('SELECT id::text ref FROM owned_media_objects WHERE owner_user_id=$1 UNION SELECT object_key FROM owned_media_objects WHERE owner_user_id=$1 UNION SELECT unnest(legacy_urls) FROM owned_media_objects WHERE owner_user_id=$1 UNION SELECT storage_object_key FROM channel_hub_attachment_stages WHERE actor_user_id=$1 UNION SELECT storage_object_key FROM verse_resources WHERE created_by_user_id=$1 OR created_by_subaccount_id=ANY($2::bigint[]) UNION SELECT id::text FROM verse_resources WHERE created_by_user_id=$1 OR created_by_subaccount_id=ANY($2::bigint[])',[s.id,subs])).map(x=>x.ref).filter(Boolean);
   const documents=await q("SELECT 'verses' surface,jsonb_build_object('builder_config',v.builder_config,'compiled_payload',v.compiled_payload,'governance',v.governance) document FROM verses v JOIN verse_configs c ON c.verse_id=v.verse_id WHERE v.owner_user_id=$1 AND NOT v.is_predefined AND c.config_authority='canonical' UNION ALL SELECT 'verse_configs',to_jsonb(c)-'updated_by' FROM verse_configs c WHERE c.updated_by=$1 OR c.verse_id IN(SELECT verse_id FROM verses WHERE owner_user_id=$1) UNION ALL SELECT 'verse_config_revisions',to_jsonb(h)-'actor_id' FROM verse_config_revisions h WHERE h.actor_id=$1 OR h.verse_id IN(SELECT verse_id FROM verses WHERE owner_user_id=$1) UNION ALL SELECT 'verse_events',to_jsonb(h)-'actor_id' FROM verse_events h WHERE h.actor_id=$1 OR h.verse_id IN(SELECT verse_id FROM verses WHERE owner_user_id=$1)",[s.id]);
   const counts={};
   for(const {surface,document} of documents){
    const c=counts[surface]??={rows:0,identifier_findings:0,media_findings:0,text_findings:0};c.rows++;const strings=[];
    function scan(v,kind){
     if(Array.isArray(v)){v.forEach(x=>scan(x,kind));return;}
     if(v&&typeof v==='object'){for(const[k,x]of Object.entries(v)){strings.push(k);const n=k.replaceAll('_','').toLowerCase();const knd=['userid','userids','actorid','actorids','ownerid','ownerids','subjectid','subjectids','actoruserid','owneruserid','targetuserid','subjectuserid','linkeduserid','recipientuserid','senderuserid','updatedby','proposedby','approvedby','createdbyuserid'].includes(n)?'user':['subaccountid','subaccountids','personaid','personaids','versesubaccountid','sendersubaccountid','createdbysubaccountid'].includes(n)?'persona':null;scan(x,knd);}return;}
     if((kind==='user'&&String(v)===String(s.id))||(kind==='persona'&&subs.includes(String(v))))c.identifier_findings++;
     if(typeof v==='string'){strings.push(v);if(refs.some(r=>r.length>8&&v.includes(r)))c.media_findings++;}
    }
    scan(document,null);
    c.text_findings+=(await q('SELECT count(*)::int count FROM unnest($1::text[]) words WHERE public.deletion_text_names_subject_v1(words,$2,$3,$4)',[strings,s.username,email||s.email,s.name]))[0].count;
   }
   assert.equal(documents.length,18);assert.ok(Object.values(counts).every(x=>x.identifier_findings===0&&x.media_findings===0&&x.text_findings===0));
   const baseline={requests:await q('SELECT status,count(*)::int count FROM account_deletion_requests GROUP BY status ORDER BY status'),due:(await q("SELECT count(*)::int count FROM account_deletion_requests WHERE status IN ('pending','purging') AND purge_after<clock_timestamp()"))[0].count,verifications:(await q('SELECT count(*)::int total,count(*) FILTER(WHERE completed_at IS NOT NULL)::int completed,count(*) FILTER(WHERE alerted_at IS NOT NULL)::int alerted FROM account_deletion_verifications'))[0]};
   assert.equal(baseline.due,1);assert.equal(baseline.verifications.completed,1);assert.equal(baseline.verifications.alerted,1);
   return {subjectsChecked:1,subjectAddressChecked:Boolean(email),counts,baseline,pass:true};
  })};
  save('subject-content-audit.json',audit);console.log(JSON.stringify({step:'subject-content-audit',...audit}));
 }
}catch(e){const failure={step:mode,pass:false,code:e.code||'proof_failed',location:e.stack?.split('\n').find(x=>x.includes('catalog-audit.mjs:'))?.trim()};if(mode==='after'&&e.code==='ERR_ASSERTION'){failure.actual=e.actual;failure.expected=e.expected;}save('catalog-'+mode+'-failure.json',failure);console.log(JSON.stringify(failure));process.exitCode=1;}
