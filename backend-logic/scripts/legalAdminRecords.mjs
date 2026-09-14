// Restricted operator workflow. Uses explicit file inputs, never PII arguments
// or stdout. It prepares assessed delivery; it has NO mail or public URL path.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import pg from 'pg';
import dotenv from 'dotenv';
import {writeRestrictedCandidates,preparePrivacyResponse,encryptPrivacyResponse,expirePrivacyDeliveryCopy,privateCaseDirectory} from '../shared/privacyResponse.js';
import {logger} from '../shared/logger.js';
import {resolveEmail} from '../roraArch/contracts/protectedFields.js';
// A sealed account keeps no readable address; the candidate list needs it to find
// notes that name the person only by email. Opened here, passed as an argument,
// never written. Missing keys stop the operation instead of narrowing the list.
async function subjectAddress(db,userId){
 if(userId==null)return null;
 const {rows}=await db.query('SELECT id,email,email_enc FROM rora WHERE id=$1',[userId]);
 if(!rows[0])return null;
 try{return resolveEmail({table:'rora',row:rows[0]});}catch{throw Object.assign(new Error('subject_address_unavailable'),{code:'subject_address_unavailable'});}
}
export async function runAdminRecordOperation(db, spec) {
 const {operation,taskId,actorId,userId,directory}=spec;
 if(operation==='expire-delivery')return expirePrivacyDeliveryCopy(directory);
 const artifactNames={ 'create-task':['task.json'], inventory:['inventory.json'], retrieve:['candidates.json','assessment.json'], 'prepare-delivery':['response.encrypted.json','response.key','delivery.json'] }[operation]||[];
 const priorFiles=new Set();
 if(artifactNames.length){const dir=await privateCaseDirectory(directory);for(const name of artifactNames){try{await fs.lstat(path.join(dir,name));priorFiles.add(name);}catch(e){if(e.code!=='ENOENT')throw e;}}}
 await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
 try {
  await db.query("SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='30s'");
  let result;
  if(operation==='create-task') {
   const {rows}=await db.query('SELECT create_legal_admin_task_v1($1,$2,$3,$4,$5,$6,$7) id',
    [actorId,spec.purpose,userId??null,spec.emailHash??null,spec.caseReference,spec.identityReviewReference,spec.expiresAt]);
   const dir=await privateCaseDirectory(directory);
   await fs.writeFile(path.join(dir,'task.json'),JSON.stringify({taskId:rows[0].id,actorId,userId,purpose:spec.purpose},null,2)+'\n',{flag:'wx',mode:0o600});
   result={state:'task_created',taskId:rows[0].id};
  } else if(operation==='closed-rights') {
   const {rows}=await db.query('SELECT manage_closed_rights_record_v1($1,$2,$3,$4,$5,$6) result',
    [taskId,actorId,spec.caseId,spec.action,spec.revision??null,spec.data]);
   // CLI output reports only state/revision; the index remains restricted.
   result={state:rows[0].result.state??'recorded',revision:rows[0].result.revision};
  } else if(operation==='inventory') {
   const records=[];let after='';
   while(true){const {rows}=await db.query('SELECT * FROM admin_retention_inventory_v1($1,$2,$3,500)',[taskId,actorId,after]);
    const page=rows.map(r=>r.admin_retention_inventory_v1);records.push(...page);if(page.length<500)break;after=page.at(-1).cursor;
   }
   const dir=await privateCaseDirectory(directory);
   await fs.writeFile(path.join(dir,'inventory.json'),JSON.stringify({taskId,records},null,2)+'\n',{flag:'wx',mode:0o600});
   result={state:'restricted_inventory',records:records.length};
  } else if(operation==='review') {
   // One explicit review only. No bulk text destruction or inferred holds.
   const r=spec.review;
   await db.query('SELECT apply_admin_record_review_v1($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
    [taskId,actorId,userId??null,r.kind,r.key,r.hash,r.action,r.replacement??null,r.control,await subjectAddress(db,userId??null)]);
   result={state:'review_applied'};
  } else if(['retrieve','prepare-delivery'].includes(operation)) {
   // Complete DB result, no PostgREST max-rows truncation. The statement timeout
   // fails explicitly rather than silently omitting candidate records.
   const {rows}=await db.query('SELECT * FROM admin_privacy_candidates_v1($1,$2,$3,$4)',[taskId,actorId,userId,await subjectAddress(db,userId)]);
   const bundle={taskId,userId,candidates:rows.map(r=>r.admin_privacy_candidates_v1)};
   if(operation==='retrieve')result=await writeRestrictedCandidates(directory,bundle);
   else {
    const dir=await privateCaseDirectory(directory);
    const assessment=JSON.parse(await fs.readFile(path.join(dir,'assessment.json'),'utf8'));
    // A fresh database snapshot is compared to EVERY assessed hash immediately
    // before constructing the response. New/deleted/changed candidates abort.
    const response=preparePrivacyResponse(bundle,assessment,{expiresAt:spec.expiresAt});
    result=await encryptPrivacyResponse(directory,response);
   }
   await db.query(`INSERT INTO privilege_audit_log(actor_account_id,actor_tier,action_type,target_type,target_id,payload)
     SELECT id,tier,$2,'platform',$3,jsonb_build_object('candidateCount',$4::int,'deliveryState',$5::text) FROM privileged_accounts WHERE id=$1`,
    [actorId,operation==='retrieve'?'privacy_candidates_retrieved':'privacy_delivery_prepared',taskId,bundle.candidates.length,result.state]);
  } else throw new Error('unknown_admin_record_operation');
  await db.query('COMMIT');return result;
 } catch(error){
  await db.query('ROLLBACK');
  // A failed audit/commit must not leave a newly prepared copy deliverable.
  for(const name of artifactNames)if(!priorFiles.has(name))await fs.unlink(path.join(directory,name)).catch(e=>{if(e.code!=='ENOENT')throw e;});
  throw error;
 }

}
async function main(){
 const args=Object.fromEntries(process.argv.slice(2).map(v=>{const i=v.indexOf('=');return [v.slice(2,i),v.slice(i+1)];}));
 if(!['production','rehearsal'].includes(args.target)||!path.isAbsolute(args['env-file']||'')||!path.isAbsolute(args.input||''))throw new Error('explicit_target_env_and_private_input_required');
 const stat=await fs.stat(args.input);if(stat.mode&0o077)throw new Error('input_file_must_be_private_0600');
 const spec=JSON.parse(await fs.readFile(args.input,'utf8'));
 const env=dotenv.parse(await fs.readFile(args['env-file']));const url=new URL(env.DATABASE_URL);
 if(args.target==='production'&&(url.hostname!=='rora-data-vps.tail3e8e6b.ts.net'||url.pathname!=='/postgres'))throw new Error('unexpected_production_target');
 if(args.target==='rehearsal'&&(url.pathname!=='/legal_full_schema'||!['172.20.0.2','127.0.0.1'].includes(url.hostname)))throw new Error('unexpected_rehearsal_target');
 const db=new pg.Client({connectionString:env.DATABASE_URL,connectionTimeoutMillis:10000,application_name:'rora_restricted_record_review'});
 try{await db.connect();const result=await runAdminRecordOperation(db,spec);logger.info({result,context:'legalAdminRecords'},'Restricted operation complete; no message sent');}
 finally{await db.end();}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(error=>{logger.error({err:error,context:'legalAdminRecords'},'Restricted operation failed');process.exitCode=1;});
