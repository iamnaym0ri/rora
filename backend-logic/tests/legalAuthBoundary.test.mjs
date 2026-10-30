import { beforeEach, describe, expect, it, vi } from 'vitest';
const fixture=vi.hoisted(()=>({ lifecycle:vi.fn(),legal:vi.fn(),account:vi.fn(),session:vi.fn() }));
vi.mock('../roraArch/models/lifecycleVisibility.js',()=>({getAccountLifecycle:fixture.lifecycle}));
vi.mock('../roraArch/services/legalConsentService.js',()=>({getLegalStatusForUser:fixture.legal}));
vi.mock('../roraArch/contracts/sessionGuard.js',()=>({validateSessionUser:fixture.session,clearSessionUser:vi.fn()}));
vi.mock('../shared/db.js',()=>({supabase:{from:()=>({select:()=>({eq:()=>({maybeSingle:fixture.account})})})}}));
vi.mock('../shared/logger.js',()=>({logger:{error:vi.fn()}}));
import requireAuth from '../middlewares/requireAuth.js';
function request(path='/feed',method='GET') {
 return {route:{path},method,user:{id:101},session:{_accountBlockState:'clean',_accountBlockUserId:101,_accountBlockAt:Date.now()}};
}
async function invoke(req=request()) {
 const res={statusCode:200,status(n){this.statusCode=n;return this;},json(data){this.data=data;return this;}};
 const next=vi.fn();await requireAuth(req,res,next);return {res,next};
}
beforeEach(()=>{vi.clearAllMocks();fixture.session.mockResolvedValue({ok:true});fixture.lifecycle.mockResolvedValue(null);fixture.legal.mockResolvedValue({acceptedAll:true});fixture.account.mockResolvedValue({data:{birth_date:'2000-01-01'},error:null});});
describe('fresh account legal/lifecycle authority',()=>{
 it('old clean moderation cache cannot bypass pending deletion',async()=>{
  fixture.lifecycle.mockResolvedValue({status:'pending',purge_after:'2026-10-06T00:00:00Z'});
  const {res,next}=await invoke();expect(res.data.code).toBe('account_pending_deletion');expect(next).not.toHaveBeenCalled();
 });
 it('only recovery read/cancel can use the deletion route while pending',async()=>{
  fixture.lifecycle.mockResolvedValue({status:'pending'});
  for(const method of ['GET','DELETE'])expect((await invoke(request('/account/deletion',method))).next).toHaveBeenCalledOnce();
  expect((await invoke(request('/account/deletion','POST'))).res.statusCode).toBe(403);
  expect((await invoke(request('/account/deletion/anything','DELETE'))).res.statusCode).toBe(403);
 });
 it('fresh lookup failure cannot use a stale clean session',async()=>{
  fixture.lifecycle.mockRejectedValue(new Error('synthetic unavailable'));
  const {res,next}=await invoke();expect(res.statusCode).toBe(503);expect(next).not.toHaveBeenCalled();
 });
 it('normal API use requires durable current legal acceptance',async()=>{
  fixture.legal.mockResolvedValue({acceptedAll:false});const {res,next}=await invoke();
  expect(res.data.code).toBe('legal_acceptance_required');expect(next).not.toHaveBeenCalled();
 });
 it('missing birthday cannot bypass the existing session',async()=>{
  fixture.account.mockResolvedValue({data:{birth_date:null},error:null});const {res,next}=await invoke();
  expect(res.data.code).toBe('birthday_required');expect(next).not.toHaveBeenCalled();
 });
 it('a self-declared underage birthday blocks ordinary API access',async()=>{
  fixture.account.mockResolvedValue({data:{birth_date:new Date().toISOString().slice(0,10)},error:null});const {res,next}=await invoke();
  expect(res.statusCode).toBe(403);expect(next).not.toHaveBeenCalled();
 });
 it('eligible accepted active accounts retain normal access',async()=>{expect((await invoke()).next).toHaveBeenCalledOnce();});
});

it('eligibility holds override an eligible stored date and cached clean session, while legal/logout stay available', async () => {
 fixture.account.mockResolvedValue({data:{birth_date:'2000-01-01',eligibility_review_required:true},error:null});
 for (const path of ['/feed','/auth/complete-birthday','/account/deletion']) {
  const {res,next}=await invoke(request(path,path==='/account/deletion'?'DELETE':'POST'));
  expect(res.data.code).toBe('eligibility_review_required');expect(next).not.toHaveBeenCalled();
 }
 for (const path of ['/legal/consent-status','/legal/accept','/logout']) expect((await invoke(request(path,path==='/legal/consent-status'?'GET':'POST'))).next).toHaveBeenCalledOnce();
 expect((await invoke(request('/legal/accept/anything','POST'))).res.statusCode).toBe(403);
});

// PS-AGE-API-031 (the iMac's review of 65d3093d, C): an account held ONLY
// because sign-up could not store its store age signal may still report it,
// on exactly that route and method; every other hold and route stays refused.
it('the unrecorded-signal hold lets exactly POST /account/age-signal through; no other route, method or hold reason', async () => {
 const held = (reason) => fixture.account.mockResolvedValue({data:{birth_date:'2000-01-01',eligibility_review_required:true,eligibility_review_reason:reason},error:null});
 held('store_signal_unrecorded');
 expect((await invoke(request('/account/age-signal','POST'))).next).toHaveBeenCalledOnce();
 for (const [path,method] of [['/feed','GET'],['/account/age-signal','GET'],['/account/age-signal/x','POST'],['/push/installations','POST'],['/account/deletion','DELETE']]) {
  const {res,next}=await invoke(request(path,method));
  expect(res.data.code,`${method} ${path}`).toBe('eligibility_review_required');expect(next).not.toHaveBeenCalled();
 }
 for (const reason of ['store_consent_revoked','store_signal_under_16','self_declared_under_16','confirmed_under_16',null]) {
  held(reason);
  const {res,next}=await invoke(request('/account/age-signal','POST'));
  expect(res.data.code,String(reason)).toBe('eligibility_review_required');expect(next).not.toHaveBeenCalled();
 }
 // The route keeps every other gate: a held account without legal acceptance is still refused there.
 held('store_signal_unrecorded'); fixture.legal.mockResolvedValue({acceptedAll:false});
 expect((await invoke(request('/account/age-signal','POST'))).res.data.code).toBe('legal_acceptance_required');
});
