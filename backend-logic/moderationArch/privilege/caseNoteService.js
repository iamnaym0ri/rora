import { supabase } from '../../shared/db.js';
export const CASE_NOTES_APPROVED = false;
export const CASE_NOTES_NOTICE = 'Case notes are paused pending approval of their purpose, access and retention. Existing notes remain restricted for rights and retention review.';
export async function runCaseNoteTask({ actor, taskId, userId, action, noteId=null, body=null, pinned=false }, { database=supabase, approved=CASE_NOTES_APPROVED }={}) {
 const fail=(code,message,status=403)=>Object.assign(new Error(message),{code,status});
 if(!approved)throw fail('case_notes_not_approved',CASE_NOTES_NOTICE,409);
 if(!['root','admin','mod'].includes(actor?.tier)||(action==='remove'&&actor.tier==='mod'))throw fail('case_capability_required','This action requires an authorized operator.');
 if(!Number.isSafeInteger(Number(userId))||Number(userId)<1||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(taskId||''))throw fail('case_task_required','Enter the assigned safety-case task.',400);
 if(!['list','create','pin','remove'].includes(action))throw fail('invalid_note_action','Invalid note action.',400);
 if(['pin','remove'].includes(action)&&(!Number.isSafeInteger(Number(noteId))||Number(noteId)<1))throw fail('invalid_note_id','Invalid note.',400);
 if(action==='create'&&(typeof body!=='string'||!body.trim()||body.trim().length>4000))throw fail('invalid_note_body','Use between 1 and 4,000 characters.',400);
 const {data,error}=await database.rpc('case_note_task_v1',{p_task:taskId,p_actor:actor.id,p_user:Number(userId),p_action:action,p_note:noteId==null?null:Number(noteId),p_body:body,p_pinned:Boolean(pinned)});
 if(error)throw fail('case_task_failed','The task or record needs review before this action can continue.',409);
 return data;
}
