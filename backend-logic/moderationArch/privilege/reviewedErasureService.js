import {supabase} from '../../shared/db.js';
import {purgeAccount} from '../../roraArch/services/accountDeletionService.js';
import {assertLegalReleaseReady} from '../../../shared/legal/releaseGuard.mjs';
// Both portal and control-plane use the same lifecycle/copy/staff-record gates.
export async function executeReviewedErasure(userId,{database=supabase,purge=purgeAccount,ready=assertLegalReleaseReady}={}){
 ready();
 const {data:request,error}=await database.from('account_deletion_requests').select('*')
  .eq('cleanup_user_id',userId).in('status',['pending','purging']).lte('purge_after',new Date().toISOString()).maybeSingle();
 if(error)throw error;
 if(!request)throw Object.assign(new Error('A reviewed deletion request must be due before permanent cleanup. Use the privacy case or underage review workflow first.'),{status:409,code:'reviewed_deletion_required',preEffect:true});
 const result=await purge(request);
 if(!result.ok)throw Object.assign(new Error('Cleanup did not complete. The account remains hidden; review the cleanup task and retry.'),{status:409,code:result.reason||'cleanup_incomplete'});
 return {userId:String(userId),erased:true,requestId:request.id};
}
