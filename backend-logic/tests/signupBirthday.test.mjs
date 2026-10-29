import crypto from "node:crypto";
import { legalCatalog } from "../roraArch/contracts/legalCatalog.js";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pending: { email: "demo@example.test", name: "Demo", email_verified: true, password_hash: "hash", expires_at: "2099-01-01", flow: "oauth", provider: "google", provider_user_id: "demo-provider" },
  saveUser: vi.fn(), insertUser: vi.fn(), removePending: vi.fn(), createIdentity: vi.fn(), saveLegal: vi.fn(), recordSignal: vi.fn(), holdUnrecorded: vi.fn(),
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

describe("birthday persistence across signup providers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.saveUser.mockImplementation(async (username, _hash, name, email, birthDate) => ({ id: 123, username, name, email, birth_date: birthDate }));
    mocks.insertUser.mockImplementation(async ({ username, name, email, birthDate }) => ({ id: 123, username, name, email, birth_date: birthDate }));
  });

  test.each([["password", signupCompleteProfile], ["social", oauthCompleteProfile]])("%s signup saves the birthday before returning an authenticated session", async (_name, handler) => {
    const { req, res } = fixture();
    await handler(req, res);
    expect(res.status).toHaveBeenCalledWith(201);
    expect(mocks.saveUser.mock.calls[0][4]).toBe("2000-02-29");
    expect(req.session.user.birthdayRequired).toBe(false);
    expect(req.session.regenerate).toHaveBeenCalledOnce();
    expect(req.session.save).toHaveBeenCalledOnce();
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ user: expect.objectContaining({ id: 123, birthdayRequired: false }) }));
    expect(JSON.stringify(res.json.mock.calls)).not.toContain("2000-02-29");
    expect(mocks.saveLegal).toHaveBeenCalledOnce();
  });

  test.each([["password", signupCompleteProfile], ["social", oauthCompleteProfile]])("%s signup's direct-insert fallback also saves the birthday", async (_name, handler) => {
    mocks.saveUser.mockRejectedValue(new Error("RPC unavailable"));
    const { req, res } = fixture();
    await handler(req, res);
    expect(res.status).toHaveBeenCalledWith(201);
    expect(mocks.insertUser).toHaveBeenCalledWith(expect.objectContaining({ birthDate: "2000-02-29" }));
    expect(req.session.user.birthdayRequired).toBe(false);
  });

  test.each([["password", signupCompleteProfile], ["social", oauthCompleteProfile]])("%s signup cannot create an account without an eligible birthday", async (_name, handler) => {
    for (const value of ["", "2001-02-29", "2020-01-01"]) {
      const { req, res } = fixture(value);
      await handler(req, res);
      expect(res.status).toHaveBeenCalledWith(value === "2020-01-01" ? 403 : 400);
      expect(req.session.user).toBeUndefined();
    }
    expect(mocks.saveUser).not.toHaveBeenCalled();
    expect(mocks.insertUser).not.toHaveBeenCalled();
  });

  test.each([["password", signupCompleteProfile], ["social", oauthCompleteProfile]])("%s signup keeps birthdays out of database failure logs", async (_name, handler) => {
    const failure = { code: "23514", message: "Rejected row containing 2000-02-29", details: "birth_date=2000-02-29" };
    mocks.saveUser.mockRejectedValue(failure);
    mocks.insertUser.mockRejectedValue(failure);
    const { req, res } = fixture();
    await handler(req, res);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(req.session.user).toBeUndefined();
    expect(logger.warn).toHaveBeenCalledWith(expect.objectContaining({ code: "23514" }), expect.any(String));
    expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({ code: "23514" }), expect.any(String));
    expect(JSON.stringify([...logger.warn.mock.calls, ...logger.error.mock.calls, ...res.json.mock.calls])).not.toContain("2000-02-29");
  });
});

