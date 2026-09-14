// Contact details require a specific assigned, verified task. A moderator's
// general account-history capability grants neither address reads nor search.
import { emailIndexCandidates, normalizeEmail, protectedFieldsMode, resolveEmail } from "../../roraArch/contracts/protectedFields.js";

// A task's lookup scope is a keyed blind index of the address (new tasks) or,
// for tasks created before the index existed, an unkeyed sha256 of it.
function contactScopeMatches(address, stored) {
  const value = String(stored || "");
  if (!value) return false;
  if (value.startsWith("bidx.")) return emailIndexCandidates(normalizeEmail(address)).includes(value);
  return createHash('sha256').update(address).digest('hex') === value;
}
import { createHash } from 'node:crypto';
import { supabase } from '../../shared/db.js';
import { recordAuditEventRequired } from './privilegeAuditService.js';
export const CONTACT_LOOKUP_APPROVED = false;
const fail=(code,message,status=403)=>Object.assign(new Error(message),{code,status});
export async function lookupTaskContact({ actor, session, taskId, email, userId, stepUpVerified, ipAddress }, {
  database=supabase, audit=recordAuditEventRequired, approved=CONTACT_LOOKUP_APPROVED, now=new Date(),
}={}) {
  if (!['admin','root'].includes(actor?.tier)) throw fail('contact_capability_required','This task requires an authorized administrator.');
  if (!stepUpVerified) throw fail('step_up_required','Verify your administrator session for this task.');
  if (!approved) throw fail('contact_lookup_not_approved','Contact lookup is paused pending its access review.',409);
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(taskId || '')) throw fail('invalid_task','Use a valid assigned task.',400);
  const { data: task, error }=await database.from('legal_admin_tasks').select('id,actor_account_id,purpose,subject_user_id,lookup_email_hash,identity_review_reference,expires_at,closed_at').eq('id',taskId).maybeSingle();
  if(error)throw fail('task_authority_unavailable','The task authority is unavailable.',503);
  if(!task||task.actor_account_id!==actor.id||task.closed_at||!Number.isFinite(Date.parse(task.expires_at))||Date.parse(task.expires_at)<=now.getTime()
    ||!task.identity_review_reference||!['account_recovery','privacy_request','age_correction'].includes(task.purpose))throw fail('task_not_authorized','This task does not authorize contact access.');
  const address=typeof email==='string'?email.trim().toLowerCase():'';
  if(address){
    if(address.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)||userId!=null)throw fail('invalid_contact_lookup','Provide one exact email or account id.',400);
    if(!contactScopeMatches(address, task.lookup_email_hash))throw fail('task_scope_mismatch','The lookup is outside this task.');
  }else if(!Number.isSafeInteger(Number(userId))||Number(userId)<=0||Number(userId)!==Number(task.subject_user_id))throw fail('task_scope_mismatch','The account is outside this task.');
  const evidence={actorAccountId:actor.id,actorTier:actor.tier,sessionId:session.id,ipAddress,stepUpVerified:true,targetType:'platform',targetId:task.id,payload:{purpose:task.purpose}};
  await audit({...evidence,actionType:'user_contact_lookup_requested'});
  // The address may be sealed. An exact address is found through the keyed
  // index (every configured key) and, only while readable addresses are still
  // authoritative, the readable column, exactly and ignoring case. The
  // address is opened here, after the task authorized the lookup.
  const mode=protectedFieldsMode();
  const readAccount=async(narrow)=>{
    const result=await narrow(database.from('rora').select('id,username,email,email_enc').limit(1)).maybeSingle();
    if(result.error)throw fail('contact_lookup_failed','The contact lookup could not complete.',503);
    return result.data||null;
  };
  let account=null;
  if(address){
    if(mode!=='off')account=await readAccount((query)=>query.in('email_bidx',emailIndexCandidates(normalizeEmail(address))));
    if(!account&&mode!=='sealed')account=await readAccount((query)=>query.ilike('email',address.replace(/[\\%_]/g,'\\$&')));
  }else account=await readAccount((query)=>query.eq('id',Number(userId)));
  let contact=null;
  if(account){
    try{contact={id:account.id,username:account.username,email:resolveEmail({table:'rora',row:account,mode})};}
    catch{throw fail('contact_lookup_failed','The contact lookup could not complete.',503);}
  }
  await audit({...evidence,actionType:'user_contact_lookup_completed',payload:{purpose:task.purpose,matched:Boolean(contact)}});
  return contact;
}
