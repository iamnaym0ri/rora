import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { generateKeyMaterial } from '../shared/protectedData.js';

// Verification codes are keyed verifiers now; the two-factor scenarios issue
// and check a code, which needs a (synthetic) verifier key in this process.
process.env.RORA_DATA_KEY_ACTIVE ||= 'k1';
process.env.RORA_DATA_KEY_K1 ||= generateKeyMaterial();
process.env.RORA_VERIFIER_KEY_ACTIVE ||= 'k1';
process.env.RORA_VERIFIER_KEY_K1 ||= generateKeyMaterial();
import { createHash } from 'node:crypto';

const f = vi.hoisted(() => ({
  identity: { findUserByIdentifier: vi.fn(), findUserByEmail: vi.fn(), findUserProfile: vi.fn() },
  auth: Object.fromEntries(['findOAuthIdentity', 'findOAuthIdentityByUserId', 'createOAuthIdentity',
    'listOAuthProviders', 'updateLastLogin', 'expireActiveVerificationCodes', 'createVerificationCode',
    'getActiveVerificationCode', 'incrementAndGetVerification', 'consumeVerificationCode',
    'createPendingSignup', 'deletePendingSignup'].map(k => [k, vi.fn()])),
  settings: vi.fn(), moderation: vi.fn(), lifecycle: vi.fn(), rateLimit: vi.fn(), mail: vi.fn(),
  compare: vi.fn(), eligibility: vi.fn(), bindPending: vi.fn(), waitlist: vi.fn(),
  readDecision: vi.fn(), providerRejected: vi.fn(),
}));
vi.mock('../roraArch/models/identityModel.js', () => f.identity);
vi.mock('../roraArch/models/authOnboardingModel.js', () => f.auth);
vi.mock('../roraArch/models/settingsModel.js', () => ({getSettingsRow: f.settings}));
vi.mock('../roraArch/models/accountDeletionModel.js', () => ({findPendingRequest: async () => null}));
vi.mock('../roraArch/services/accountLifecycleService.js', () => ({resolveDeactivationForLogin: f.lifecycle}));
vi.mock('../roraArch/services/emailSender.js', () => ({sendVerificationEmail: f.mail}));
vi.mock('../roraArch/services/friendActivityService.js', () => ({emitUpdatedProfile: vi.fn()}));
vi.mock('../roraArch/services/starterVerseService.js', () => ({ensureStarterVerseMemberships: vi.fn()}));
vi.mock('../roraArch/services/legalConsentService.js', () => ({persistLegalAcceptanceForUser: vi.fn()}));
vi.mock('../roraArch/services/signupEligibilityService.js', () => ({assertSignupEligibility: f.eligibility, eligibilityKey: () => 'a'.repeat(64), sendEligibilityError: vi.fn(),
  decideProviderBirthday: vi.fn(), providerIdentityRejected: f.providerRejected, ELIGIBILITY_REVIEW_MESSAGE: 'review'}));
vi.mock('../roraArch/models/signupEligibilityModel.js', () => ({bindPending: f.bindPending, readDecision: f.readDecision}));
vi.mock('../roraArch/contracts/usernameReservation.js', () => ({isWaitlistOnly: f.waitlist}));
vi.mock('../shared/mediaUpload.js', () => ({uploadToBucket: vi.fn()}));
vi.mock('../moderationArch/moderationHooks.js', () => ({moderateUserProfile: vi.fn()}));
vi.mock('../shared/rateLimit.js', () => ({rateLimitKeyed: f.rateLimit}));
vi.mock('../shared/logger.js', () => ({logger: {info: vi.fn(), warn: vi.fn(), error: vi.fn()}}));
vi.mock('../shared/db.js', () => ({supabase: {from(table) {
  if (table !== 'moderation_subject_state') throw new Error(`Unexpected DB access: ${table}`);
  const query = {select: () => query, eq: () => query, maybeSingle: f.moderation};
  return query;
}}}));
vi.mock('bcrypt', () => ({default: {compare: f.compare}}));

import { extractGoogleProfile, extractDiscordProfile } from '../roraArch/contracts/oauthContracts.js';
import { stageOAuthAccountLink, getOAuthLinkContext, cancelOAuthAccountLink,
  confirmOAuthAccountLink, completeOAuthAccountLink } from '../roraArch/services/oauthAccountLinkService.js';
