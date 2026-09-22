import { afterEach, expect, test, vi } from 'vitest';
const auth=vi.hoisted(()=>vi.fn());
vi.mock('../roraArch/contracts/sessionGuard.js',()=>({validateSessionUser:auth}));
vi.mock('../shared/protectedData.js',()=>({encryptField:()=> 'sealed-test-token'}));
import { registerPushProof, removePushProof } from '../mobileArch/pushProof.js';
const prior=process.env.RORA_TRIAL_PUSH_USER_ID;
afterEach(()=>{if(prior===undefined)delete process.env.RORA_TRIAL_PUSH_USER_ID;else process.env.RORA_TRIAL_PUSH_USER_ID=prior;vi.clearAllMocks();});
test('missing designated account, wrong actor and stale account validation cannot register',async()=>{
 const redis={set:vi.fn()};const req={sessionID:'synthetic',body:{platform:'android',token:'a'.repeat(64),userId:2}};
 for(const [id,result] of [[undefined,{ok:true,user:{id:2}}],['2',{ok:true,user:{id:3}}],['2',{ok:false}]]){
  if(id===undefined)delete process.env.RORA_TRIAL_PUSH_USER_ID;else process.env.RORA_TRIAL_PUSH_USER_ID=id;
  auth.mockResolvedValue(result);await expect(registerPushProof(req,redis)).rejects.toMatchObject({code:'push_trial_not_enabled'});
 }
 expect(redis.set).not.toHaveBeenCalled();
});
test('registration is transient and sealed; client recipient field has no authority',async()=>{
 process.env.RORA_TRIAL_PUSH_USER_ID='2';auth.mockResolvedValue({ok:true,user:{id:2}});
 const redis={set:vi.fn()};await registerPushProof({sessionID:'synthetic',body:{platform:'android',token:'a'.repeat(64),userId:99}},redis);
 const [key,raw,expiry,ttl]=redis.set.mock.calls[0];expect(key).toBe('rora:mobile-trial:push:2');expect(JSON.parse(raw)).toMatchObject({userId:2,sealedToken:'sealed-test-token'});expect(raw).not.toContain('a'.repeat(64));expect([expiry,ttl]).toEqual(['EX',600]);
});
test('another session cannot remove the account registration',async()=>{
 const redis={get:vi.fn(async()=>JSON.stringify({sessionHash:'different'})),eval:vi.fn()};
 await removePushProof({session:{user:{id:2}},sessionID:'synthetic'},redis);expect(redis.eval).not.toHaveBeenCalled();
});
