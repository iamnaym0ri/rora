// Release 2.2.19k S3 (owner brief J1–J5): every FULL sign-in path links the account to this device, after all of
// its gates, never before. The REAL sign-in code (identityService.login, accountSecurityService.verifyTwoFactorLogin,
// authOnboardingService.handleOAuthCallback / signupCompleteProfile / oauthCompleteProfile) with the models, mail and
// legal writes as doubles; the account-device hooks are recorded (their own suite runs them), with the session user
// at the moment of the call, so "after the session exists" is checked, not assumed. (The handoff is
// release2219kAccountSwitchHandoff.test.mjs; the region confirmation's wrapper, release2219kAccountSwitchRevocation.)
//   - password: linked 'login'; a wrong password, a ban, a dormant account: nothing linked;
//   - second factor: the password step links nothing; the verified code links '2fa';
//   - OAuth on the web: linked 'oauth'; the mobile handoff's system browser: nothing linked;
//   - signed in, "Create account" with a provider continues to the pending signup; a login round trip still refuses;
//   - email and provider sign-up: linked 'signup', with the new account signed in.
import crypto from "node:crypto";
import { afterAll, beforeEach, describe, expect, test, vi } from "vitest";
// The account switch ships OFF (RORA_ACCOUNT_SWITCH); this suite runs it ON. Its off state: release2219kAccountSwitchDark.test.mjs.
process.env.RORA_ACCOUNT_SWITCH = "on";
afterAll(() => { delete process.env.RORA_ACCOUNT_SWITCH; });
import { legalCatalog } from "../roraArch/contracts/legalCatalog.js";
import { generateKeyMaterial } from "../shared/protectedData.js";

process.env.RORA_VERIFIER_KEY_ACTIVE ||= "k1";
process.env.RORA_VERIFIER_KEY_K1 ||= generateKeyMaterial();

