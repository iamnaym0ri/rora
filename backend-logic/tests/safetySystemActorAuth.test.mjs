import {beforeEach,afterEach,test,expect,vi} from 'vitest';
const m=vi.hoisted(()=>({account:{id:'00000000-0000-4000-8000-000000000099',tier:'admin',status:'active',password_hash:'fixture'},
 verifyPassword:vi.fn(async()=>true),audit:vi.fn(async()=>{}),from:vi.fn(),suspend:vi.fn(),allowed:true}));
vi.mock('../shared/db.js',()=>({supabase:{from:m.from}}));
vi.mock('../shared/rateLimit.js',()=>({rateLimitKeyed:async()=>({allowed:m.allowed}),resetRateLimitKey:async()=>{}}));
vi.mock('../moderationArch/privilege/privilegeAccountModel.js',()=>({getAccountByUsername:async()=>m.account,getAccountById:async()=>m.account,
 verifyPassword:m.verifyPassword,getDecryptedTotpSecret:()=>'',verifyTotp:()=>true,suspendAccount:m.suspend}));
vi.mock('../moderationArch/privilege/privilegeAuditService.js',()=>({recordAuditEventRequired:m.audit,recordAuditEvent:m.audit}));
const {authenticate,validateSession,verifyStepUp,verifyPasswordOnlyStepUp}=await import('../moderationArch/privilege/privilegeAuthService.js');
beforeEach(()=>{vi.clearAllMocks();m.allowed=true;process.env.RORA_SAFETY_SYSTEM_ACTOR_ID=m.account.id;});
afterEach(()=>{delete process.env.RORA_SAFETY_SYSTEM_ACTOR_ID;});
test('configured automated actor cannot log in even with valid credentials',async()=>{
 await expect(authenticate({username:'fixture',password:'valid',totpCode:'123456'})).rejects.toMatchObject({status:401});
 expect(m.verifyPassword).not.toHaveBeenCalled();expect(m.from).not.toHaveBeenCalled();
 expect(m.audit).toHaveBeenCalledWith(expect.objectContaining({payload:expect.objectContaining({reason:'noninteractive_actor'})}));
});
test('configured actor cannot reuse an old session',async()=>{
 const chain={select(){return this;},eq(){return this;},is(){return this;},async maybeSingle(){return {data:{account_id:m.account.id,expires_at:new Date(Date.now()+60000).toISOString(),last_activity_at:new Date().toISOString(),tier_at_creation:'admin'}};}};
 m.from.mockReturnValue(chain);expect(await validateSession('synthetic-session')).toBeNull();
});
test('both step-up paths refuse the configured actor',async()=>{
 expect(await verifyStepUp({accountId:m.account.id,password:'valid',totpCode:'123456'})).toBe(false);
 expect(await verifyPasswordOnlyStepUp({accountId:m.account.id,password:'valid'})).toBe(false);
 expect(m.verifyPassword).not.toHaveBeenCalled();
});
test('ordinary human step-up retains its existing behavior',async()=>{
 delete process.env.RORA_SAFETY_SYSTEM_ACTOR_ID;
 expect(await verifyStepUp({accountId:m.account.id,password:'valid',totpCode:'123456'})).toBe(true);
});
