import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';

const f = vi.hoisted(() => ({
  identity: { findUserById: vi.fn(), findUserByIdentifier: vi.fn(), findUserByEmail: vi.fn(), findUserProfile: vi.fn() },
  auth: Object.fromEntries(['findOAuthIdentity', 'findOAuthIdentityByUserId', 'createOAuthIdentity',
    'listOAuthProviders', 'updateLastLogin', 'expireActiveVerificationCodes', 'createVerificationCode',
    'getActiveVerificationCode', 'incrementAndGetVerification', 'consumeVerificationCode',
    'createPendingSignup', 'deletePendingSignup', 'deleteOAuthIdentity'].map(k => [k, vi.fn()])),
  connector: vi.fn(), settings: vi.fn(), moderation: vi.fn(), lifecycle: vi.fn(), rateLimit: vi.fn(), mail: vi.fn(),
  compare: vi.fn(), eligibility: vi.fn(), bindPending: vi.fn(), waitlist: vi.fn(),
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
vi.mock('../roraArch/services/signupEligibilityService.js', () => ({assertSignupEligibility: f.eligibility, eligibilityKey: () => 'test', sendEligibilityError: vi.fn()}));
vi.mock('../roraArch/models/signupEligibilityModel.js', () => ({bindPending: f.bindPending}));
vi.mock('../roraArch/contracts/usernameReservation.js', () => ({isWaitlistOnly: f.waitlist}));
vi.mock('../roraArch/contracts/connectorContract.js', () => ({linkDiscordConnector: f.connector, refreshDiscordConnectorOnSignIn: vi.fn()}));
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

import { handleOAuthCallback, getConnectStatus, disconnectProvider } from '../roraArch/services/authOnboardingService.js';
const profile={provider:'discord',providerUserId:'111111111111111111',email:null,emailVerified:false};
const request=(id=42)=>({query:{},params:{provider:'discord'},body:{password:'test-password'},headers:{},ip:'127.0.0.1',user:{id},session:{user:{id},oauthIntent:{provider:'discord',intent:'connect',initiatingUserId:id,createdAt:Date.now(),maxAgeMs:900000},save:cb=>cb()}});
const response=()=>({statusCode:200,status(n){this.statusCode=n;return this;},json(b){this.body=b;return this;},set(){return this;},redirect(url){this.url=url;return this;}});
beforeEach(()=>{vi.clearAllMocks();f.auth.findOAuthIdentity.mockResolvedValue(null);f.auth.findOAuthIdentityByUserId.mockResolvedValue(null);f.auth.createOAuthIdentity.mockImplementation(async args=>({user_id:args.userId,provider:args.provider,provider_user_id:args.providerUserId}));f.auth.listOAuthProviders.mockResolvedValue(['discord']);f.identity.findUserById.mockResolvedValue({id:42,password:'hash'});f.rateLimit.mockResolvedValue({allowed:true});f.compare.mockResolvedValue(true);});
it('fresh linking waits for durable identity; authenticated status contains permitted identity and no tokens',async()=>{
 const r=request(),res=response();await handleOAuthCallback(r,res,profile);
 expect(f.auth.createOAuthIdentity).toHaveBeenCalledWith({userId:42,provider:'discord',providerUserId:profile.providerUserId,email:null});
 expect(res.url).toContain('connected=discord');
 f.auth.findOAuthIdentityByUserId.mockImplementation(async(id,p)=>p==='discord'?{user_id:id,provider_user_id:profile.providerUserId,created_at:'2026-01-01'}:null);
 const status=response();await getConnectStatus(request(),status);expect(status.body.providers.discord.connected).toBe(true);expect(status.body.providers.discord.accountId).toBe(profile.providerUserId);expect(JSON.stringify(status.body)).not.toMatch(/token|secret/);
});
it('durable write failure never returns connected success',async()=>{f.auth.createOAuthIdentity.mockRejectedValue(new Error('fixture'));const res=response();await handleOAuthCallback(request(),res,profile);expect(res.url).toContain('error=connect_failed');expect(res.url).not.toContain('connected=');});
it('existing link hydrates and duplicate callback cannot transfer or duplicate it',async()=>{f.auth.findOAuthIdentity.mockResolvedValue({user_id:42});const res=response();await handleOAuthCallback(request(),res,profile);expect(res.url).toContain('already=1');expect(f.auth.createOAuthIdentity).not.toHaveBeenCalled();});
it('remote identity owned by another user is refused',async()=>{f.auth.findOAuthIdentity.mockResolvedValue({user_id:7});const res=response();await handleOAuthCallback(request(),res,profile);expect(res.url).toContain('connect_taken_by_other_account');expect(f.auth.createOAuthIdentity).not.toHaveBeenCalled();});
it('callback is bound to initiating account; query cannot override it',async()=>{const r=request();r.session.user.id=7;r.query.intent='login';const res=response();await handleOAuthCallback(r,res,profile);expect(res.url).toContain('oauth_state_mismatch');expect(f.auth.createOAuthIdentity).not.toHaveBeenCalled();});
it('status is self-scoped, read failure is an error rather than a disconnected snapshot',async()=>{f.auth.findOAuthIdentityByUserId.mockRejectedValue(new Error('fixture'));const res=response();await getConnectStatus(request(7),res);expect(f.auth.findOAuthIdentityByUserId).toHaveBeenCalledWith(7,'discord');expect(res.statusCode).toBe(500);expect(res.body.providers).toBeUndefined();});
it('anonymous status is refused',async()=>{const res=response();await getConnectStatus({},res);expect(res.statusCode).toBe(401);});

it('disconnect uses the session owner, verifies password and reports the durable boundary',async()=>{
 f.auth.deleteOAuthIdentity.mockResolvedValue(1);const r=request(7);r.body.userId=42;const res=response();await disconnectProvider(r,res);
 expect(f.identity.findUserById).toHaveBeenCalledWith(7);expect(f.auth.deleteOAuthIdentity).toHaveBeenCalledWith(7,'discord');expect(res.statusCode).toBe(200);
});
it('disconnect failure keeps the stored link; wrong password never mutates it',async()=>{
 f.auth.deleteOAuthIdentity.mockRejectedValue(new Error('fixture'));let res=response();await disconnectProvider(request(),res);expect(res.statusCode).toBe(500);
 f.auth.deleteOAuthIdentity.mockClear();f.compare.mockResolvedValue(false);res=response();await disconnectProvider(request(),res);expect(res.statusCode).toBe(401);expect(f.auth.deleteOAuthIdentity).not.toHaveBeenCalled();
});
it('anonymous disconnect cannot mutate any account',async()=>{const res=response();await disconnectProvider({params:{provider:'discord'},body:{password:'x'}},res);expect(res.statusCode).toBe(401);expect(f.auth.deleteOAuthIdentity).not.toHaveBeenCalled();});

it('basic link ignores unsolicited snapshot; explicit import is account-bound and optional failure retains identity',async()=>{
 const snapshot={externalId:profile.providerUserId,connections:[]};let r=request(),res=response();
 await handleOAuthCallback(r,res,{...profile,connectorSnapshot:snapshot});expect(f.connector).not.toHaveBeenCalled();expect(res.url).toContain('connected=discord');
 r=request();r.session.oauthIntent.profileImport=true;res=response();f.connector.mockRejectedValue(Error('optional provider unavailable'));
 await handleOAuthCallback(r,res,{...profile,connectorSnapshot:snapshot});expect(f.connector).toHaveBeenCalledWith(42,snapshot);expect(res.url).toContain('connected=discord');
});