const m = vi.hoisted(() => ({
  user: null, moderation: null, settings: null, deactivation: null, account: null, waitlist: false,
  codes: new Map(), linked: [], prepared: [],
  pending: { email: "demo@example.test", name: "Demo", email_verified: true, password_hash: "hash", expires_at: "2099-01-01", flow: "oauth", provider: "google", provider_user_id: "demo-provider" },
}));
vi.mock("../roraArch/services/accountDevices.js", () => ({
  accountSwitchEnabled: () => process.env.RORA_ACCOUNT_SWITCH === "on",
  linkSignedInAccount: async (req, args) => { m.linked.push({ sessionUserId: req.session?.user?.id ?? null, userId: Number(args.userId ?? args.userRow?.id), via: args.via }); return { linked: true }; },
  prepareSessionDevice: async (req) => { m.prepared.push(req.session?.user?.id ?? null); return null; },
}));
vi.mock("../shared/db.js", () => ({ supabase: {
  from(table) {
    const q = { select: () => q, eq: () => q, order: () => q, limit: () => q, in: () => q, update: () => q,
      async single() { if (table === "legal_current_documents") return { data: { terms_id: legalCatalog.current.terms, privacy_id: legalCatalog.current.privacy } }; return { data: m.account }; },
      async maybeSingle() { return { data: table === "moderation_subject_state" ? m.moderation : m.account }; },
      then(resolve, reject) { return Promise.resolve({ data: [] }).then(resolve, reject); } };
    return q;
  },
  async rpc() { return { data: [{ id: 1 }] }; },
} }));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("../shared/rateLimit.js", () => ({ rateLimitKeyed: async () => ({ allowed: true }) }));
vi.mock("bcrypt", () => ({ default: { compare: vi.fn(async (given) => given === "right-password"), hash: vi.fn(async () => "test-hash") } }));
vi.mock("../roraArch/models/identityModel.js", () => ({
  findUserByIdentifier: vi.fn(async () => m.user), findUserById: vi.fn(async () => m.user), findUserProfile: vi.fn(async () => ({})),
  findUserByEmail: vi.fn(async () => null), findUserByUsername: vi.fn(async () => null), ensureProfileDefaults: vi.fn(),
  saveUser: vi.fn(), updateLastLogin: vi.fn(),
}));
vi.mock("../roraArch/models/authOnboardingModel.js", () => ({
  listOAuthProviders: vi.fn(async () => []),
  expireActiveVerificationCodes: vi.fn(),
  createVerificationCode: vi.fn(async (row) => { m.codes.set(row.email, { id: 1, ...row, expires_at: row.expiresAt, code_hash: row.codeHash }); }),
  getActiveVerificationCode: vi.fn(async (email) => m.codes.get(email) || null),
  incrementAndGetVerification: vi.fn(async () => ({ attempts: 1, max_attempts: 8 })),
  consumeVerificationCode: vi.fn(),
  findOAuthIdentity: vi.fn(async () => null), updateLastLogin: vi.fn(), createPendingSignup: vi.fn(),
  getPendingSignup: vi.fn(async () => m.pending), insertUser: vi.fn(), setEmailVerified: vi.fn(), setCreatedVia: vi.fn(),
  deletePendingSignup: vi.fn(), createOAuthIdentity: vi.fn(),
}));
vi.mock("../roraArch/models/settingsModel.js", () => ({ getSettingsRow: vi.fn(async () => m.settings), upsertSettingsRow: vi.fn(), updateSettingsDocument: vi.fn() }));
vi.mock("../roraArch/models/accountDeletionModel.js", () => ({ findPendingRequest: async () => null }));
vi.mock("../roraArch/services/accountLifecycleService.js", () => ({ resolveDeactivationForLogin: vi.fn(async () => m.deactivation) }));
vi.mock("../roraArch/services/emailSender.js", () => ({ sendVerificationEmail: vi.fn() }));
vi.mock("../roraArch/models/signupEligibilityModel.js", () => ({
  readDecision: vi.fn(async () => ({ state: "eligible", pending_token: "verified-token", birth_hash: crypto.createHmac("sha256", "fixture-session").update("2000-02-29").digest("hex") })),
  recordDecision: vi.fn(async (_key, hash, rejected) => ({ state: rejected ? "rejected" : "eligible", birth_hash: hash })),
}));
vi.mock("../roraArch/contracts/backerClaimCode.js", () => ({ reserveBackerClaim: vi.fn(async () => ({ ok: true })), finalizeReservation: vi.fn(), releaseReservation: vi.fn() }));
vi.mock("../roraArch/contracts/usernameReservation.js", () => ({
  isWaitlistOnly: vi.fn(async () => m.waitlist), parseSignupUsernameInput: (value) => ({ username: value, hasClaim: false }),
  validateReservationClaim: vi.fn(), markReservationClaimed: vi.fn(), isUsernameActivelyReserved: vi.fn(async () => ({ ok: true, reserved: false })), RESERVATION_ERROR: {},
}));
vi.mock("../roraArch/contracts/connectorContract.js", () => ({ linkDiscordConnector: vi.fn(), refreshDiscordConnectorOnSignIn: vi.fn(), unlinkConnector: vi.fn(), ensureDiscordLinkConnector: vi.fn() }));
vi.mock("../roraArch/services/starterVerseService.js", () => ({ ensureStarterVerseMemberships: vi.fn() }));
vi.mock("../roraArch/services/legalConsentService.js", async (original) => ({ ...(await original()), persistLegalAcceptanceForUser: vi.fn() }));
vi.mock("../roraArch/models/lifecycleVisibility.js", () => ({ getAccountLifecycle: vi.fn(async () => null) }));
vi.mock("../roraArch/services/accountAgeSignalService.js", () => ({ recordAgeSignal: vi.fn(), UNRECORDED_SIGNAL_REASON: "store_signal_unrecorded", readEffectiveAgeStatus: vi.fn(async () => ({ band: "adult" })) }));
vi.mock("../moderationArch/privilege/privStreamNotify.js", () => ({ notifyPrivilegedChange: vi.fn() }));

const { login } = await import("../roraArch/services/identityService.js");
const { verifyTwoFactorLogin } = await import("../roraArch/services/accountSecurityService.js");
const { handleOAuthCallback, signupCompleteProfile, oauthCompleteProfile } = await import("../roraArch/services/authOnboardingService.js");
const { verificationCodeDigest } = await import("../roraArch/contracts/verificationCode.js");

