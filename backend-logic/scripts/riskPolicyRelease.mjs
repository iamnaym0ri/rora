// Invoked only through verifyRiskRollout --policy-input=<private owner receipt>.
// Preparing the notice is separate from serving/selecting it and optional processing.
import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';import {openRiskDatabase} from './repairRiskContracts.mjs';
const catalogPath=new URL('../../shared/legal/catalog.json',import.meta.url),releasePath=new URL('../../shared/legal/release.json',import.meta.url);
const candidate='privacy:2026-09-12.r7:8724ced99a5003a0';
export async function runRiskPolicyOperation(input,{openDatabase=openRiskDatabase,catalogFile=catalogPath,releaseFile=releasePath}={}){
 const info=fs.lstatSync(input);if(!info.isFile()||info.isSymbolicLink()||(info.mode&0o077))throw Error('private_owner_receipt_required');
 const spec=JSON.parse(fs.readFileSync(input)),catalog=JSON.parse(fs.readFileSync(catalogFile)),release=JSON.parse(fs.readFileSync(releaseFile));
 if(spec.approved!==true||spec.privacy!==candidate||spec.operator!=='Joshua Nyamori'||!spec.approvalReference)throw Error('exact_policy_owner_approval_required');
 const doc=catalog.documents[candidate];if(createHash('sha256').update(doc.contentText).digest('hex')!==doc.sha256)throw Error('candidate_integrity_failed');
 const selection={terms:release.intendedSelection.terms,privacy:candidate},db=await openDatabase();
 try{
  await db.query('BEGIN');await db.query("SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='15s'; SELECT pg_advisory_xact_lock(hashtextextended('rora-legal-schema-release',0))");
  const notice=(await db.query('SELECT * FROM legal_upcoming_notice WHERE singleton FOR UPDATE')).rows[0];
  if(spec.operation==='prepare-notice'){
   if(notice.privacy_id!==candidate&&(notice.published_at||notice.notified_at||notice.effective_date))throw Error('established_notice_requires_review_preserve_original_dates');
   await db.query('UPDATE legal_upcoming_notice SET privacy_id=$1,terms_id=$2 WHERE singleton',[candidate,selection.terms]);
   release.intendedSelection=selection;release.documentHashes.privacy=doc.sha256;
   // No effective date, activation or readiness attestation is manufactured.
   await db.query('COMMIT');fs.writeFileSync(releaseFile,JSON.stringify(release,null,2)+'\n');return{state:'notice_prepared_owner_deploy_required',selection};
  }
  if(spec.operation==='record-notice'){
   if(notice.privacy_id!==candidate||release.intendedSelection.privacy!==candidate||!spec.publicationEvidence||!spec.notificationEvidence)throw Error('actual_matching_notice_evidence_required');
   let recorded=notice;
   if(notice.effective_date){if(Date.parse(notice.published_at)!==Date.parse(spec.publishedAt)||Date.parse(notice.notified_at)!==Date.parse(spec.notifiedAt))throw Error('established_notice_cannot_be_restarted');}
   else recorded=(await db.query('SELECT (record_legal_notice_v1($1,$2)).*',[spec.publishedAt,spec.notifiedAt])).rows[0];
   await db.query('COMMIT');return{state:'actual_notice_recorded',effectiveDate:recorded.effective_date,selection};
  }
  if(spec.operation==='prepare-selection'){
   if(notice.privacy_id!==candidate||!notice.effective_date||!notice.published_at||!notice.notified_at)throw Error('established_matching_notice_required');
   const date=typeof notice.effective_date==='string'?notice.effective_date:new Date(notice.effective_date).toISOString().slice(0,10);
   if(date>new Date().toISOString().slice(0,10))throw Error('notice_period_not_elapsed');
   // Prerequisites are evidence references, never defaults copied from a false
   // flag. Operator-controlled prerequisites remain individually explicit.
   for(const key of Object.keys(release.requirements))if(release.requirements[key]!==true&&(!spec.requirementEvidence?.[key]||typeof spec.requirementEvidence[key]!=='string'))throw Error('missing_release_evidence_'+key);
   catalog.current=selection;catalog.documents[candidate].effectiveDate=date;catalog.documents[selection.terms].effectiveDate=date;release.intendedSelection=selection;release.documentHashes.privacy=doc.sha256;release.effectiveDate=date;release.activationAllowed=true;
   for(const key of Object.keys(release.requirements))release.requirements[key]=true;
   // Historical content bodies and recorded acceptances are untouched. The
   // current selector changes in the controlled application/SQL window below.
   await db.query('ROLLBACK');fs.writeFileSync(catalogFile,JSON.stringify(catalog,null,2)+'\n');fs.writeFileSync(releaseFile,JSON.stringify(release,null,2)+'\n');return{state:'selection_prepared_controlled_rollout_required',selection,effectiveDate:date};
  }
  if(spec.operation==='activate-selection'){
   if(!release.activationAllowed||catalog.current.privacy!==candidate||release.intendedSelection.privacy!==candidate)throw Error('prepared_selected_release_required');
   const {assertLegalReleaseReady}=await import('../../shared/legal/releaseGuard.mjs');assertLegalReleaseReady({verifySources:true});
   if(notice.privacy_id!==candidate||notice.terms_id!==selection.terms||!notice.published_at||!notice.notified_at||!notice.effective_date||String(notice.effective_date).slice(0,10)>new Date().toISOString().slice(0,10))throw Error('notice_not_due');
   await db.query('UPDATE legal_current_documents SET terms_id=$1,privacy_id=$2 WHERE singleton',[selection.terms,candidate]);await db.query('COMMIT');return{state:'selection_activated_verify_served_documents',selection};
  }
  throw Error('unknown_policy_operation');
 }catch(error){await db.query('ROLLBACK');throw error;}finally{await db.end();}
}
