import crypto from "node:crypto";
import { legalCatalog } from "../roraArch/contracts/legalCatalog.js";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pending: { email: "demo@example.test", name: "Demo", email_verified: true, password_hash: "hash", expires_at: "2099-01-01", flow: "oauth", provider: "google", provider_user_id: "demo-provider" },
  saveUser: vi.fn(), insertUser: vi.fn(), removePending: vi.fn(), createIdentity: vi.fn(), saveLegal: vi.fn(),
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
vi.mock("../roraArch/services/emailSender.js", () => ({ sendVerificationEmail: vi.fn() }));
vi.mock("bcrypt", () => ({ default: { hash: vi.fn(async () => "test-hash") } }));

const { signupCompleteProfile, oauthCompleteProfile } = await import("../roraArch/services/authOnboardingService.js");
const { logger } = await import("../shared/logger.js");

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
