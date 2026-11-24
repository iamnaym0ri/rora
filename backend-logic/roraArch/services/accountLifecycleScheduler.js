import {runLearningCleanup} from './learningCleanupService.js';
import {removeBlockedCallParticipants} from './blockedCallCleanup.js';
import { supabase } from '../../shared/db.js';
import { runDeletionSweep } from './accountDeletionService.js';
import { cleanupReliableActionReceipts, cleanupPushRetention } from './mobileRetentionService.js';
import { runModerationMediaMaintenance } from '../../moderationArch/moderation/mediaReviewRecovery.js';
import { logger } from '../../shared/logger.js';
import { recordWorkerStarted, recordWorkerSucceeded, recordWorkerFailed, recordWorkerAwaitingReview } from '../../verseArch/configCore/workerObservability.js';
import { createMaintenanceOperatorAlert } from './maintenanceOperatorAlert.js';

// PS-LEGAL-API-DEL-ALERT: completed deletions awaiting the operator's verification (counts only). REFINEMENT #2752:
// since the automatic check, only exceptions count (copies found, an unreadable check, a legal hold, a child-safety
// record); a deletion waiting for a documented copy window is normal.
export const REVIEW_PENDING = 'deletion_review_pending';
const RETENTION = ['prune_legal_expired_records_v1', 'prune_signup_eligibility_v1',
 'prune_reviewed_admin_records_v1', 'prune_closed_rights_records_v1', 'prune_audience_snapshots_v1', 'prune_safety_media_holds_v1'];
