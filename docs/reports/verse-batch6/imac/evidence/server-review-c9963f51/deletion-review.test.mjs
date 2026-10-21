// Reviewer probes: real API model over a synthetic RPC boundary; NOT a PostgreSQL execution.
import { beforeEach, expect, test, vi } from 'vitest';
const h=vi.hoisted(()=>({calls:[],error:null}));
vi.mock('../backend-logic/shared/db.js',()=>({supabase:{rpc:async(name,args)=>{
 h.calls.push({name,args}); return {data:[{table:'audience_token_verse_grants',affected:3}],error:h.error};
}}}));
import { purgeUserData } from '../backend-logic/roraArch/models/accountDeletionModel.js';
import { flattenManifest } from '../backend-logic/roraArch/contracts/accountDeletion.js';
import { flattenManifest as priorManifest } from '../../server-review-c9963f51-control/backend-logic/roraArch/contracts/accountDeletion.js';
beforeEach(()=>{h.calls=[];h.error=null;});
const expected={table:'audience_token_verse_grants',column:'granted_by_user_id',disposition:'anonymise'};
test('reviewer Q11 manifest delta is exactly the approved operator reference',()=>{
 const old=priorManifest(),now=flattenManifest();
 expect(now.filter(e=>!old.some(p=>JSON.stringify(p)===JSON.stringify(e)))).toEqual([expected]);
 expect(now.filter(e=>JSON.stringify(e)!==JSON.stringify(expected))).toEqual(old);
});
test('reviewer Q11 real purge model passes new manifest unchanged under original claim identity',async()=>{
 const result=await purgeUserData(10,{requestId:900,token:'isolated-claim'});
 expect(h.calls).toHaveLength(1);expect(h.calls[0]).toEqual({name:'purge_account_database_v2',args:{
 p_request_id:900,p_token:'isolated-claim',p_manifest:flattenManifest(),p_subject_email:null}});
 expect(h.calls[0].args.p_manifest).toContainEqual(expected);expect(result.ok).toBe(true);
 process.stdout.write(JSON.stringify({probe:'Q11 RPC',rpc:h.calls[0].name,entry:expected,manifestCount:h.calls[0].args.p_manifest.length})+'\n');
});
test.each([{},{requestId:900},{token:'isolated-claim'}])('reviewer purge still refuses missing claim %j',async args=>{
 await expect(purgeUserData(10,args)).rejects.toThrow('A purge claim is required');expect(h.calls).toEqual([]);
});
test('reviewer purge propagates database failure without claiming success',async()=>{
 h.error=new Error('isolated rollback');await expect(purgeUserData(10,{requestId:900,token:'isolated-claim'})).rejects.toBe(h.error);
 expect(h.calls).toHaveLength(1);
});
