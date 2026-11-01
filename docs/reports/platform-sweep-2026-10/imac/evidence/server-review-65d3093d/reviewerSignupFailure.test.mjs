import crypto from "node:crypto";
import { legalCatalog } from "../roraArch/contracts/legalCatalog.js";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pending: { email: "demo@example.test", name: "Demo", email_verified: true, password_hash: "hash", expires_at: "2099-01-01", flow: "oauth", provider: "google", provider_user_id: "demo-provider" },
  saveUser: vi.fn(), insertUser: vi.fn(), removePending: vi.fn(), createIdentity: vi.fn(), saveLegal: vi.fn(), recordSignal: vi.fn(),
}));
vi.mock("../roraArch/models/signupEligibilityModel.js", () => ({
  readDecision: vi.fn(async () => ({ state: "eligible", pending_token: "verified-token", birth_hash: crypto.createHmac("sha256", "fixture-session").update("2000-02-29").digest("hex") })),
  recordDecision: vi.fn(async (_key, hash, rejected) => ({ state: rejected ? "rejected" : "eligible", birth_hash: hash })),
}));
vi.mock("../shared/db.js", () => ({ supabase: {} }));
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
vi.mock("../roraArch/models/settingsModel.js", () => ({ upsertSettingsRow: vi.fn() }));
vi.mock("../roraArch/contracts/backerClaimCode.js", () => ({ reserveBackerClaim: vi.fn(async () => ({ ok: true })), finalizeReservation: vi.fn(), releaseReservation: vi.fn() }));
vi.mock("../roraArch/contracts/usernameReservation.js", () => ({
  isWaitlistOnly: vi.fn(async () => false), parseSignupUsernameInput: value => ({ username: value, hasClaim: false }),
  validateReservationClaim: vi.fn(), markReservationClaimed: vi.fn(), isUsernameActivelyReserved: vi.fn(async () => ({ ok: true, reserved: false })), RESERVATION_ERROR: {},
}));
vi.mock("../roraArch/contracts/connectorContract.js", () => ({ linkDiscordConnector: vi.fn(), refreshDiscordConnectorOnSignIn: vi.fn(), unlinkConnector: vi.fn() }));
vi.mock("../roraArch/services/starterVerseService.js", () => ({ ensureStarterVerseMemberships: vi.fn() }));
vi.mock("../roraArch/services/legalConsentService.js", () => ({ persistLegalAcceptanceForUser: mocks.saveLegal }));
vi.mock("../roraArch/services/accountAgeSignalService.js", () => ({ recordAgeSignal: mocks.recordSignal }));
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


// Reviewer reproductions: actual sign-up handlers; all identities are synthetic.
describe("reviewer: failure to persist a known minor signal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.saveUser.mockImplementation(async (username,_hash,name,email,birthDate)=>({id:930001,username,name,email,birth_date:birthDate}));
    mocks.recordSignal.mockRejectedValue(Object.assign(new Error("fixture storage unavailable"),{code:"age_signal_unavailable"}));
  });
  test.each([["password",signupCompleteProfile],["social",oauthCompleteProfile]])("%s issues an authenticated adult-birthday session after losing a 16-17 store signal", async (_label,handler)=>{
    const {req,res}=fixture();
    req.body.ageSignal={platform:"ios",source:"apple_declared_age_range",status:"shared",lowerBound:16,upperBound:17,observedAt:"2026-10-29T08:00:00Z"};
    await handler(req,res);
    expect(mocks.recordSignal).toHaveBeenCalledOnce();
    expect(mocks.saveUser.mock.calls[0][4]).toBe("2000-02-29");
    expect(res.status).toHaveBeenCalledWith(201);
    expect(req.session.user.id).toBe(930001);
    expect(req.session.save).toHaveBeenCalledOnce();
    expect(logger.warn).toHaveBeenCalledWith(expect.objectContaining({code:"age_signal_unavailable"}),expect.any(String));
  });
});