import { login } from '../roraArch/services/identityService.js';
import { verifyTwoFactorLogin } from '../roraArch/services/accountSecurityService.js';
import { handleOAuthCallback } from '../roraArch/services/authOnboardingService.js';

const USER = {id: 42, email: 'person@example.test', username: 'person', password: 'existing-hash', created_via: 'email', birth_date: '2000-01-01'};
const PROFILE = {provider: 'google', providerUserId: 'google-42', email: USER.email, emailVerified: true};
function request({stage = true, ...extra} = {}) {
  const req = {body: {}, query: {}, headers: {}, ip: '127.0.0.1', ...extra};
  const fresh = () => ({save: vi.fn(cb => cb()), regenerate: vi.fn(cb => {req.session = fresh(); cb();})});
  req.session = fresh();
  if (stage) stageOAuthAccountLink(req, PROFILE, USER);
  return req;
}
function response() {
  return {statusCode: 200, headers: {}, status(n) {this.statusCode = n; return this;},
    set(k,v) {this.headers[k] = v; return this;}, json(body) {this.body = body; return this;},
    redirect(url) {this.url = url; return this;}};
}
async function passwordLogin(req, password = 'correct') {
  req.body = {identifier: USER.email, password, ...(req.session.pendingOAuthLink ? {oauthLinkToken: req.session.pendingOAuthLink.token} : {})};
  const res = response(); await login(req, res); return res;
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('fetch', vi.fn(() => {throw new Error('Network forbidden in auth tests');}));
  f.identity.findUserByIdentifier.mockResolvedValue({...USER});
  f.identity.findUserByEmail.mockResolvedValue({...USER});
  f.identity.findUserProfile.mockResolvedValue({});
  f.auth.findOAuthIdentity.mockResolvedValue(null);
  f.auth.findOAuthIdentityByUserId.mockResolvedValue(null);
  f.auth.listOAuthProviders.mockResolvedValue([]);
  f.auth.incrementAndGetVerification.mockResolvedValue({attempts: 1, max_attempts: 8});
  f.settings.mockResolvedValue({settings: {account: {twoFactorEnabled: false}}});
  f.compare.mockImplementation(async password => password === 'correct');
  f.moderation.mockResolvedValue({data: null});
  f.rateLimit.mockResolvedValue({allowed: true});
  f.lifecycle.mockResolvedValue(null);
  f.waitlist.mockResolvedValue(false);
  f.eligibility.mockResolvedValue({});
  f.bindPending.mockResolvedValue(true);
  f.readDecision.mockResolvedValue(null);
  f.providerRejected.mockResolvedValue(false);
  f.auth.createPendingSignup.mockImplementation(async (row) => ({token: row.token || 'new-signup-token'}));
});
afterEach(() => vi.unstubAllGlobals());

describe('provider claims and session-bound confirmation', () => {
  it.each([undefined, false, 'false', 'true', 1])('does not default verification to true: %s', value => {
    expect(extractGoogleProfile({id:'g', emails:[{value:USER.email, verified:value}]}).emailVerified).toBe(false);
    expect(extractDiscordProfile({id:'d', email:USER.email, verified:value}).emailVerified).toBe(false);
    expect(stageOAuthAccountLink(request({stage:false}), {...PROFILE, emailVerified:value}, USER)).toBe(false);
  });
  it('normalizes verified email without retaining provider tokens or writing an identity', () => {
    const req = request({stage:false});
    expect(stageOAuthAccountLink(req, {...PROFILE, email:' PERSON@EXAMPLE.TEST ', accessToken:'must-not-retain'}, USER)).toBe(true);
    expect(req.session.pendingOAuthLink).not.toHaveProperty('accessToken');
    expect(f.auth.createOAuthIdentity).not.toHaveBeenCalled();
    const res = response(); getOAuthLinkContext(req,res);
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(res.body.link).toMatchObject({identifier:USER.email, provider:'google'});
    expect(res.body.link).not.toHaveProperty('userId');expect(res.body.link).not.toHaveProperty('providerUserId');
  });
  it.each([{email:'different@example.test'}, {providerUserId:''}, {provider:'unsupported'}])('rejects ineligible proposals %j', override => {
    expect(stageOAuthAccountLink(request({stage:false}), {...PROFILE, ...override}, USER)).toBe(false);
  });
  it('requires this session token, the correct account and unchanged email', async () => {
    const req = request(); const other = request();
    expect(() => confirmOAuthAccountLink(req,USER,other.session.pendingOAuthLink.token)).toThrow(/no longer valid/);
    expect(() => confirmOAuthAccountLink(req,{...USER,id:100},req.session.pendingOAuthLink.token)).toThrow(/matching email/);
    expect(() => confirmOAuthAccountLink(req,{...USER,email:'changed@example.test'},req.session.pendingOAuthLink.token)).toThrow(/matching email/);
    expect(await completeOAuthAccountLink(req,USER)).toBeNull();expect(f.auth.createOAuthIdentity).not.toHaveBeenCalled();
  });
  it('expires the proposal after ten minutes', () => {
    const req = request(); const token = req.session.pendingOAuthLink.token;
    req.session.pendingOAuthLink.expiresAt = Date.now();
    expect(() => confirmOAuthAccountLink(req,USER,token)).toThrow(/expired/);
    const res=response();getOAuthLinkContext(req,res);expect(res.body.link).toBeNull();
  });
  it('cancellation removes linking and any pending second factor', () => {
    const req=request();req.session.pendingTwoFactor={userId:42};cancelOAuthAccountLink(req,response());
    expect(req.session).not.toHaveProperty('pendingOAuthLink');expect(req.session).not.toHaveProperty('pendingTwoFactor');
  });
});

