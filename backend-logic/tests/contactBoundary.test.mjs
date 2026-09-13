import {test,expect,vi} from 'vitest';
vi.mock('../shared/db.js',()=>({supabase:{}}));
vi.mock('../roraArch/models/blockModel.js',()=>({isBlocked:vi.fn()}));
import {filterContactContent,assertContactPersonas,assertContactUsers,assertDirectMessagePersonas} from '../roraArch/services/contactBoundary.js';
import {removeBlockedCallParticipants} from '../roraArch/services/blockedCallCleanup.js';
test('reads use stored subject authority, preserve anonymous public reads and fail closed',async()=>{
 const rows=[{id:1,user_id:99},{id:2,user_id:99}];const db={rpc:vi.fn().mockResolvedValue({data:['2']})};
 expect(await filterContactContent(rows,1,'post',undefined,db)).toEqual([rows[1]]);expect(await filterContactContent(rows,null,'post',undefined,db)).toBe(rows);
 db.rpc.mockResolvedValue({error:{code:'unavailable'}});await expect(filterContactContent(rows,1,'post',undefined,db)).rejects.toMatchObject({code:'contact_authority_unavailable'});
});
test('persona account mapping stays on server and missing mappings cannot authorize contact',async()=>{
 const q={select:()=>q,in:vi.fn().mockResolvedValue({data:[{id:11,user_id:2}]})},db={from:()=>q},check=vi.fn().mockResolvedValue(true);
 await expect(assertContactPersonas(1,[11],db,check)).rejects.toMatchObject({code:'blocked_contact'});expect(check).toHaveBeenCalledWith(1,2);
 q.in.mockResolvedValue({data:[]});await expect(assertContactPersonas(1,[11],db,check)).rejects.toMatchObject({code:'contact_authority_unavailable'});
 await expect(assertContactUsers(1,[2],async()=>{throw Error('outage')})).rejects.toThrow();
});
test('blocked caller removal preserves other participants; failure remains retryable',async()=>{
 const db={rpc:async()=>({data:[{room:'fixture',identity:'sub:11'}]})};const client={listParticipants:async()=>[{identity:'sub:11'},{identity:'sub:21'},{identity:'sub:31'}],removeParticipant:vi.fn()};
 expect(await removeBlockedCallParticipants({db,roomClient:client})).toEqual({completed:1});expect(client.removeParticipant).toHaveBeenCalledWith('fixture','sub:11');
 client.removeParticipant.mockRejectedValue(Error('provider unavailable'));await expect(removeBlockedCallParticipants({db,roomClient:client})).rejects.toThrow();
});

test('Verse direct messages use the recipient account policy and cannot bypass teen defaults with a persona',async()=>{
 const q={select:()=>q,in:async()=>({data:[{id:11,user_id:1},{id:22,user_id:2},{id:23,user_id:2}]})},policy=vi.fn().mockResolvedValue({allowed:false,reason:'friends_only'});
 await expect(assertDirectMessagePersonas(1,[11,22,23],{from:()=>q},policy)).rejects.toMatchObject({code:'dm_policy_blocked',status:403});
 expect(policy).toHaveBeenCalledWith(2,1);policy.mockResolvedValue({allowed:true});await assertDirectMessagePersonas(1,[11,22,23],{from:()=>q},policy);expect(policy).toHaveBeenCalledTimes(2);
});
