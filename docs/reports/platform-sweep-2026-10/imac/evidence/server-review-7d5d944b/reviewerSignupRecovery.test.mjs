import crypto from "node:crypto";
import { legalCatalog } from "../roraArch/contracts/legalCatalog.js";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  legalAccepted: false, account: null,
  pending: { email: "demo@example.test", name: "Demo", email_verified: true, password_hash: "hash", expires_at: "2099-01-01", flow: "oauth", provider: "google", provider_user_id: "demo-provider" },
  saveUser: vi.fn(), insertUser: vi.fn(), removePending: vi.fn(), createIdentity: vi.fn(), saveLegal: vi.fn(), recordSignal: vi.fn(), holdUnrecorded: vi.fn(),
}));
vi.mock("../roraArch/models/signupEligibilityModel.js", () => ({
  readDecision: vi.fn(async () => ({ state: "eligible", pending_token: "verified-token", birth_hash: crypto.createHmac("sha256", "fixture-session").update("2000-02-29").digest("hex") })),
  recordDecision: vi.fn(async (_key, hash, rejected) => ({ state: rejected ? "rejected" : "eligible", birth_hash: hash })),
}));
vi.mock("../shared/db.js", () => ({ supabase: {
 from(table) { const q={select:()=>q,eq:()=>q,order:()=>q,limit:()=>q,
   async single(){if(table==="legal_current_documents")return {data:{terms_id:legalCatalog.current.terms,privacy_id:legalCatalog.current.privacy}};return {data:mocks.account};},
   async maybeSingle(){return {data:mocks.account};},
   then(resolve,reject){return Promise.resolve({data: table==="legal_acceptance_events" && mocks.legalAccepted ? [{id:1,terms_id:legalCatalog.current.terms,privacy_id:legalCatalog.current.privacy,accepted_at:"2026-10-29T12:00:00Z"}] : []}).then(resolve,reject);}
 };return q;},
 async rpc(name, args) { if(args.p_user_id!==123)throw new Error("wrong fixture account"); if(name!=="accept_legal_documents_v2")throw new Error("unexpected rpc");mocks.legalAccepted=true;return {data:[{id:1}]}; }
} }));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("../shared/rateLimit.js", () => ({ rateLimitKeyed: vi.fn() }));
vi.mock("../roraArch/models/authOnboardingModel.js", () => ({
  getPendingSignup: vi.fn(async () => mocks.pending), insertUser: mocks.insertUser,
  setEmailVerified: vi.fn(), setCreatedVia: vi.fn(), deletePendingSignup: mocks.removePending, createOAuthIdentity: mocks.createIdentity,
}));
vi.mock("../roraArch/models/identityModel.js", () => ({
  saveUser: mocks.saveUser, findUserByUsername: vi.fn(async () => null),
  ensureProfileDefaults: vi.fn(), findUserProfile: vi.fn(async () => ({})),
}));
vi.mock("../roraArch/models/settingsModel.js", () => ({ upsertSettingsRow: vi.fn(), getSettingsRow: vi.fn(async()=>null) }));
vi.mock("../roraArch/contracts/backerClaimCode.js", () => ({ reserveBackerClaim: vi.fn(async () => ({ ok: true })), finalizeReservation: vi.fn(), releaseReservation: vi.fn() }));
vi.mock("../roraArch/contracts/usernameReservation.js", () => ({
  isWaitlistOnly: vi.fn(async () => false), parseSignupUsernameInput: value => ({ username: value, hasClaim: false }),
  validateReservationClaim: vi.fn(), markReservationClaimed: vi.fn(), isUsernameActivelyReserved: vi.fn(async () => ({ ok: true, reserved: false })), RESERVATION_ERROR: {},
}));
vi.mock("../roraArch/contracts/connectorContract.js", () => ({ linkDiscordConnector: vi.fn(), refreshDiscordConnectorOnSignIn: vi.fn(), unlinkConnector: vi.fn() }));
vi.mock("../roraArch/services/starterVerseService.js", () => ({ ensureStarterVerseMemberships: vi.fn() }));
vi.mock("../roraArch/services/legalConsentService.js", async (original) => ({ ...(await original()), persistLegalAcceptanceForUser: mocks.saveLegal }));
vi.mock("../roraArch/models/lifecycleVisibility.js",()=>({getAccountLifecycle:vi.fn(async()=>null)}));
vi.mock("../roraArch/contracts/sessionGuard.js",()=>({ validateSessionUser:vi.fn(async(req)=>({ok:true,user:req.user})), clearSessionUser:vi.fn() }));
vi.mock("../roraArch/services/accountAgeSignalService.js", () => ({ recordAgeSignal: mocks.recordSignal, holdForUnrecordedSignal: mocks.holdUnrecorded }));
vi.mock("../roraArch/services/emailSender.js", () => ({ sendVerificationEmail: vi.fn() }));
vi.mock("bcrypt", () => ({ default: { hash: vi.fn(async () => "test-hash") } }));