describe('password and two-factor integration', () => {
  it('inserts only the association after correct password, keeping the existing account', async () => {
    const req=request();const res=await passwordLogin(req);
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({successful:true,linkedProvider:'google',user:{id:42,email:USER.email}});
    expect(f.auth.createOAuthIdentity).toHaveBeenCalledExactlyOnceWith({userId:42,provider:'google',providerUserId:'google-42',email:USER.email});
    expect(f.compare).toHaveBeenCalledWith('correct','existing-hash');
    expect(req.session.user.id).toBe(42);expect(req.session).not.toHaveProperty('pendingOAuthLink');
  });
  it('ordinary password sign-in never implicitly links a pending proposal', async () => {
    const req=request();req.body={identifier:USER.email,password:'correct'};const res=response();await login(req,res);
    expect(res.body.successful).toBe(true);expect(res.body.linkedProvider).toBeUndefined();expect(f.auth.createOAuthIdentity).not.toHaveBeenCalled();
  });
  it('an OAuth-created account with a real password can still sign in by password', async () => {
    f.identity.findUserByIdentifier.mockResolvedValue({...USER,created_via:'google'});
    f.auth.listOAuthProviders.mockResolvedValue(['google']);
    const req=request({stage:false});expect((await passwordLogin(req)).body.user.id).toBe(42);
    expect(f.auth.createOAuthIdentity).not.toHaveBeenCalled();
    const wrong=await passwordLogin(request({stage:false}),'wrong');
    expect(wrong.body.message).toContain('password did not match');expect(wrong.body.providers).toEqual(['google']);
  });
  it('wrong password cannot link or establish a session', async () => {
    const req=request();const res=await passwordLogin(req,'wrong');
    expect(res.statusCode).toBe(401);expect(req.session.pendingOAuthLink.passwordConfirmed).toBe(false);
    expect(f.auth.createOAuthIdentity).not.toHaveBeenCalled();expect(req.session.user).toBeUndefined();
  });
  it('rate limits apply before confirmation', async () => {
    f.rateLimit.mockResolvedValue({allowed:false});expect((await passwordLogin(request())).statusCode).toBe(429);
    expect(f.compare).not.toHaveBeenCalled();expect(f.auth.createOAuthIdentity).not.toHaveBeenCalled();
  });
  it.each(['banned','dormant'])('does not link a %s account', async kind => {
    if(kind==='banned')f.moderation.mockResolvedValue({data:{visibility_state:'removed',metadata:{}}});
    else f.lifecycle.mockResolvedValue({reactivateAfter:'2099-01-01'});
    const req=request();expect((await passwordLogin(req)).statusCode).toBe(kind==='banned'?403:423);
    expect(f.auth.createOAuthIdentity).not.toHaveBeenCalled();expect(req.session.user).toBeUndefined();
  });
  it('waits for the Rora code, rejects a wrong code, then links and rotates the session', async () => {
    f.settings.mockResolvedValue({settings:{account:{twoFactorEnabled:true}}});
    const req=request();const oldSession=req.session;
    expect((await passwordLogin(req)).body).toMatchObject({twoFactorRequired:true,successful:false});
    expect(f.auth.createOAuthIdentity).not.toHaveBeenCalled();expect(req.session.user).toBeUndefined();
    const context=response();getOAuthLinkContext(req,context);expect(context.body.twoFactorRequired).toBe(true);
    const {code}=f.mail.mock.calls[0][0];
    f.auth.getActiveVerificationCode.mockResolvedValue({id:1,code_hash:createHash('sha256').update(code).digest('hex'),expires_at:new Date(Date.now()+60000).toISOString()});
    req.body={code:'000000'};const wrong=response();await verifyTwoFactorLogin(req,wrong);
    expect(wrong.body.code).toBe('invalid_code');expect(f.auth.createOAuthIdentity).not.toHaveBeenCalled();
    req.body={code};const success=response();await verifyTwoFactorLogin(req,success);
    expect(success.body).toMatchObject({successful:true,linkedProvider:'google',user:{id:42}});
    expect(f.auth.createOAuthIdentity).toHaveBeenCalledOnce();expect(oldSession.regenerate).toHaveBeenCalledOnce();
    expect(req.session.pendingTwoFactor).toBeUndefined();
  });
  it('expired second factor cannot complete a link', async () => {
    f.settings.mockResolvedValue({settings:{account:{twoFactorEnabled:true}}});
    const req=request();await passwordLogin(req);req.session.pendingTwoFactor.expiresAt='2000-01-01';req.body={code:'123456'};
    const res=response();await verifyTwoFactorLogin(req,res);expect(res.body.code).toBe('challenge_expired');expect(f.auth.createOAuthIdentity).not.toHaveBeenCalled();
  });
  it('missing birthday still requires the existing birthday gate after linking', async () => {
    f.identity.findUserByIdentifier.mockResolvedValue({...USER,birth_date:null});
    expect((await passwordLogin(request())).body.user.birthdayRequired).toBe(true);
  });
});