const USER = { id: 42, username: "person", email: "person@example.test", password: "stored-hash", role: "user", birth_date: "2000-01-01", created_via: "email" };

function exchange({ userId = null, body = {}, sessionID = "fixture-session" } = {}) {
  const res = {
    statusCode: 200, body: undefined, location: null,
    status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; },
    redirect(url) { this.location = url; return this; }, cookie() { return this; }, clearCookie() { return this; }, set() { return this; },
  };
  const req = { body, headers: {}, query: {}, ip: "198.51.100.7", sessionID, res, cookies: {} };
  const makeSession = (user) => {
    const s = { cookie: {} };
    if (user) s.user = user;
    s.regenerate = (callback) => { req.sessionID = `${req.sessionID}-rotated`; req.session = makeSession(null); callback(null); };
    s.save = (callback) => callback?.(null);
    return s;
  };
  req.session = makeSession(userId ? { id: userId, username: "current" } : null);
  return { req, res };
}

beforeEach(() => {
  m.user = { ...USER }; m.moderation = null; m.settings = null; m.deactivation = null; m.account = null; m.waitlist = false;
  m.codes.clear(); m.linked.length = 0; m.prepared.length = 0;
});

describe("password sign-in", () => {
  test("linked 'login' once the session is established (also when another account was signed in on this device)", async () => {
    const { req, res } = exchange({ userId: 7, body: { identifier: "person", password: "right-password" } });
    await login(req, res);
    expect(res.statusCode).toBe(200);
    expect(req.session.user.id).toBe(42);
    expect(m.linked).toEqual([{ sessionUserId: 42, userId: 42, via: "login" }]);
    expect(m.prepared).toEqual([42]);
  });

  test("nothing is linked when a gate refuses: wrong password, banned, suspended, dormant", async () => {
    const cases = [
      () => ({ password: "wrong" }),
      () => { m.moderation = { visibility_state: "removed", metadata: { ban_type: "permanent" } }; return {}; },
      () => { m.moderation = { visibility_state: "removed", metadata: { ban_type: "suspension", suspended_until: "2099-01-01" } }; return {}; },
      () => { m.deactivation = { reactivateAfter: "2099-01-01" }; return {}; },
    ];
    for (const arrange of cases) {
      m.moderation = null; m.deactivation = null;
      const override = arrange();
      const { req, res } = exchange({ body: { identifier: "person", password: "right-password", ...override } });
      await login(req, res);
      expect(res.statusCode).toBeGreaterThanOrEqual(400);
      expect(req.session.user).toBeUndefined();
    }
    expect(m.linked).toEqual([]);
  });
});

describe("second factor", () => {
  test("the password step links nothing; the verified code links '2fa' with the session established", async () => {
    m.settings = { settings: { account: { twoFactorEnabled: true } } };
    const { req, res } = exchange({ userId: 7, body: { identifier: "person", password: "right-password" } });
    await login(req, res);
    expect(res.body).toMatchObject({ twoFactorRequired: true });
    expect(m.linked).toEqual([]);
    // Still signed in as the account that was here (adding an account does not sign it out first).
    expect(req.session.user.id).toBe(7);
    const code = "123456";
    const stored = m.codes.get("person@example.test");
    stored.code_hash = verificationCodeDigest({ purpose: stored.purpose, email: "person@example.test", code });
    req.body = { code };
    const verify = { ...res, statusCode: 200, body: undefined };
    await verifyTwoFactorLogin(req, verify);
    expect(verify.statusCode).toBe(200);
    expect(req.session.user.id).toBe(42);
    expect(m.linked).toEqual([{ sessionUserId: 42, userId: 42, via: "2fa" }]);
  });
});