// PS-AGE-API-031: the store age signal at sign-up (lowest-age rule). Mock
// signals only; no real account.
describe("store age signal at sign-up", () => {
  const signal = (fields) => ({ platform: "ios", source: "apple_declared_age_range", observedAt: "2026-10-29T08:00:00Z", ...fields });
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.saveUser.mockImplementation(async (username, _hash, name, email, birthDate) => ({ id: 123, username, name, email, birth_date: birthDate }));
    mocks.recordSignal.mockResolvedValue({ ok: true });
  });

  test.each([["password", signupCompleteProfile], ["social", oauthCompleteProfile]])("%s: a signal under 16 refuses an adult birthday before any write, and the rejection sticks", async (_name, handler) => {
    for (const bounds of [{ lowerBound: null, upperBound: 15 }, { lowerBound: 13, upperBound: 15 }]) {
      const { req, res } = fixture();
      req.body.ageSignal = signal({ status: "shared", ...bounds });
      await handler(req, res);
      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ code: "eligibility_review_required" }));
      expect(eligibilityModel.recordDecision).toHaveBeenLastCalledWith(expect.any(String), null, true);
      expect(req.session.user).toBeUndefined();
    }
    expect(mocks.saveUser).not.toHaveBeenCalled();
    expect(mocks.insertUser).not.toHaveBeenCalled();
    expect(mocks.recordSignal).not.toHaveBeenCalled();
  });

  test.each([["password", signupCompleteProfile], ["social", oauthCompleteProfile]])("%s: a 16-17, declined or unavailable signal creates the account and is stored for it", async (_name, handler) => {
    for (const fields of [{ status: "shared", lowerBound: 16, upperBound: 17 }, { status: "declined" }, { status: "unavailable" }]) {
      mocks.recordSignal.mockClear();
      const { req, res } = fixture();
      req.body.ageSignal = signal(fields);
      await handler(req, res);
      expect(res.status).toHaveBeenCalledWith(201);
      expect(mocks.recordSignal).toHaveBeenCalledWith({ userId: 123, signal: req.body.ageSignal });
    }
    expect(eligibilityModel.recordDecision).not.toHaveBeenCalled();
  });

  test.each([["password", signupCompleteProfile], ["social", oauthCompleteProfile]])("%s: no signal stores nothing; a failed store of a signal that adds no protection keeps a normal sign-up", async (_name, handler) => {
    let { req, res } = fixture();
    await handler(req, res);
    expect(res.status).toHaveBeenCalledWith(201);
    expect(mocks.recordSignal).not.toHaveBeenCalled();
    mocks.recordSignal.mockRejectedValue(Object.assign(new Error("x"), { code: "age_signal_unavailable" }));
    ({ req, res } = fixture());
    req.body.ageSignal = signal({ status: "shared", lowerBound: 18, upperBound: null });
    await handler(req, res);
    expect(res.status).toHaveBeenCalledWith(201);
    expect(logger.warn).toHaveBeenCalledWith(expect.objectContaining({ code: "age_signal_unavailable" }), expect.any(String));
  });

  // The iMac's review of 65d3093d (C): both real completion handlers, the
  // signal store failing (fixture). An adult birthday with a 16-17 signal.
  const failingStore = () => mocks.recordSignal.mockRejectedValue(Object.assign(new Error("fixture storage unavailable"), { code: "age_signal_unavailable" }));
  test.each([["password", signupCompleteProfile], ["social", oauthCompleteProfile]])("%s: a 16-17 signal that cannot be stored HOLDS the new account; the answer says so and never claims an unrestricted account", async (_name, handler) => {
    failingStore();
    mocks.holdUnrecorded.mockResolvedValue(undefined);
    const { req, res } = fixture();
    req.body.ageSignal = signal({ status: "shared", lowerBound: 16, upperBound: 17 });
    await handler(req, res);
    expect(mocks.recordSignal).toHaveBeenCalledTimes(3);
    expect(mocks.holdUnrecorded).toHaveBeenCalledWith({ userId: 123, signal: req.body.ageSignal });
    expect(res.status).toHaveBeenCalledWith(201);
    const body = res.json.mock.calls.at(-1)[0];
    expect(body).toMatchObject({ ageSignalPending: true, user: { id: 123, eligibilityReviewRequired: true, birthdayRequired: true } });
    expect(req.session.user).toMatchObject({ id: 123, eligibilityReviewRequired: true });
    expect(mocks.saveLegal).toHaveBeenCalledOnce();
    expect(logger.warn).toHaveBeenCalledWith(expect.objectContaining({ code: "age_signal_unavailable" }), expect.stringMatching(/held/));
  });
  test.each([["password", signupCompleteProfile], ["social", oauthCompleteProfile]])("%s: when the hold cannot be written either, no session is granted and the legal acceptance is not recorded (the account stays gated)", async (_name, handler) => {
    failingStore();
    mocks.holdUnrecorded.mockRejectedValue(Object.assign(new Error("down"), { code: "age_hold_unavailable" }));
    const { req, res } = fixture();
    req.body.ageSignal = signal({ status: "shared", lowerBound: 16, upperBound: 17 });
    await handler(req, res);
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ code: "age_signal_unavailable", accountCreated: true }));
    expect(req.session.user).toBeUndefined();
    expect(mocks.saveLegal).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({ code: "age_signal_unavailable", holdCode: "age_hold_unavailable" }), expect.any(String));
    if (_name === "social") expect(mocks.createIdentity).toHaveBeenCalledOnce(); // the account can be signed into again
  });
  test.each([["password", signupCompleteProfile], ["social", oauthCompleteProfile]])("%s: a transient failure stored on a later attempt is a normal sign-up; a lost revoked signal holds under the store reason", async (_name, handler) => {
    mocks.recordSignal.mockRejectedValueOnce(Object.assign(new Error("x"), { code: "age_signal_unavailable" })).mockResolvedValue({ ok: true });
    let { req, res } = fixture();
    req.body.ageSignal = signal({ status: "shared", lowerBound: 16, upperBound: 17 });
    await handler(req, res);
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json.mock.calls.at(-1)[0].ageSignalPending).toBeUndefined();
    expect(mocks.holdUnrecorded).not.toHaveBeenCalled();
    failingStore();
    mocks.holdUnrecorded.mockResolvedValue(undefined);
    ({ req, res } = fixture());
    req.body.ageSignal = signal({ status: "shared", lowerBound: 18, upperBound: null, consentStatus: "revoked" });
    await handler(req, res);
    expect(mocks.holdUnrecorded).toHaveBeenCalledWith({ userId: 123, signal: req.body.ageSignal });
    expect(res.json.mock.calls.at(-1)[0].ageSignalPending).toBe(true);
  });

  test("the schema accepts the contract's signal and rejects a malformed one", () => {
    const { req } = fixture();
    expect(signupCompleteProfileSchema.safeParse({ ...req.body, ageSignal: signal({ status: "shared", lowerBound: 16, upperBound: 17 }) }).success).toBe(true);
    for (const bad of [signal({ status: "shared", source: "google_play_age_signals" }), signal({ status: "declined", lowerBound: 18 }), signal({ status: "shared", lowerBound: 18, upperBound: 16 }), { ...signal({ status: "shared" }), extra: 1 }]) {
      expect(signupCompleteProfileSchema.safeParse({ ...req.body, ageSignal: bad }).success).toBe(false);
    }
  });
});