describe('conflicts and races', () => {
  async function complete() {const req=request();confirmOAuthAccountLink(req,USER,req.session.pendingOAuthLink.token);return completeOAuthAccountLink(req,USER);}
  it('does not transfer an identity from another account', async () => {
    f.auth.findOAuthIdentity.mockResolvedValue({user_id:99});
    await expect(complete()).rejects.toMatchObject({code:'connect_taken_by_other_account'});expect(f.auth.createOAuthIdentity).not.toHaveBeenCalled();
  });
  it('does not replace a different identity of the same provider', async () => {
    f.auth.findOAuthIdentityByUserId.mockResolvedValue({provider_user_id:'different'});
    await expect(complete()).rejects.toMatchObject({code:'connect_other_account_of_same_provider'});expect(f.auth.createOAuthIdentity).not.toHaveBeenCalled();
  });
  it.each([42,99,null])('resolves a uniqueness race without reassigning ownership (%s)', async owner => {
    f.auth.findOAuthIdentity.mockResolvedValueOnce(null).mockResolvedValueOnce(owner?{user_id:owner}:null);
    f.auth.createOAuthIdentity.mockRejectedValue({code:'23505'});
    if(owner===42)await expect(complete()).resolves.toBe('google');
    else await expect(complete()).rejects.toMatchObject({code:owner?'connect_taken_by_other_account':'connect_other_account_of_same_provider'});
  });
  it('an unrelated DB error fails without authenticating', async () => {
    f.auth.createOAuthIdentity.mockRejectedValue(new Error('synthetic outage'));
    const req=request();expect((await passwordLogin(req)).statusCode).toBe(500);expect(req.session.user).toBeUndefined();
  });
});