describe("OAuth callback (existing identity)", () => {
  const profile = { provider: "google", providerUserId: "google-42", email: null, emailVerified: false, name: "Person" };
  test("on the web: linked 'oauth' after the session is established", async () => {
    const auth = await import("../roraArch/models/authOnboardingModel.js");
    auth.findOAuthIdentity.mockResolvedValueOnce({ user_id: 42 });
    const { req, res } = exchange({ userId: 7 });
    await handleOAuthCallback(req, res, profile);
    expect(res.location).toBeTruthy();
    expect(req.session.user.id).toBe(42);
    expect(m.linked).toEqual([{ sessionUserId: 42, userId: 42, via: "oauth" }]);
  });

  test("in the mobile handoff's system browser: signed in there, but nothing is linked (the app links at redemption)", async () => {
    const auth = await import("../roraArch/models/authOnboardingModel.js");
    auth.findOAuthIdentity.mockResolvedValueOnce({ user_id: 42 });
    const { req, res } = exchange();
    req.mobileTrialContext = { intent: "login", provider: "google" };
    await handleOAuthCallback(req, res, profile);
    expect(req.session.user.id).toBe(42);
    expect(m.linked).toEqual([]);
    expect(m.prepared).toEqual([]);
  });

  test("a dormant account signs in nowhere and links nothing", async () => {
    const auth = await import("../roraArch/models/authOnboardingModel.js");
    auth.findOAuthIdentity.mockResolvedValueOnce({ user_id: 42 });
    m.deactivation = { reactivateAfter: "2099-01-01" };
    const { req, res } = exchange();
    await handleOAuthCallback(req, res, profile);
    expect(res.location).toContain("account_deactivated");
    expect(m.linked).toEqual([]);
  });

  test("signed in, an explicit Create account with a new provider identity continues to the pending signup; a login round trip still refuses", async () => {
    m.waitlist = true; // the first step after the signed-in guard: observable without creating anything
    const signup = exchange({ userId: 7 });
    signup.req.session.oauthIntent = { provider: "google", intent: "signup", createdAt: Date.now() };
    await handleOAuthCallback(signup.req, signup.res, { ...profile, providerUserId: "google-new" });
    expect(signup.res.location).toContain("signup_waitlist_only");
    const loginTrip = exchange({ userId: 7 });
    loginTrip.req.session.oauthIntent = { provider: "google", intent: "login", createdAt: Date.now() };
    await handleOAuthCallback(loginTrip.req, loginTrip.res, { ...profile, providerUserId: "google-new" });
    expect(loginTrip.res.location).toContain("oauth_already_signed_in");
    expect(m.linked).toEqual([]);
  });
});

describe("sign-up", () => {
  const asRow = (username, name, email, birthDate) => ({ id: 123, username, name, email, birth_date: birthDate, created_at: "2026-11-19T10:00:00Z", eligibility_review_required: false, eligibility_review_reason: null });
  test.each([["email", signupCompleteProfile], ["provider", oauthCompleteProfile]])("%s sign-up: the new account is signed in, then linked 'signup' (also when another account was signed in here)", async (_name, handler) => {
    const identity = await import("../roraArch/models/identityModel.js");
    const auth = await import("../roraArch/models/authOnboardingModel.js");
    identity.saveUser.mockImplementation(async (username, _hash, name, email, birthDate) => { m.account = asRow(username, name, email, birthDate); return { ...m.account }; });
    auth.insertUser.mockImplementation(async ({ username, name, email, birthDate }) => { m.account = asRow(username, name, email, birthDate); return { ...m.account }; });
    const { req, res } = exchange({ userId: 7, body: {
      signupToken: "verified-token", username: "new_roran", name: "Demo", birthDate: "2000-02-29", acceptedTerms: true, acceptedPrivacy: true,
      shownLegal: { idempotencyKey: "11111111-1111-4111-8111-111111111111", ...Object.fromEntries(Object.entries(legalCatalog.current).map(([key, id]) => [key, { id, sha256: legalCatalog.documents[id].sha256 }])) },
    } });
    await handler(req, res);
    expect(res.statusCode, JSON.stringify(res.body)).toBe(201);
    expect(req.session.user.id).toBe(123);
    expect(m.linked).toEqual([{ sessionUserId: 123, userId: 123, via: "signup" }]);
  });
});