async function rpc(name, args={}) {
 const {data,error}=await supabase.rpc(name,args);
 if(error||data?.failed) throw Object.assign(new Error('Essential maintenance failed'),{code:error?.code||data?.errorCode||'essential_job_failed'});
 return data;
}
export function essentialJobs(sweep=runDeletionSweep) {
 return [...RETENTION.map(name=>({name:name.replace(/^prune_|_v1$/g,''),run:()=>rpc(name,
  ['prune_reviewed_admin_records_v1','prune_closed_rights_records_v1'].includes(name)?{p_limit:100}:{})})),
  {name:'account_deletion',run:sweep}, {name:'blocked_calls',run:removeBlockedCallParticipants}, {name:'learning_cleanup',run:()=>runLearningCleanup()},
  {name:'action_receipts',run:()=>cleanupReliableActionReceipts()}, {name:'push_retention',run:()=>cleanupPushRetention()},
  // PS-SAFE-API-002: re-create jobs a failed enqueue never wrote, then wake the
  // worker for existing jobs EVEN IF re-creation failed (the run still fails).
  {name:'moderation_media',run:()=>runModerationMediaMaintenance()},
  // CHILD-SAFETY-L1 (iMac review PS-SAFE-API-710/711/712): finish incomplete
  // known-content matches from their stored records and deliver owner alerts.
  // Returns no counts, so the public worker summary never reveals match activity.
  // PS-SAFE-API-012: re-send a TAKE IT DOWN alert that failed at intake (no counts out).
  {name:'takedown_alerts',run:async()=>{const {retryTakedownAlerts}=await import('./takedownRequestService.js');return retryTakedownAlerts();}},
  // PS-SAFE-API-011: held text undecided past 14 days expires (the sender is
  // told), failed notices are re-sent, decision records past a year are deleted.
  // No counts out.
  {name:'held_texts',run:async()=>{const {runHeldTextMaintenance}=await import('../../moderationArch/textSafety/heldTextService.js');return runHeldTextMaintenance();}},
  // PS-AGE-API-904: parent-link invitations past 7 days expire; a link whose teen is
  // no longer a known minor, or whose parent is no longer an adult account in good
  // standing, ends (both told). No counts out.
  {name:'parent_links',run:async()=>{const {runParentLinkMaintenance}=await import('./parentLinkService.js');return runParentLinkMaintenance();}},
  // CS-3 (PS-SAFE-API-908): the same job retries a child-safety conversation preservation that failed in its
  // trigger (migration PLATFORM_SWEEP 18). Both always run; the first failure is the job's answer. No counts out.
  {name:'known_content_recovery',run:async()=>{const {recoverKnownContentMatches}=await import('../../mediaArch/knownContent/matchHandling.js');
    const {retryConversationPreservations}=await import('../../moderationArch/childSafety/conversationPreservation.js');
    let failure=null;
    try{await recoverKnownContentMatches();}catch(error){failure=error;}
    try{await retryConversationPreservations();}catch(error){failure=failure||error;}
    // Round 2.2.6 S-03: an automated CyberTipline report stopped mid-way is finished or handed to the owner
    // (only while the NCMEC reporter is configured; it never sends from storage).
    try{const {activeReporter}=await import('../../mediaArch/knownContent/reporters/index.js');const reporter=activeReporter();
      if(typeof reporter.recover==='function'){const r=await reporter.recover();if(r?.unavailable)throw Object.assign(new Error('NCMEC report state unavailable'),{code:'ncmec_state_unavailable'});}}
    catch(error){failure=failure||error;}
    if(failure)throw failure;
    return {};}},
  // CS-6 item 5 (PS-SAFE-API-912; migration PLATFORM_SWEEP 24): the rolling re-check of stored media against the
  // known-content lists. Does nothing while its switch is OFF (the default until the owner's grant). No counts out.
  {name:'media_recheck',run:async()=>{const {runMediaRecheck}=await import('../../mediaArch/recheck/mediaRecheck.js');return runMediaRecheck();}},
  // REFINEMENT #2692: the upcoming Terms and Privacy Policy take effect by themselves at 00:00 UTC on their effective
  // date (one compare-and-swap of legal_current_documents); a due but blocked switch fails this job and alerts.
  {name:'legal_activation',run:async()=>{const {runScheduledLegalActivation}=await import('./legalActivationService.js');return runScheduledLegalActivation();}}];
}
// Operational readiness is exercised by authenticated RPCs, durable leases and
// each job's schema/storage/claim gates. Failure of one job never disables the
// independent expiry jobs. Future-document/optional-processing gates are separate.
export function startAccountLifecycleScheduler({enabled=process.env.RORA_ACCOUNT_LIFECYCLE_SCHEDULER!=='false',
 sweep=runDeletionSweep, jobs=essentialJobs(sweep), lease=rpc, intervalMs=60_000, log=logger, attention=createMaintenanceOperatorAlert({log})}={}) {
 if(!enabled) return {enabled:false,stop(){}};
 let running=false, stopped=false, reviewWarnedDay=null;
 const tick=async()=>{
  if(running||stopped)return;running=true;
  try {for(const job of jobs) {
   if(stopped)break;
   const name=`essential.${job.name}`;
   let claim,renewal,lost=false;
   try {
    claim=await lease('essential_worker_v1',{p_name:name,p_action:'claim'});
    if(!claim)continue;
    recordWorkerStarted(name);
    renewal=setInterval(()=>{void lease('essential_worker_v1',{p_name:name,p_action:'renew',p_token:claim.token}).catch(()=>{lost=true;});},30_000);renewal.unref?.();
    const result=await job.run();
    if(lost||result?.failed>0||result?.pending>0||(job.name==='account_deletion'&&Number(result?.due||0)>Number(result?.purged||0))) throw Object.assign(new Error('Cleanup remains pending'),{code:'essential_cleanup_pending'});
    // PS-LEGAL-API-DEL-ALERT (round 2.2.6): a deletion that completed but awaits the operator's verification is not a
    // healthy end state. The job stays failed with its own code until every item is verified. The owner was told once
    // when the review was first needed (the durable verification alert), so this code sends no repeat maintenance mail.
    if(job.name==='account_deletion'&&Number(result?.awaitingReview||0)>0) throw Object.assign(new Error('Deletion verification awaits review'),{code:REVIEW_PENDING});
    const summary=Object.fromEntries(Object.entries(result||{}).filter(([key,value])=>/^[a-zA-Z]+$/.test(key)&&typeof value==='number'));
    await lease('essential_worker_v1',{p_name:name,p_action:'succeeded',p_token:claim.token,p_summary:summary});
    recordWorkerSucceeded(name,{processed:summary.purged??summary.completed??0});
    attention.succeeded(name);
    log.info({worker:name,summary},'Essential maintenance completed');
   } catch(error) {
    const code=/^[a-zA-Z0-9_]{1,80}$/.test(error?.code||'')?error.code:'essential_job_failed';
    // List 03 part 4: a review-pending deletion shows as awaiting_review on /health, not failed (the lease below
    // still records the failure code, so the durable state and the alerting rules are unchanged).
    if(code===REVIEW_PENDING)recordWorkerAwaitingReview(name,{error:new Error(code)});else recordWorkerFailed(name,{error:new Error(code)});
    if(claim) await lease('essential_worker_v1',{p_name:name,p_action:'failed',p_token:claim.token,p_summary:{code}}).catch(()=>{});
    // An open exception was announced once by its own alert; it is a warning at most once a day (REFINEMENT #2752),
    // so it never reaches the error tracker or fills the logs every minute.
    if(code===REVIEW_PENDING){const day=new Date().toISOString().slice(0,10);
     if(reviewWarnedDay!==day&&typeof log.warn==='function'){reviewWarnedDay=day;log.warn({worker:name,code},'Completed deletion needs attention in the admin portal');}}
    else log.error({worker:name,code},'Essential maintenance needs retry; inspect essential_worker_state and cleanup steps');
    // PS-LEGAL-API-041: a job that keeps failing reaches the operator inbox (never awaited here). A review-pending
    // deletion was already announced by its own durable alert; it neither repeats nor resets a failure streak.
    if(code!==REVIEW_PENDING) void attention.failed(name,code);
   } finally {clearInterval(renewal);}
  }}finally{running=false;}
 };
 const timer=setInterval(()=>void tick(),Math.max(1000,intervalMs));timer.unref?.();void tick();
 return {enabled:true,tick,stop(){stopped=true;clearInterval(timer);}};
}
