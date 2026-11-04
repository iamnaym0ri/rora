import { beforeEach, expect, test, vi } from 'vitest';
const f=vi.hoisted(()=>({value:0,error:null,rpc:vi.fn()}));
vi.mock('../shared/db.js',()=>({supabase:{
  from(){return {select(){return this;},limit:async()=>({data:[],error:null})};},
  rpc:f.rpc,
}}));
vi.mock('../shared/supabaseAdmin.js',()=>({supabaseAdmin:{}}));
vi.mock('../shared/logger.js',()=>({logger:{warn(){},error(){},debug(){},info(){}}}));
const {countUnreadThreads}=await import('../roraArch/models/messagingModel.js');
beforeEach(()=>{f.value=0;f.error=null;vi.clearAllMocks();f.rpc.mockImplementation(async()=>({data:f.value,error:f.error}));});
test.each([0,42,'0','3107',Number.MAX_SAFE_INTEGER])('actual model accepts authoritative scalar %s',async value=>{
  f.value=value; expect(await countUnreadThreads(501)).toBe(Number(value));
  expect(f.rpc).toHaveBeenCalledExactlyOnceWith('main_unread_message_count_v1',{p_user_id:501});
});
test.each([null,undefined,'',false,-1,1.5,NaN,Infinity,{},[],['7'],'-1','1.5','9007199254740992'])('actual model rejects malformed aggregate %# rather than manufacturing zero',async value=>{
  f.value=value; await expect(countUnreadThreads(501)).rejects.toMatchObject({code:'unread_count_unavailable'});
});
test('database error remains unavailable',async()=>{
  f.error={code:'42883',message:'synthetic missing aggregate'};
  await expect(countUnreadThreads(501)).rejects.toBe(f.error);
});
