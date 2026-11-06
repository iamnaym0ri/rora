// Owner-authorized pre-fix audit; production reads only, no request data/identity output.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {BASE,ro,env} from './db.mjs';
import {resolveEmail} from '/home/iamnaym0ri/rora-ps-release22/wt/backend-logic/roraArch/contracts/protectedFields.js';
const root='/home/iamnaym0ri/rora-ps-release22/wt';
const safePath=parts=>parts.map(p=>/^\d+$/.test(String(p))?'[]':/^[A-Za-z_][A-Za-z0-9_-]{0,60}$/.test(p)?p:'[key]').join('.');
const leaves=(v,p=[],out=[])=>{if(v&&typeof v==='object'){for(const[k,x]of Object.entries(v))leaves(x,[...p,k],out);}else out.push({path:p,value:v});return out;};
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const word=(text,needle)=>needle&&new RegExp('(^|[^\\p{L}\\p{N}_])'+esc(String(needle))+'($|[^\\p{L}\\p{N}_])','iu').test(text);
try{
 const out={at:new Date().toISOString(),...await ro('operator',async q=>{
  const ownerCounts=await q("SELECT count(DISTINCT v.owner_user_id)::int owners_all_statuses,count(DISTINCT v.owner_user_id) FILTER(WHERE v.status='active')::int owners_active_verses,count(*)::int canonical_verses FROM verses v JOIN verse_configs c ON c.verse_id=v.verse_id WHERE c.config_authority='canonical'");
  const subjects=await q("SELECT a.id,a.username,a.name,a.email,a.email_enc FROM rora a JOIN account_deletion_requests r ON r.cleanup_user_id=a.id WHERE r.status='purging' AND r.purge_after<clock_timestamp()");
  if(subjects.length!==1)throw Error('due_count_changed');
  const s=subjects[0],address=resolveEmail({row:s,env:env(),mode:'sealed'});
  const subs=await q('SELECT id,profiledata FROM verse_sub_accounts WHERE user_id=$1',[s.id]);
  const owned=await q(`SELECT id::text ref FROM owned_media_objects WHERE owner_user_id=$1 UNION SELECT object_key FROM owned_media_objects WHERE owner_user_id=$1 UNION SELECT unnest(legacy_urls) FROM owned_media_objects WHERE owner_user_id=$1 UNION SELECT storage_object_key FROM channel_hub_attachment_stages WHERE actor_user_id=$1 UNION SELECT storage_object_key FROM verse_resources WHERE created_by_user_id=$1 OR created_by_subaccount_id=ANY($2::bigint[]) UNION SELECT id::text FROM verse_resources WHERE created_by_user_id=$1 OR created_by_subaccount_id=ANY($2::bigint[])`,[s.id,subs.map(x=>x.id)]);
  const verses=await q("SELECT v.verse_id,v.slug,v.template_key,v.status,v.created_at,v.builder_config,v.compiled_payload,v.governance,c.config,c.config_revision,c.updated_by FROM verses v JOIN verse_configs c ON c.verse_id=v.verse_id WHERE v.owner_user_id=$1 AND NOT v.is_predefined AND c.config_authority='canonical' ORDER BY v.created_at,v.verse_id",[s.id]);
  const scans=[];
  for(const [i,v] of verses.entries()){
   const findings=[],stringPaths=[];
   for(const [surface,obj] of Object.entries({builder_config:v.builder_config,canonical_config:v.config,compiled_payload:v.compiled_payload,governance:v.governance})){
    for(const l of leaves(obj)){
     const val=l.value,path=safePath(l.path),str=typeof val==='string'?val:'';
     const category=[];
     if(str&&word(str,s.username))category.push('subject_handle');
     if(str&&s.name&&s.name.length>=4&&word(str,s.name))category.push('subject_name');
     if(str&&address&&str.toLowerCase().includes(address.toLowerCase()))category.push('subject_email');
     if(/(?:user|owner|actor|subject|sender|recipient).*id/i.test(l.path.at(-1)||'')&&String(val)===String(s.id))category.push('subject_account_reference');
     if(/(?:subaccount|persona).*id/i.test(l.path.at(-1)||'')&&subs.some(x=>String(x.id)===String(val)))category.push('subject_persona_reference');
     if(str&&owned.some(x=>typeof x.ref==='string'&&x.ref.length>8&&str.includes(x.ref)))category.push('owned_media_reference');
     if(category.length)findings.push({surface,path,categories:category});
     if(str)stringPaths.push({surface,path,kind:/^https?:\/\//i.test(str)?'url':str.length===0?'empty':'string',length:str.length});
    }
   }
   const provenance=await q("SELECT mutation_class,actor_type,count(*)::int count,min(created_at) first_at,max(created_at) last_at FROM verse_config_revisions WHERE verse_id=$1 GROUP BY mutation_class,actor_type ORDER BY mutation_class,actor_type",[v.verse_id]);
   // Match the Verse slug in tracked reports in memory; emit paths/line numbers only.
   let matches=[];try{matches=execFileSync('rg',['-l','-F','--glob','!parking*','--glob','!**/baseline/**','--glob','!**/refinement/**','--',v.slug,'docs/reports'],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe'],maxBuffer:8*1024*1024}).trim().split('\n').filter(Boolean);}catch(e){if(e.status!==1)throw e;}
   const safeNames=findings.length===0?{name:v.builder_config?.name,slug:v.slug}:{};
   const configStrings=leaves(v.config).filter(l=>typeof l.value==='string'&&/(?:name|title|tagline|description|value|url|email|phone|address)$/i.test(l.path.at(-1)||''));
   const freeTextSummary=configStrings.map(l=>({path:safePath(l.path),value:findings.some(f=>f.surface==='canonical_config'&&f.path===safePath(l.path))?'[subject data]':l.value}));
   scans.push({label:String.fromCharCode(65+i),...safeNames,recipe:{archetype:v.config?.identity?.archetypeKey??null,recipe:v.config?.identity?.recipeKey??null},status:v.status,created_at:v.created_at,config_revision:v.config_revision,canonical_updated_by_subject:String(v.updated_by)===String(s.id),provenance,matchingReportPaths:matches,findings,stringLeafCount:stringPaths.length,urlPaths:stringPaths.filter(x=>x.kind==='url'),freeTextSummary});
  }
  return {ownerCounts,ownedReferenceCount:owned.length,subjectAddressChecked:Boolean(address),verses:scans};
 })};
 fs.writeFileSync(BASE+'/diagnosis/canonical-erasure-audit.json',JSON.stringify(out,null,2)+'\n');
 console.log(JSON.stringify(out,null,2));
}catch(e){console.log(JSON.stringify({step:'canonical_erasure_audit',code:/^[A-Z0-9_]{1,60}$/i.test(e.code||'')?e.code:'audit_failed'}));process.exitCode=1;}
