// Railway query only. Raw logs remain in memory; only whitelisted codes/steps/counts leave.
import fs from 'node:fs';
const BASE=new URL('.',import.meta.url).pathname;
const user=JSON.parse(fs.readFileSync('/home/iamnaym0ri/.railway/config.json')).user;

const start='2026-11-06T16:56:22.979Z',end=new Date().toISOString();
const currentLastSuccess='2026-11-06T16:56:22.979Z';
const r=await fetch('https://backboard.railway.com/graphql/v2',{method:'POST',headers:{authorization:'Bearer '+(user.accessToken||user.token),'content-type':'application/json'},body:JSON.stringify({query:'query($d:String!,$s:DateTime,$e:DateTime,$l:Int){deploymentLogs(deploymentId:$d,startDate:$s,endDate:$e,limit:$l){timestamp message severity attributes{key value}}}',variables:{d:'e0edeccd-8900-422e-9cb6-0977bb8891ad',s:start,e:end,l:5000}}),signal:AbortSignal.timeout(30000)});
const b=await r.json();if(!r.ok||b.errors)throw Error(b.errors?.some(e=>e.message==='Not Authorized')?'Railway Not Authorized':'Railway read failed');
const logs=b.data.deploymentLogs||[];
const attr=(l,k)=>{const a=(l.attributes||[]).find(x=>x.key===k);if(!a)return undefined;try{return JSON.parse(a.value)}catch{return a.value}};
const codes=new Set(['copy_review_required','essential_cleanup_pending','essential_job_failed','cleanup_incomplete','purge_claim_lost','admin_records_review_required','admin_records_erasure_or_hold_required','legal_hold_unverified','child_safety_legal_hold','media_purge_pending','unknown_cleanup_step','canonical_actor_disposition_required','canonical_erasure_content_review_required','canonical_erasure_claim_required']);
const steps=new Set(['retained_copies','media','derived_data','apple_revocation','database','sessions']);
const rows=[],successes=[];
for(const l of logs){
 let parsed={};try{parsed=JSON.parse(l.message)}catch{}
 const context=attr(l,'context')??parsed.context;
 const worker=attr(l,'worker')??parsed.worker;
 const message=parsed.msg??l.message;
 const isPurge=context==='purgeAccount',isSweep=context==='runDeletionSweep',isRetry=String(message).includes('Essential maintenance needs retry')&&worker==='essential.account_deletion';
 if(worker==='essential.account_deletion'&&String(message).includes('Essential maintenance completed')){
  const summary=attr(l,'summary')??parsed.summary??{};const safe={};for(const k of ['due','purged','inspected','skipped','failed'])if(typeof summary[k]==='number')safe[k]=summary[k];
  successes.push({at:l.timestamp,summary:safe});
 }
 if(!(isPurge||isSweep||isRetry))continue;
 const err=attr(l,'err')??parsed.err??{};
 const rawCode=attr(l,'code')??parsed.code??err.code;
 const code=codes.has(rawCode)?rawCode:(typeof rawCode==='string'&&/^[0-9A-Z]{5}$/.test(rawCode)?rawCode:null);
 const rawStep=attr(l,'step')??parsed.step??err.step;
 const errorContext=typeof err.where==='string'?err.where:typeof err.context==='string'?err.context:'';
 const databaseFunctions=['variant_config_guard_builder_config','finalize_deleted_owner_verses','purge_account_database_v2','media_safety_install_slot_v1','apply_verse_authority_fallback','variant_config_reject_mutation','canonical_erasure_guard_config_v1','canonical_erasure_subject_v1'].filter(name=>new RegExp('\\b'+name+'\\b').test(errorContext));
 rows.push({at:l.timestamp,context:isPurge?'purgeAccount':isSweep?'runDeletionSweep':'essential.account_deletion',line:isRetry?'Essential maintenance needs retry':isPurge?'Cleanup incomplete':'Purge failed',code,step:steps.has(rawStep)?rawStep:null,stepFromPersistedCode:code==='copy_review_required'?'retained_copies':null,databaseFunctions});
}
const currentRows=rows.filter(x=>Date.parse(x.at)>Date.parse(currentLastSuccess));
const counts=arr=>({purgeAccount:arr.filter(x=>x.context==='purgeAccount').length,runDeletionSweep:arr.filter(x=>x.context==='runDeletionSweep').length,essentialRetry:arr.filter(x=>x.line==='Essential maintenance needs retry').length});
const out={at:new Date().toISOString(),window:{start,end},currentLastSuccess,linesFetched:logs.length,limit:5000,truncated:logs.length>=5000,counts:counts(rows),sinceCurrentLastSuccess:counts(currentRows),rows,successes,consecutiveFailuresSinceCurrentLastSuccess:currentRows.filter(x=>x.line==='Essential maintenance needs retry').length};
fs.writeFileSync(BASE+'deletion-runtime-codes.json',JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out));
