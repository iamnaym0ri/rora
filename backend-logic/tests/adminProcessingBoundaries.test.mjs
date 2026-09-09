import {expect,test,vi} from 'vitest';
vi.mock('../shared/db.js',()=>({supabase:{}}));
vi.mock('../roraArch/services/accountDeletionService.js',()=>({purgeAccount:vi.fn()}));
import {runCaseNoteTask} from '../moderationArch/privilege/caseNoteService.js';
import {executeReviewedErasure} from '../moderationArch/privilege/reviewedErasureService.js';
const actor={id:'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',tier:'mod'},taskId='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
test('paused notes, missing task and insufficient removal capability never reach database RPC',async()=>{
 const rpc=vi.fn();
 await expect(runCaseNoteTask({actor,taskId,userId:1,action:'list'},{database:{rpc}})).rejects.toMatchObject({code:'case_notes_not_approved'});
 await expect(runCaseNoteTask({actor,userId:1,action:'create',body:'case fact'},{database:{rpc},approved:true})).rejects.toMatchObject({code:'case_task_required'});
 await expect(runCaseNoteTask({actor,taskId,userId:1,action:'remove',noteId:2},{database:{rpc},approved:true})).rejects.toMatchObject({code:'case_capability_required'});
 expect(rpc).not.toHaveBeenCalled();
});
test('an approved note action passes the verified actor and exact task to atomic SQL, not client-supplied author metadata',async()=>{
 const rpc=vi.fn(async()=>({data:{note:{id:2}},error:null}));
 await expect(runCaseNoteTask({actor,taskId,userId:1,action:'create',body:'case fact',author:'spoofed'},{database:{rpc},approved:true})).resolves.toEqual({note:{id:2}});
 expect(rpc).toHaveBeenCalledWith('case_note_task_v1',expect.objectContaining({p_actor:actor.id,p_task:taskId,p_user:1,p_action:'create'}));
});
test('record authority errors prevent a successful mutation response',async()=>{
 await expect(runCaseNoteTask({actor,taskId,userId:1,action:'pin',noteId:2},{approved:true,database:{rpc:async()=>({error:{message:'held'}})}})).rejects.toMatchObject({code:'case_task_failed'});
});
function database(data){const q={select:()=>q,eq:()=>q,in:()=>q,lte:()=>q,maybeSingle:async()=>({data,error:null})};return{from:vi.fn(()=>q)};}
test('ordinary portal and control-plane erasure cannot bypass legal readiness or missing reviewed request',async()=>{
 const db=database(null),purge=vi.fn();await expect(executeReviewedErasure(1,{database:db,purge,ready:()=>{throw Object.assign(new Error('blocked'),{code:'legal_release_not_ready'});}})).rejects.toMatchObject({code:'legal_release_not_ready'});expect(db.from).not.toHaveBeenCalled();
 await expect(executeReviewedErasure(1,{database:db,purge,ready:()=>{}})).rejects.toMatchObject({code:'reviewed_deletion_required',preEffect:true});expect(purge).not.toHaveBeenCalled();
});
test('a due request still must pass the shared external-copy/staff-record worker; incomplete cleanup is not reported erased',async()=>{
 const request={id:7,cleanup_user_id:1},db=database(request),purge=vi.fn(async()=>({ok:false,reason:'admin_records_review_required'}));
 await expect(executeReviewedErasure(1,{database:db,purge,ready:()=>{}})).rejects.toMatchObject({code:'admin_records_review_required'});
 purge.mockResolvedValueOnce({ok:true});await expect(executeReviewedErasure(1,{database:db,purge,ready:()=>{}})).resolves.toEqual({userId:'1',erased:true,requestId:7});expect(purge).toHaveBeenLastCalledWith(request);
});
