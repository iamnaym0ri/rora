// Restricted operator CLI. No public intake mutation or message/report transport.
import fs from 'node:fs/promises';import path from 'node:path';import {fileURLToPath} from 'node:url';
import * as workflow from '../shared/legalCaseWorkflow.js';import {privateCaseDirectory} from '../shared/privacyResponse.js';import {openRiskDatabase} from './repairRiskContracts.mjs';import {logger} from '../shared/logger.js';
const subjectTypes={rora_posts:'post',main_messages:'main_dm_message',dm_messages:'verse_dm_message',verse_chat_messages:'verse_chat_message',user_profiles:'user_profile',verse_sub_accounts:'verse_profile'};
const ref=value=>{if(typeof value!=='string'||!value.trim()||value.length>300||/[\r\n]/.test(value))throw Error('restricted_reference_required');return value;};
export function caseAuthority(db){const rpc=async(sql,args)=>(await db.query(sql,args)).rows[0].value;return{
 holdAccount:(id,reason)=>rpc('SELECT hold_account_eligibility_v1($1,$2) value',[id,reason]),closeAccount:(id,restriction,reference)=>rpc('SELECT close_confirmed_underage_account_v1($1,$2,$3) value',[id,restriction,reference]),correctAccount:(id,date,restriction)=>rpc('SELECT review_account_birthday_v1($1,$2,$3) value',[id,date,restriction]),correctQueuedClosure:(id,date,restriction,reference)=>rpc('SELECT correct_queued_eligibility_closure_v1($1,$2,$3,$4) value',[id,date,restriction,reference]),
};}
export async function runLegalCaseOperation(db,spec){
 if(!(await db.query("SELECT id FROM privileged_accounts WHERE id=$1 AND status='active' AND tier IN ('root','admin')",[spec.actorId])).rowCount)throw Error('case_operator_required');
 const directory=await privateCaseDirectory(spec.directory);
 if(spec.operation==='receive'){const item=workflow.intakeCase(spec);await workflow.appendCaseSnapshot(directory,item);return {reference:item.reference,status:item.status};}
 if(spec.operation==='draft'){
  const item=(await workflow.readCaseSnapshots(directory)).filter(x=>x.reference===spec.caseReference).at(-1);if(!item)throw Error('case_not_found');
  await fs.writeFile(path.join(directory,`${item.reference}-${Date.now()}-draft.json`),JSON.stringify(workflow.responseDraft(item,spec.kind),null,2),{mode:0o600,flag:'wx'});return {state:'private_draft_not_sent'};
 }
 const item=await workflow.updateCaseSnapshot(directory,spec.caseReference,async previous=>{
  const authority=caseAuthority(db);
  switch(spec.operation){
   case 'qualify':return workflow.qualifyRemoval(previous,spec);
   case 'deadline':return workflow.setRightsDeadline(previous,spec);
   case 'age-finding':return workflow.applyUnderageFinding(previous,spec,authority);
   case 'age-closure':return workflow.closeReviewedUnderageAccount(previous,spec,authority);
   case 'age-correction':return workflow.correctReviewedAgeFinding(previous,spec,authority);
   case 'reopen':return workflow.reopenPrivacyCase(previous,spec);
   case 'close':if(previous.removal&&!previous.removal.complete)throw Error('purge_and_copy_verification_pending');return workflow.closeCase(previous,spec);
   case 'safety-review':{
    if(previous.category!=='safety'||typeof spec.actualKnowledge!=='boolean'||typeof spec.providerCovered!=='boolean')throw Error('human_safety_assessment_required');
    const assessmentRef=ref(spec.assessmentRef),nextReviewAt=new Date(spec.nextReviewAt).toISOString();
    if(Date.parse(nextReviewAt)<=Date.now()||Date.parse(nextReviewAt)>Date.now()+86400000)throw Error('prompt_safety_review_required');
    return {...previous,status:'human_safety_review',actualKnowledge:spec.actualKnowledge,providerCovered:spec.providerCovered,reporting:spec.actualKnowledge&&spec.providerCovered?'report_as_soon_as_reasonably_possible':'assessment_recorded',nextReviewAt,events:[...previous.events,{action:'safety_review',assessmentRef,at:new Date().toISOString()}]};
   }
   case 'record-safety-report':{
    if(previous.actualKnowledge!==true||previous.providerCovered!==true)throw Error('reviewed_reporting_duty_required');
    if(!Array.isArray(spec.objectIds)||spec.objectIds.length>100)throw Error('bounded_exact_objects_required');ref(spec.reportReference);ref(spec.assessmentRef);
    const reported=Date.parse(spec.reportedAt),review=Date.parse(spec.reviewAt);
    if(!Number.isFinite(reported)||reported>Date.now()||reported<Date.now()-366*86400000||!Number.isFinite(review)||review<=Date.now()||review>Date.now()+30*86400000)throw Error('reviewed_actual_report_required');
    await db.query('BEGIN');try{for(const object of spec.objectIds)await db.query('SELECT preserve_safety_media_v1($1,$2,$3,$4,$5,$6,$7)',[previous.reference,spec.actorId,object,spec.assessmentRef,spec.reportReference,spec.reportedAt,spec.reviewAt]);await db.query('COMMIT');}catch(e){await db.query('ROLLBACK');throw e;}
    return {...previous,reporting:'human_report_receipt_recorded',reportReference:spec.reportReference,reportedAt:spec.reportedAt,nextReviewAt:spec.reviewAt};
   }
   case 'remove-known-copies':{
    if(!['intimate_image','safety'].includes(previous.category)||previous.category==='intimate_image'&&previous.verification!=='valid_covered_request')throw Error('reviewed_safety_removal_required');
    ref(spec.assessmentRef);if(!Array.isArray(spec.objectIds)||!spec.objectIds.length||spec.objectIds.length>100)throw Error('bounded_exact_objects_required');
    await db.query('BEGIN');try{
     await db.query("SET LOCAL lock_timeout='5s';SET LOCAL statement_timeout='15s'");
     // Only technical hashes/references: no private message body or claimant ID.
     const {rows:uses}=await db.query(`WITH hashes AS(SELECT sha256 FROM media_upload_stages WHERE object_id=ANY($1::uuid[])), objects AS(SELECT id,bucket,object_key,owner_user_id FROM owned_media_objects WHERE id=ANY($1::uuid[]) OR id IN(SELECT object_id FROM media_upload_stages WHERE sha256 IN(SELECT sha256 FROM hashes))) SELECT DISTINCT r.source_table,r.source_id,o.owner_user_id FROM objects o JOIN media_storage_references r USING(bucket,object_key) WHERE r.active LIMIT 501`,[spec.objectIds]);
     if(!uses.length||uses.length>500||uses.some(use=>!subjectTypes[use.source_table]))throw Error('manual_exact_use_review_required');
     const removed=[];
     for(const use of uses){const type=subjectTypes[use.source_table],id=String(use.source_id);const old=(await db.query('SELECT *,updated_at::text AS revision FROM moderation_subject_state WHERE subject_type=$1 AND subject_id=$2 FOR UPDATE',[type,id])).rows[0];
      if(old?.metadata?.safetyCase){
       if(old.metadata.safetyCase!==previous.reference||!old.metadata.safetyPrior)throw Error('independent_safety_case_review_required');
       removed.push({type,id,revision:old.revision,...old.metadata.safetyPrior});continue;
      }
      const prior={previousVisibility:old?.visibility_state||'visible',previousDecision:old?.decision_state||'clean',previousReasons:old?.reason_codes||[]};
      const state=(await db.query(`INSERT INTO moderation_subject_state(subject_type,subject_id,origin_architecture,owner_user_id,visibility_state,decision_state,reason_codes,actioned_by,metadata) VALUES($1,$2,$3,$4,'removed','actioned','["illegal_content"]',$5,jsonb_build_object('safetyCase',$6::text,'safetyPrior',$7::jsonb)) ON CONFLICT(subject_type,subject_id) DO UPDATE SET visibility_state='removed',decision_state='actioned',reason_codes=moderation_subject_state.reason_codes||'"illegal_content"'::jsonb,actioned_by=EXCLUDED.actioned_by,metadata=moderation_subject_state.metadata||EXCLUDED.metadata,updated_at=clock_timestamp() RETURNING updated_at::text revision`,[type,id,type.startsWith('verse_')?'verse':'main',use.owner_user_id,spec.actorId,previous.reference,JSON.stringify(prior)])).rows[0];removed.push({type,id,revision:state.revision,...prior});
     }
     const generation=(await db.query('SELECT enqueue_media_invalidation_v1() generation')).rows[0].generation;await db.query('COMMIT');
     return {...previous,status:'removal_pending',removal:{generation,complete:false,uses:removed,assessmentRef:spec.assessmentRef,copyScope:'registered equal hashes plus exact supplied objects; operator reviews additional known copies'},nextReviewAt:new Date(Date.now()+3600000).toISOString()};
    }catch(e){await db.query('ROLLBACK');throw e;}
   }
   case 'removal-progress':{
    if(!previous.removal?.generation)throw Error('removal_not_started');
    const progress=(await db.query('SELECT media_delivery_progress_v1($1) progress',[previous.removal.generation])).rows[0].progress;
    const copiesRef=ref(spec.copiesRef),absenceRef=ref(spec.absenceRef);
    return {...previous,removal:{...previous.removal,progress,copiesRef,absenceRef,complete:progress?.complete===true},status:progress?.complete===true?'removed_review_response':'removal_pending'};
   }
   case 'correct-removal':{
    ref(spec.assessmentRef);if(!previous.removal?.uses?.length)throw Error('case_removal_required');
    await db.query('BEGIN');try{for(const use of previous.removal.uses){const result=await db.query(`UPDATE moderation_subject_state SET visibility_state=$3,decision_state=$4,reason_codes=$5,metadata=metadata-'safetyCase'-'safetyPrior',updated_at=clock_timestamp() WHERE subject_type=$1 AND subject_id=$2 AND updated_at=$6::timestamptz AND metadata->>'safetyCase'=$7`,[use.type,use.id,use.previousVisibility,use.previousDecision,JSON.stringify(use.previousReasons),use.revision,previous.reference]);if(result.rowCount!==1)throw Error('independent_moderation_changed_review_required');}await db.query('COMMIT');}catch(e){await db.query('ROLLBACK');throw e;}
    return {...previous,status:'correction_applied',removal:{...previous.removal,complete:false},events:[...previous.events,{action:'reviewed_removal_correction',assessmentRef:spec.assessmentRef,at:new Date().toISOString()}]};
   }
   default:throw Error('unknown_case_operation');
  }
 });return {reference:item.reference,status:item.status,complete:item.removal?.complete};
}
async function main(){const arg=process.argv.find(x=>x.startsWith('--input='))?.slice(8);if(!path.isAbsolute(arg||''))throw Error('absolute_private_input_required');const info=await fs.lstat(arg);if(!info.isFile()||info.isSymbolicLink()||info.mode&0o077)throw Error('private_0600_input_required');const db=await openRiskDatabase();try{await db.query("SET statement_timeout='15s';SET lock_timeout='5s'");const result=await runLegalCaseOperation(db,JSON.parse(await fs.readFile(arg,'utf8')));logger.info({result,context:'legalCase'},'Case operation complete; drafts and report receipts require human action');}finally{await db.end();}}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(err=>{logger.error({err,context:'legalCase'},'Case operation failed');process.exitCode=1;});