describe('OAuth callback scenarios', () => {
  it.each(['google','discord'])('matching verified %s email proposes a link without database writes', async provider => {
    const req=request({stage:false,query:{intent:'login',next:'/main'}});const res=response();await handleOAuthCallback(req,res,{...PROFILE,provider});
    expect(res.url).toContain('oauth_email_match_confirm_link');expect(res.url).toContain('next=%2Fmain');
    expect(req.session.pendingOAuthLink.provider).toBe(provider);expect(f.auth.createOAuthIdentity).not.toHaveBeenCalled();expect(f.auth.createPendingSignup).not.toHaveBeenCalled();
  });
  it('unverified email keeps the authenticated Settings connection route', async () => {
    const req=request({stage:false});const res=response();await handleOAuthCallback(req,res,{...PROFILE,emailVerified:false});
    expect(res.url).toContain('oauth_email_match_needs_link');expect(req.session.pendingOAuthLink).toBeUndefined();
  });
  it('linked identity wins over changed email', async () => {
    f.auth.findOAuthIdentity.mockResolvedValue({user_id:42});const req=request({stage:false});const res=response();
    await handleOAuthCallback(req,res,{...PROFILE,email:'changed@example.test'});
    expect(req.session.user.id).toBe(42);expect(f.identity.findUserByEmail).not.toHaveBeenCalled();expect(f.auth.createOAuthIdentity).not.toHaveBeenCalled();
  });
  it('already-linked OAuth also requires Rora two-factor when enabled', async () => {
    f.auth.findOAuthIdentity.mockResolvedValue({user_id:42});f.settings.mockResolvedValue({settings:{account:{twoFactorEnabled:true}}});
    const req=request({stage:false});const res=response();await handleOAuthCallback(req,res,PROFILE);
    expect(res.url).toContain('oauth_two_factor_required');expect(req.session.user).toBeUndefined();expect(req.session.pendingTwoFactor.userId).toBe(42);expect(f.mail).toHaveBeenCalledOnce();
  });
  // Release 2.2.16 (owner rule, 12 Nov): "Continue with Google" for someone with no account means signing up with it.
  // Restated from "new OAuth login does not silently create an account": it still creates NO account and NO session;
  // it now creates a pending signup owned by this session and goes straight to profile setup.
  it('a new provider login goes straight to profile setup: a pending signup owned by this session, no account, no session', async () => {
    f.identity.findUserByEmail.mockResolvedValue(null);const req=request({stage:false,query:{intent:'login'}});const res=response();
    await handleOAuthCallback(req,res,PROFILE);
    expect(res.url).toContain('/register/complete');expect(res.url).not.toContain('oauth_not_linked');
    expect(f.auth.createPendingSignup).toHaveBeenCalledOnce();
    expect(f.auth.createPendingSignup.mock.calls[0][0]).toMatchObject({flow:'oauth', provider:'google', ownerKey:'a'.repeat(64)});
    expect(f.bindPending).not.toHaveBeenCalled();expect(req.session.user).toBeUndefined();
  });
  // Restated from "deliberate OAuth signup still checks eligibility before saving a pending profile": a session that
  // already passed the birthday screen keeps the 2.2.15 binding (the decision is read first, then bound).
  it('a signup from a session that already passed the birthday screen keeps the screened binding', async () => {
    f.identity.findUserByEmail.mockResolvedValue(null);f.readDecision.mockResolvedValue({state:'eligible', birth_hash:'b'.repeat(64)});const res=response();
    await handleOAuthCallback(request({stage:false,query:{intent:'signup'}}),res,PROFILE);
    expect(f.readDecision).toHaveBeenCalledOnce();expect(f.bindPending).toHaveBeenCalledOnce();
    expect(f.readDecision.mock.invocationCallOrder[0]).toBeLessThan(f.auth.createPendingSignup.mock.invocationCallOrder[0]);
    expect(f.auth.createPendingSignup.mock.calls[0][0].ownerKey).toBeUndefined();expect(res.url).toContain('/register/complete');
  });
  // Restated from "failed eligibility never creates a pending OAuth profile": a live under-age rejection, of this
  // session or of this provider account, refuses before anything is kept.
  it.each([['session', {state:'rejected'}, false], ['provider account', null, true]])('a live rejection (%s) never creates a pending OAuth profile', async (_, decision, providerRejected) => {
    f.identity.findUserByEmail.mockResolvedValue(null);f.readDecision.mockResolvedValue(decision);f.providerRejected.mockResolvedValue(providerRejected);const res=response();
    await handleOAuthCallback(request({stage:false,query:{intent:'signup'}}),res,PROFILE);
    expect(f.auth.createPendingSignup).not.toHaveBeenCalled();expect(res.url).toContain('eligibility_review_required');
  });
});