const { signupCompleteProfile, oauthCompleteProfile } = await import("../roraArch/services/authOnboardingService.js");
const { logger } = await import("../shared/logger.js");
const eligibilityModel = await import("../roraArch/models/signupEligibilityModel.js");
const { signupCompleteProfileSchema } = await import("../roraArch/schemas/signupCompleteProfileSchema.js");

function fixture(birthDate = "2000-02-29") {
  const req = {
    sessionID: "fixture-session",
    body: { signupToken: "verified-token", username: "new_roran", name: "Demo", birthDate, acceptedTerms: true, acceptedPrivacy: true, shownLegal: { idempotencyKey: "11111111-1111-4111-8111-111111111111", ...Object.fromEntries(Object.entries(legalCatalog.current).map(([key,id]) => [key,{ id, sha256: legalCatalog.documents[id].sha256 }])) } },
    session: { regenerate: vi.fn(callback => callback()), save: vi.fn(callback => callback()) },
    headers: {},
  };
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() };
  return { req, res };
}


const {acceptLegalDocuments}=await import("../roraArch/services/legalConsentService.js");
const {default: requireAuth}=await import("../middlewares/requireAuth.js");
function response(){return {statusCode:200,status(n){this.statusCode=n;return this},json(data){this.body=data;return this}};}
test.each([["password", signupCompleteProfile], ["social", oauthCompleteProfile]])("reviewer: %s double-failure account loses known minor protection after ordinary legal recovery", async (_name, handler)=>{
 vi.clearAllMocks();mocks.legalAccepted=false;
 mocks.saveUser.mockImplementation(async(username,_hash,name,email,birthDate)=>{
  mocks.account={id:123,username,name,email,birth_date:birthDate,created_at:"2026-10-29T10:00:00Z",eligibility_review_required:false};return {...mocks.account};
 });
 mocks.recordSignal.mockRejectedValue(Object.assign(new Error("fixture unavailable"),{code:"age_signal_unavailable"}));
 mocks.holdUnrecorded.mockRejectedValue(Object.assign(new Error("fixture unavailable"),{code:"age_hold_unavailable"}));
 const {req,res}=fixture();req.body.ageSignal={platform:"ios",source:"apple_declared_age_range",status:"shared",lowerBound:16,upperBound:17,observedAt:"2026-10-29T08:00:00Z"};
 await handler(req,res);
 expect(res.status).toHaveBeenCalledWith(503);expect(req.session.user).toBeUndefined();expect(mocks.saveLegal).not.toHaveBeenCalled();
 // A later authenticated sign-in is a fixture; the ensuing gates and legal handler are REAL.
 const signedIn={user:{id:123},session:{user:{id:123},_accountBlockState:"clean",_accountBlockUserId:123,_accountBlockAt:Date.now()},route:{path:"/feed"},method:"GET",body:req.body};
 let reply=response(),next=vi.fn();await requireAuth(signedIn,reply,next);
 expect(reply.body.code).toBe("legal_acceptance_required");expect(next).not.toHaveBeenCalled();
 signedIn.route.path="/legal/accept";signedIn.method="POST";reply=response();next=vi.fn();
 await requireAuth(signedIn,reply,next);expect(next).toHaveBeenCalledOnce();
 await acceptLegalDocuments(signedIn,reply);expect(reply.statusCode).toBe(200);expect(mocks.legalAccepted).toBe(true);
 signedIn.route.path="/feed";signedIn.method="GET";reply=response();next=vi.fn();
 await requireAuth(signedIn,reply,next);
 expect(next).toHaveBeenCalledOnce(); // BUG: no stored signal or hold, so the adult birthday now permits ordinary use.
 expect(mocks.account.eligibility_review_required).toBe(false);expect(mocks.recordSignal).toHaveBeenCalledTimes(3);
});
