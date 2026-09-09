import {beforeEach,expect,test,vi} from 'vitest';
const state=vi.hoisted(()=>({checkpoint:false,steps:[],calls:[],removed:[],media:[{id:'fixture',bucket:'rora-media',object_key:'fixture-key'}],token:'synthetic-token'}));
vi.mock('../roraArch/models/accountDeletionModel.js',()=>({recordStep:async(...args)=>state.steps.push(args)}));
vi.mock('../shared/logger.js',()=>({logger:{warn:()=>{},error:()=>{},info:()=>{}}}));
vi.mock('../mediaArch/cdnPurge.js',()=>({PURGE_OUTCOME:{ACCEPTED:'accepted'},purgeMediaReferences:async()=>({outcome:'failed'})}));
vi.mock('../shared/db.js',()=>({supabase:{
 storage:{from:()=>({remove:async keys=>{state.removed.push(...keys);return {error:null};}})},
 rpc:async(name,args)=>{state.calls.push(name);return {error:null,data:name==='media_removal_checkpoint_v1'?state.checkpoint:name==='claim_media_invalidation_v1'?[]:name==='list_account_legacy_media_v1'?[]:name==='begin_media_storage_removal_v1'?'removing':null};},
 from:table=>{let mutation=false;const q={select:()=>q,eq:()=>q,is:()=>q,order:()=>q,gt:()=>q,
 update:()=>{mutation=true;return q;},maybeSingle:async()=>({data:{inventory_complete:true,copy_actions_complete:true,next_review_at:new Date(Date.now()+86400000).toISOString()},error:null}),
 limit:()=>q,then:resolve=>{const data=mutation?null:state.media;if(!mutation)state.media=[];return resolve({data,error:null});}};return q;}

}}));
const {runCleanupPrerequisites}=await import('../roraArch/services/accountCleanupService.js');
beforeEach(()=>{state.checkpoint=false;state.steps=[];state.calls=[];state.removed=[];state.media=[{id:'fixture',bucket:'rora-media',object_key:'fixture-key'}];});
test('account media step stays failed after Storage removal if purge is pending',async()=>{
 await expect(runCleanupPrerequisites({id:99,cleanup_user_id:7,claim_token:state.token})).rejects.toMatchObject({code:'media_purge_pending'});
 expect(state.removed).toEqual(['fixture-key']);expect(state.steps).toEqual([[99,state.token,'media','media_purge_pending']]);expect(state.calls).not.toContain('finish_media_removal_v1');
});
test('retry succeeds only after the durable purge checkpoint; removed pointer need not be recreated',async()=>{
 state.media=[];state.checkpoint=true;await runCleanupPrerequisites({id:99,cleanup_user_id:7,claim_token:state.token});
 expect(state.calls).toContain('finish_media_removal_v1');expect(state.steps.map(x=>x[2])).toEqual(['media','derived_data','retained_copies']);
});
