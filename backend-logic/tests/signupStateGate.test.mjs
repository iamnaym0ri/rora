/**
 * PS-AGE-LEGAL-901 (owner Part 4 §4 16-11): 18+ only in the gated US states
 * (signupRegions.json gatedUsStates: MS, TN, TX, UT, LA). A 16-17 person (the effective
 * band under the lowest-age rule) is refused at sign-up (403, or 428 to ask
 * the state when Cloudflare sent none) and gets no session at sign-in
 * (password, second factor, OAuth). Adults are never asked or gated.
 * REAL handlers (sign-up harness of signupBirthday.test.mjs); models are
 * fixtures; the gate is enforced only in production, so NODE_ENV is set
 * around each request. Synthetic headers and mock signals; never a real minor.
 *
 *   npx vitest run tests/signupStateGate.test.mjs
 */
import { readFileSync } from "node:fs";
import crypto from "node:crypto";
import { legalCatalog } from "../roraArch/contracts/legalCatalog.js";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pending: { email: "demo@example.test", name: "Demo", email_verified: true, password_hash: "hash", expires_at: "2099-01-01", flow: "oauth", provider: "google", provider_user_id: "demo-provider" },
  saveUser: vi.fn(), insertUser: vi.fn(), removePending: vi.fn(), createIdentity: vi.fn(), saveLegal: vi.fn(), recordSignal: vi.fn(), createPending: vi.fn(async () => ({ token: "pending-token" })), readStatus: vi.fn(), oauthIdentity: null, account: null,
}));
vi.mock("../roraArch/models/signupEligibilityModel.js", () => ({
  readDecision: vi.fn(async () => ({ state: "eligible", pending_token: "verified-token", birth_hash: crypto.createHmac("sha256", "fixture-session").update("2000-02-29").digest("hex") })),
  recordDecision: vi.fn(async (_key, hash, rejected) => ({ state: rejected ? "rejected" : "eligible", birth_hash: hash })),
}));
vi.mock("../shared/db.js", () => {
  const chain = () => { const q = { select: () => q, eq: () => q, update: () => q, maybeSingle: async () => ({ data: null, error: null }), then: (r) => Promise.resolve({ data: null, error: null }).then(r) }; return q; };
  return { supabase: { from: chain } };
});
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("../shared/rateLimit.js", () => ({ rateLimitKeyed: vi.fn(async () => ({ allowed: true })) }));
vi.mock("../roraArch/models/authOnboardingModel.js", () => ({
  getPendingSignup: vi.fn(async () => mocks.pending), insertUser: mocks.insertUser,
  findOAuthIdentity: vi.fn(async () => mocks.oauthIdentity), createPendingSignup: mocks.createPending, updateLastLogin: vi.fn(), listOAuthProviders: vi.fn(async () => []),
  setEmailVerified: vi.fn(), setCreatedVia: vi.fn(), deletePendingSignup: mocks.removePending, createOAuthIdentity: mocks.createIdentity,
  getActiveVerificationCode: vi.fn(async () => ({ id: "code-1", expires_at: "2999-01-01T00:00:00Z", code_hash: "x" })),
  incrementAndGetVerification: vi.fn(async () => ({ attempts: 1, max_attempts: 8 })), consumeVerificationCode: vi.fn(async () => {}),
}));
vi.mock("../roraArch/models/identityModel.js", () => ({
  saveUser: mocks.saveUser, findUserByUsername: vi.fn(async () => null), findUserByEmail: vi.fn(async () => null), findUserByIdentifier: vi.fn(async () => mocks.account),
  ensureProfileDefaults: vi.fn(), findUserProfile: vi.fn(async () => ({})),
}));
vi.mock("../roraArch/models/settingsModel.js", () => ({ upsertSettingsRow: vi.fn(), getSettingsRow: vi.fn(async () => null) }));
vi.mock("../roraArch/services/accountLifecycleService.js", () => ({ resolveDeactivationForLogin: vi.fn(async () => null) }));
vi.mock("../roraArch/contracts/backerClaimCode.js", () => ({ reserveBackerClaim: vi.fn(async () => ({ ok: true })), finalizeReservation: vi.fn(), releaseReservation: vi.fn() }));
vi.mock("../roraArch/contracts/usernameReservation.js", () => ({
  isWaitlistOnly: vi.fn(async () => false), parseSignupUsernameInput: value => ({ username: value, hasClaim: false }),
  validateReservationClaim: vi.fn(), markReservationClaimed: vi.fn(), isUsernameActivelyReserved: vi.fn(async () => ({ ok: true, reserved: false })), RESERVATION_ERROR: {},
}));
vi.mock("../roraArch/contracts/connectorContract.js", () => ({ linkDiscordConnector: vi.fn(), refreshDiscordConnectorOnSignIn: vi.fn(), unlinkConnector: vi.fn() }));
vi.mock("../roraArch/services/starterVerseService.js", () => ({ ensureStarterVerseMemberships: vi.fn() }));
vi.mock("../roraArch/services/legalConsentService.js", () => ({ persistLegalAcceptanceForUser: mocks.saveLegal }));
vi.mock("../roraArch/services/accountAgeSignalService.js", () => ({ recordAgeSignal: mocks.recordSignal, UNRECORDED_SIGNAL_REASON: "store_signal_unrecorded", readEffectiveAgeStatus: mocks.readStatus }));
vi.mock("../roraArch/services/emailSender.js", () => ({ sendVerificationEmail: vi.fn() }));
vi.mock("bcrypt", () => ({ default: { hash: vi.fn(async () => "test-hash"), compare: vi.fn(async () => true) } }));
vi.mock("../roraArch/contracts/verificationCode.js", async () => ({ ...(await vi.importActual("../roraArch/contracts/verificationCode.js")), verificationCodeMatches: () => ({ ok: true }) }));

const { signupCompleteProfile, oauthCompleteProfile, handleOAuthCallback } = await import("../roraArch/services/authOnboardingService.js");
const { login, establishSessionForUserId } = await import("../roraArch/services/identityService.js");
const { verifyTwoFactorLogin } = await import("../roraArch/services/accountSecurityService.js");
const await_import_region = await import("../roraArch/services/regionGateService.js");
const eligibilityModel = await import("../roraArch/models/signupEligibilityModel.js");
const regions = await import("../roraArch/contracts/signupRegions.js");
const { signInRegionRefusal, signupRegionRefusal } = await import("../roraArch/services/regionGateService.js");
const { signupCompleteProfileSchema } = await import("../roraArch/schemas/signupCompleteProfileSchema.js");

const yearsAgo = (years, extraDays = 0) => { const d = new Date(); d.setUTCFullYear(d.getUTCFullYear() - years); d.setUTCDate(d.getUTCDate() - extraDays); return d.toISOString().slice(0, 10); };
const MINOR = yearsAgo(17, 10), ADULT = "2000-02-29";
const PROD = { NODE_ENV: "production" };
const headersFor = (country, state) => ({ ...(country ? { "cf-ipcountry": country } : {}), ...(state ? { "cf-region-code": state } : {}) });
const shownLegal = () => ({ idempotencyKey: "11111111-1111-4111-8111-111111111111", ...Object.fromEntries(Object.entries(legalCatalog.current).map(([key, id]) => [key, { id, sha256: legalCatalog.documents[id].sha256 }])) });
function request({ country = "US", state, birthDate = MINOR, body = {} } = {}) {
  const req = {
    sessionID: "fixture-session", headers: headersFor(country, state),
    body: { signupToken: "verified-token", username: "new_roran", name: "Demo", birthDate, acceptedTerms: true, acceptedPrivacy: true, shownLegal: shownLegal(), ...body },
    session: { regenerate: vi.fn((cb) => cb()), save: vi.fn((cb) => cb()) },
  };
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis(), set: vi.fn().mockReturnThis(), redirect: vi.fn() };
  eligibilityModel.readDecision.mockResolvedValue({ state: "eligible", pending_token: "verified-token", birth_hash: crypto.createHmac("sha256", "fixture-session").update(birthDate).digest("hex") });
  return { req, res };
}
async function inProduction(run) {
  const before = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try { return await run(); } finally { process.env.NODE_ENV = before; }
}
const refused = { ok: false, code: "region_requires_adult", message: "Rora isn't available to people under 18 in your state yet." };
const required = { ok: false, code: "region_required", message: "Choose your state to continue." };
const iosSignal = (lower, upper) => ({ platform: "ios", source: "apple_declared_age_range", status: "shared", lowerBound: lower, upperBound: upper, observedAt: "2026-10-29T11:00:00Z" });

describe("the rule (data only)", () => {
  const at = (country, state, opts) => regions.stateGateOutcome({ headers: headersFor(country, state) }, { env: PROD, ...opts });
  test("16-17 in MS, TN, TX, UT or LA is refused; other states, adults and non-US visitors are not", () => {
    expect(regions.signupRegions.gatedUsStates).toEqual(["MS", "TN", "TX", "UT", "LA"]);
    expect(at("US", "MS", { minor: true })).toBe("refused");
    expect(at("US", "tn", { minor: true })).toBe("refused");
    // Owner, 23 Nov (#2668): the app-store accountability states.
    for (const s of ["TX", "UT", "LA", "tx"]) expect(at("US", s, { minor: true }), s).toBe("refused");
    for (const s of ["TX", "UT", "LA"]) expect(at("US", s, { minor: false }), s).toBe("allowed");
    for (const s of ["CA", "NY", "FL", "NE", "AR", "GA", "OH", "VA"]) expect(at("US", s, { minor: true }), s).toBe("allowed");
    expect(at("US", "MS", { minor: false })).toBe("allowed");
    expect(at("CA", "MS", { minor: true })).toBe("allowed");
    expect(at("JP", undefined, { minor: true, ask: true })).toBe("allowed");
  });
  test("no header: ask (428) only when asking is possible; a declared state is the fallback, and the header wins", () => {
    expect(at("US", undefined, { minor: true, ask: true })).toBe("region_required");
    expect(at("US", undefined, { minor: true, ask: false })).toBe("allowed");
    expect(at("US", undefined, { minor: true, declaredState: "ms" })).toBe("refused");
    expect(at("US", undefined, { minor: true, declaredState: "NY" })).toBe("allowed");
    expect(at("US", "NY", { minor: true, declaredState: "MS" })).toBe("allowed");
    expect(at("US", "MS", { minor: true, declaredState: "NY" })).toBe("refused");
  });
  test("not enforced outside production or with the data switch off", () => {
    const req = { headers: headersFor("US", "MS") };
    expect(regions.stateGateOutcome(req, { minor: true, env: {} })).toBe("allowed");
    expect(regions.stateGateOutcome(req, { minor: true, env: PROD, regions: { ...regions.signupRegions, enforceStateGates: false } })).toBe("allowed");
  });
  test("sign-up band: lowest-age rule (an adult birthday with a 16-17 store signal is a minor here)", () => {
    const req = { headers: headersFor("US", "MS"), body: {} };
    expect(signupRegionRefusal(req, { birthDate: ADULT, env: PROD })).toBeNull();
    expect(signupRegionRefusal(req, { birthDate: ADULT, ageSignal: iosSignal(16, 17), env: PROD })).toEqual({ status: 403, body: refused });
    expect(signupRegionRefusal(req, { birthDate: MINOR, env: PROD })).toEqual({ status: 403, body: refused });
    expect(signupRegionRefusal(req, { birthDate: MINOR, ageSignal: iosSignal(18, null), env: PROD })).toEqual({ status: 403, body: refused });
  });
  test("schema: region is an optional two-letter code, upper-cased", () => {
    const base = { signupToken: "t", username: "u", birthDate: ADULT, shownLegal: shownLegal(), acceptedTerms: true, acceptedPrivacy: true };
    expect(signupCompleteProfileSchema.parse({ ...base, region: "ms" }).region).toBe("MS");
    expect(signupCompleteProfileSchema.parse(base).region).toBeUndefined();
    for (const bad of ["Mississippi", "M", "M1", ""]) expect(signupCompleteProfileSchema.safeParse({ ...base, region: bad }).success, bad).toBe(false);
  });
});

describe("sign-up: both REAL completion handlers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.saveUser.mockImplementation(async (username, _hash, name, email, birthDate) => ({ id: 123, username, name, email, birth_date: birthDate }));
  });
  test.each([["password", signupCompleteProfile], ["social", oauthCompleteProfile]])("%s: 16-17 from MS is refused 403 before any account; no header gives 428; a declared TN is refused; a declared NY completes", async (_n, handler) => {
    let { req, res } = request({ state: "MS" });
    await inProduction(() => handler(req, res));
    expect(res.status).toHaveBeenCalledWith(403); expect(res.json).toHaveBeenCalledWith(refused);
    expect(mocks.saveUser).not.toHaveBeenCalled(); expect(mocks.insertUser).not.toHaveBeenCalled();
    ({ req, res } = request({}));
    await inProduction(() => handler(req, res));
    expect(res.status).toHaveBeenCalledWith(428); expect(res.json).toHaveBeenCalledWith(required);
    ({ req, res } = request({ body: { region: "TN" } }));
    await inProduction(() => handler(req, res));
    expect(res.status).toHaveBeenCalledWith(403);
    expect(mocks.saveUser).not.toHaveBeenCalled();
    ({ req, res } = request({ body: { region: "NY" } }));
    await inProduction(() => handler(req, res));
    expect(res.status).toHaveBeenCalledWith(201);
    expect(JSON.stringify(res.json.mock.calls)).not.toMatch(/"NY"|"MS"|"TN"/);
  });
  test.each([["password", signupCompleteProfile], ["social", oauthCompleteProfile]])("%s: an adult in MS is never asked or gated", async (_n, handler) => {
    const { req, res } = request({ state: "MS", birthDate: ADULT });
    await inProduction(() => handler(req, res));
    expect(res.status).toHaveBeenCalledWith(201);
  });
});

describe("sign-in: no session for a 16-17 account in a gated state", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.oauthIdentity = null; mocks.account = { id: 321, username: "existing", password: "x", created_via: "password" }; });
  test("the rule: a known non-gated state costs no age read; a gated state or an unknown one is read; a failed read refuses as retryable", async () => {
    const read = vi.fn(async () => ({ band: "16_17" }));
    expect(await signInRegionRefusal({ headers: headersFor("US", "MS") }, 321, { env: PROD, readStatus: read })).toEqual({ status: 403, body: refused });
    expect(await signInRegionRefusal({ headers: headersFor("US", "NY") }, 321, { env: PROD, readStatus: read })).toBeNull();
    // Unknown state: read, and the caller gets region_required (no refusal, no session: see the fallback tests).
    expect(await signInRegionRefusal({ headers: headersFor("US", undefined) }, 321, { env: PROD, readStatus: read })).toBeNull();
    expect(await signInRegionRefusal({ headers: headersFor("US", "MS") }, 321, { env: {}, readStatus: read })).toBeNull();
    expect(read).toHaveBeenCalledTimes(2);
    expect(await signInRegionRefusal({ headers: headersFor("US", "TN") }, 321, { env: PROD, readStatus: async () => ({ band: "adult" }) })).toBeNull();
    expect((await signInRegionRefusal({ headers: headersFor("US", "TN") }, 321, { env: PROD, readStatus: async () => { throw new Error("down"); } })).status).toBe(503);
  });
  test("REAL password login: 403 and no session user for a 16-17 account in MS; an adult signs in", async () => {
    mocks.readStatus.mockResolvedValue({ band: "16_17" });
    const make = (state) => ({ req: { headers: headersFor("US", state), ip: "203.0.113.9", body: { identifier: "existing", password: "fixture" }, session: { regenerate: vi.fn((cb) => cb()), save: vi.fn((cb) => cb()) } },
      res: { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() } });
    let { req, res } = make("MS");
    await inProduction(() => login(req, res));
    expect(res.status).toHaveBeenCalledWith(403); expect(res.json).toHaveBeenCalledWith(refused);
    expect(req.session.user).toBeUndefined();
    expect(mocks.readStatus).toHaveBeenCalledWith(321);
    mocks.readStatus.mockResolvedValue({ band: "adult" });
    ({ req, res } = make("MS"));
    await inProduction(() => login(req, res));
    expect(res.status).not.toHaveBeenCalledWith(403);
    expect(req.session.user).toMatchObject({ id: 321 });
  });
  test("REAL OAuth callback, existing identity: redirect ?error=region_requires_adult and no session user", async () => {
    mocks.oauthIdentity = { user_id: 321 };
    mocks.readStatus.mockResolvedValue({ band: "16_17" });
    const req = { headers: headersFor("US", "TN"), body: {}, query: {}, session: { regenerate: vi.fn((cb) => cb()), save: vi.fn((cb) => cb()) } };
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis(), redirect: vi.fn() };
    await inProduction(() => handleOAuthCallback(req, res, { provider: "google", providerUserId: "fixture-provider-user", email: "existing@example.test", emailVerified: true, name: "Existing" }));
    expect(res.redirect).toHaveBeenCalledOnce();
    expect(new URL(res.redirect.mock.calls[0][0], "https://app.example").searchParams.get("error")).toBe("region_requires_adult");
    expect(req.session.user).toBeUndefined();
  });
  test("the second-factor step re-checks before the session (source order)", () => {
    const src = readFileSync(new URL("../roraArch/services/accountSecurityService.js", import.meta.url), "utf8");
    const fn = src.slice(src.indexOf("export async function verifyTwoFactorLogin"));
    expect(fn.indexOf("signInRegionDecision(req, pending.userId)")).toBeGreaterThan(0);
    expect(fn.indexOf("signInRegionDecision(req, pending.userId)")).toBeLessThan(fn.indexOf("establishSessionForUserId(req, pending.userId)"));
  });
});


// ─── The iMac's review of 2c34e54a (S): a US sign-in with no known state ───
describe("sign-in fallback: a 16-17 account with no known state declares one before any session", () => {
  const { signInRegionDecision, confirmSignInRegion, REGION_CONFIRM_PATH } = await_import_region;
  beforeEach(() => { vi.clearAllMocks(); mocks.oauthIdentity = null; mocks.account = { id: 321, username: "existing", password: "x", created_via: "password", email: "existing@example.test" }; });
  const session = () => ({ regenerate: vi.fn(function (cb) { for (const k of Object.keys(this)) if (!["regenerate", "save"].includes(k)) delete this[k]; cb(); }), save: vi.fn((cb) => cb()) });
  const loginReq = (state, body = {}) => ({ headers: headersFor("US", state), ip: "203.0.113.9", body: { identifier: "existing", password: "fixture", ...body }, session: session() });
  const res = () => ({ status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis(), redirect: vi.fn() });
  const required = { ok: false, code: "region_required", message: "Choose your state to continue.", confirmPath: "/rora/main/auth/region" };
  const confirm = (req, region) => { req.body = { region }; const r = res(); return confirmSignInRegion(req, r, { establish: establishSessionForUserId }).then(() => r); };

  test("the rule: no state + 16-17 = region_required; a declared gated state refuses; a declared other state passes without a read; adults pass; failures never sign in", async () => {
    const minor = vi.fn(async () => ({ band: "16_17" })), adult = async () => ({ band: "adult" });
    expect(REGION_CONFIRM_PATH).toBe("/rora/main/auth/region");
    expect(await signInRegionDecision({ headers: headersFor("US") , body: {} }, 321, { env: PROD, readStatus: minor })).toMatchObject({ outcome: "region_required", status: 428, body: required });
    expect(await signInRegionDecision({ headers: headersFor("US"), body: { region: "tn" } }, 321, { env: PROD, readStatus: minor })).toMatchObject({ outcome: "refused", status: 403 });
    const reads = minor.mock.calls.length;
    expect(await signInRegionDecision({ headers: headersFor("US"), body: { region: "NY" } }, 321, { env: PROD, readStatus: minor })).toEqual({ outcome: "allowed" });
    expect(minor.mock.calls.length).toBe(reads);
    expect(await signInRegionDecision({ headers: headersFor("US", "NY"), body: { region: "MS" } }, 321, { env: PROD, readStatus: minor })).toEqual({ outcome: "allowed" }); // the header wins
    expect(await signInRegionDecision({ headers: headersFor("US"), body: {} }, 321, { env: PROD, readStatus: adult })).toEqual({ outcome: "allowed" });
    expect(await signInRegionDecision({ headers: headersFor("JP"), body: {} }, 321, { env: PROD, readStatus: minor })).toEqual({ outcome: "allowed" });
    expect((await signInRegionDecision({ headers: headersFor("US"), body: {} }, 321, { env: PROD, readStatus: async () => { throw new Error("down"); } })).status).toBe(503);
    expect(await signInRegionDecision({ headers: headersFor("US"), body: {} }, 321, { env: {}, readStatus: minor })).toEqual({ outcome: "allowed" });
  });
  test("REAL password login: 428 and a pending sign-in in this session, no session user; a declared gated state then refuses and ends it; another state completes it", async () => {
    mocks.readStatus.mockResolvedValue({ band: "16_17" });
    let req = loginReq(undefined), r = res();
    await inProduction(() => login(req, r));
    expect(r.status).toHaveBeenCalledWith(428); expect(r.json).toHaveBeenCalledWith(required);
    expect(req.session.user).toBeUndefined();
    expect(req.session.pendingRegionSignIn).toMatchObject({ userId: 321, via: "password" });
    r = await inProduction(() => confirm(req, "TN"));
    expect(r.status).toHaveBeenCalledWith(403); expect(req.session.pendingRegionSignIn).toBeUndefined(); expect(req.session.user).toBeUndefined();
    req = loginReq(undefined); await inProduction(() => login(req, res()));
    r = await inProduction(() => confirm(req, "NY"));
    expect(r.status).toHaveBeenCalledWith(200);
    expect(req.session.user).toMatchObject({ id: 321 });
    expect(req.session.pendingRegionSignIn).toBeUndefined();
  });
  test("REAL password login with a declared state in the login body: TN refused, NY signs in directly; an adult with no state signs in", async () => {
    mocks.readStatus.mockResolvedValue({ band: "16_17" });
    let req = loginReq(undefined, { region: "TN" }), r = res();
    await inProduction(() => login(req, r));
    expect(r.status).toHaveBeenCalledWith(403); expect(req.session.user).toBeUndefined();
    req = loginReq(undefined, { region: "NY" }); await inProduction(() => login(req, res()));
    expect(req.session.user).toMatchObject({ id: 321 });
    mocks.readStatus.mockResolvedValue({ band: "adult" });
    req = loginReq(undefined); await inProduction(() => login(req, res()));
    expect(req.session.user).toMatchObject({ id: 321 });
  });
  test("REAL OAuth (existing identity): redirect ?error=region_required with the sign-in pending; the declared state then completes it", async () => {
    mocks.oauthIdentity = { user_id: 321 };
    mocks.readStatus.mockResolvedValue({ band: "16_17" });
    const req = { headers: headersFor("US"), body: {}, query: {}, session: session() }, r = res();
    await inProduction(() => handleOAuthCallback(req, r, { provider: "google", providerUserId: "fixture-provider-user", email: "existing@example.test", emailVerified: true, name: "Existing" }));
    expect(new URL(r.redirect.mock.calls[0][0], "https://app.example").searchParams.get("error")).toBe("region_required");
    expect(req.session.user).toBeUndefined();
    expect(req.session.pendingRegionSignIn).toMatchObject({ userId: 321, via: "oauth" });
    const done = await inProduction(() => confirm(req, "CA"));
    expect(done.status).toHaveBeenCalledWith(200); expect(req.session.user).toMatchObject({ id: 321 });
  });
  test("REAL second-factor completion: the code is accepted, then 428 with the sign-in pending; a gated state refuses", async () => {
    mocks.readStatus.mockResolvedValue({ band: "16_17" });
    const req = { headers: headersFor("US"), ip: "203.0.113.9", body: { code: "123456" }, session: { ...session(), pendingTwoFactor: { userId: 321, email: "existing@example.test", expiresAt: "2999-01-01T00:00:00Z" } } };
    req.session.regenerate = session().regenerate.bind(req.session);
    const r = res();
    await inProduction(() => verifyTwoFactorLogin(req, r));
    expect(r.status).toHaveBeenCalledWith(428); expect(r.json).toHaveBeenCalledWith(required);
    expect(req.session.user).toBeUndefined();
    expect(req.session.pendingRegionSignIn).toMatchObject({ userId: 321, via: "two_factor" });
    const refused = await inProduction(() => confirm(req, "MS"));
    expect(refused.status).toHaveBeenCalledWith(403); expect(req.session.user).toBeUndefined();
  });
  test("the confirmation's authority: only a sign-in this session completed; expired after 10 minutes; a body user id is ignored; a bad state is 400", async () => {
    const noPending = { headers: headersFor("US"), body: {}, session: session() };
    expect((await confirm(noPending, "NY")).status).toHaveBeenCalledWith(401);
    expect(noPending.session.user).toBeUndefined();
    const stale = { headers: headersFor("US"), body: {}, session: { ...session(), pendingRegionSignIn: { userId: 321, via: "password", at: Date.now() - 11 * 60 * 1000 } } };
    expect((await confirm(stale, "NY")).status).toHaveBeenCalledWith(401);
    expect(stale.session.pendingRegionSignIn).toBeUndefined();
    mocks.readStatus.mockResolvedValue({ band: "adult" });
    const fresh = { headers: headersFor("US"), body: {}, session: { ...session(), pendingRegionSignIn: { userId: 321, via: "password", at: Date.now() } } };
    fresh.session.regenerate = session().regenerate.bind(fresh.session);
    const bad = res(); fresh.body = { region: "Mississippi" };
    await confirmSignInRegion(fresh, bad, { establish: establishSessionForUserId });
    expect(bad.status).toHaveBeenCalledWith(400);
    fresh.body = { region: "NY", userId: 999 };
    const ok = res(); await inProduction(() => confirmSignInRegion(fresh, ok, { establish: establishSessionForUserId }));
    expect(ok.status).toHaveBeenCalledWith(200);
    expect(fresh.session.user).toMatchObject({ id: 321 });
  });
});


// ─── 2.2.19z.12 (owner, 26 Nov 2026, #2861): Malaysia is open to people aged 18 or older only ───
// signupRegions.json adultOnlyCountries ["MY"] (PDPA Regulations 2013 reg. 3(3), rule 4). A 16-17 person whose
// visitor country is MY gets the gated-state outcome at every place the state gates decide; no state is asked.
describe("adult-only countries (MY): the gated-state outcome, never a state question", () => {
  const { signInRegionDecision, confirmSignInRegion } = await_import_region;
  const session = () => ({ regenerate: vi.fn(function (cb) { for (const k of Object.keys(this)) if (!["regenerate", "save"].includes(k)) delete this[k]; cb(); }), save: vi.fn((cb) => cb()) });
  const res = () => ({ status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis(), redirect: vi.fn() });
  const at = (country, opts) => regions.stateGateOutcome({ headers: headersFor(country) }, { env: PROD, ...opts });
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.oauthIdentity = null;
    mocks.account = { id: 321, username: "existing", password: "x", created_via: "password", email: "existing@example.test" };
    mocks.saveUser.mockImplementation(async (username, _hash, name, email, birthDate) => ({ id: 123, username, name, email, birth_date: birthDate }));
  });

  test("the rule: MY 16-17 refused (even with ask, a region header or a declared state); MY adults, PH 16-17 and the US cases unchanged", () => {
    expect(regions.signupRegions.adultOnlyCountries).toEqual(["MY", "KE"]); // KE since 2.2.19z.13
    expect(at("MY", { minor: true })).toBe("refused");
    expect(at("my", { minor: true, ask: true })).toBe("refused");
    expect(regions.stateGateOutcome({ headers: headersFor("MY", "14") }, { env: PROD, minor: true, ask: true })).toBe("refused");
    expect(at("MY", { minor: true, ask: true, declaredState: "NY" })).toBe("refused");
    expect(at("MY", { minor: false, ask: true })).toBe("allowed");
    expect(regions.adultOnlyCountry({ headers: headersFor("MY") })).toBe(true);
    for (const c of ["PH", "JP", "NZ", "CA"]) expect(at(c, { minor: true, ask: true }), c).toBe("allowed");
    expect(at("US", { minor: true, ask: true })).toBe("region_required"); // region_required stays US-only
    for (const s of ["MS", "TN", "TX", "UT", "LA"]) expect(regions.stateGateOutcome({ headers: headersFor("US", s) }, { env: PROD, minor: true }), s).toBe("refused");
    for (const c of ["XX", "T1", undefined]) { expect(regions.adultOnlyCountry({ headers: headersFor(c) }), String(c)).toBe(false); expect(at(c, { minor: true, ask: true }), String(c)).toBe("allowed"); }
  });
  test("not enforced outside production, or with enforceStateGates off (the same switch as the states)", () => {
    const req = { headers: headersFor("MY") };
    expect(regions.stateGateOutcome(req, { minor: true, env: {} })).toBe("allowed");
    expect(regions.stateGateOutcome(req, { minor: true, env: { NODE_ENV: "development" } })).toBe("allowed");
    expect(regions.stateGateOutcome(req, { minor: true, env: PROD, regions: { ...regions.signupRegions, enforceStateGates: false } })).toBe("allowed");
    expect(signupRegionRefusal({ headers: headersFor("MY"), body: {} }, { birthDate: MINOR, env: {} })).toBeNull();
  });
  test("sign-up band: the lowest-age rule applies (an adult birthday with a 16-17 store signal is refused in MY)", () => {
    const req = { headers: headersFor("MY"), body: {} };
    expect(signupRegionRefusal(req, { birthDate: ADULT, env: PROD })).toBeNull();
    expect(signupRegionRefusal(req, { birthDate: MINOR, env: PROD })).toEqual({ status: 403, body: refused });
    expect(signupRegionRefusal(req, { birthDate: ADULT, ageSignal: iosSignal(16, 17), env: PROD })).toEqual({ status: 403, body: refused });
    expect(signupRegionRefusal({ headers: headersFor("PH"), body: {} }, { birthDate: MINOR, env: PROD })).toBeNull();
  });
  test.each([["email (password)", signupCompleteProfile], ["OAuth (social)", oauthCompleteProfile]])("REAL %s sign-up: MY 16-17 is refused 403 before any account; an MY adult completes and is never asked a state; PH 16-17 completes", async (_n, handler) => {
    let { req, res: r } = request({ country: "MY" });
    await inProduction(() => handler(req, r));
    expect(r.status).toHaveBeenCalledWith(403); expect(r.json).toHaveBeenCalledWith(refused);
    expect(mocks.saveUser).not.toHaveBeenCalled(); expect(mocks.insertUser).not.toHaveBeenCalled();
    ({ req, res: r } = request({ country: "MY", body: { region: "NY" } }));
    await inProduction(() => handler(req, r));
    expect(r.status).toHaveBeenCalledWith(403);
    expect(mocks.saveUser).not.toHaveBeenCalled();
    ({ req, res: r } = request({ country: "MY", birthDate: ADULT }));
    await inProduction(() => handler(req, r));
    expect(r.status).not.toHaveBeenCalledWith(428);
    expect(r.status).toHaveBeenCalledWith(201);
    ({ req, res: r } = request({ country: "PH" }));
    await inProduction(() => handler(req, r));
    expect(r.status).toHaveBeenCalledWith(201);
    expect(JSON.stringify(r.json.mock.calls)).not.toMatch(/"MY"|"PH"/);
  });
  test("the sign-in rule: MY 16-17 refused (a declared state changes nothing), MY adult allowed, PH 16-17 allowed without a read; a failed read is 503; off outside production", async () => {
    const minor = vi.fn(async () => ({ band: "16_17" })), adult = async () => ({ band: "adult" });
    expect(await signInRegionDecision({ headers: headersFor("MY"), body: {} }, 321, { env: PROD, readStatus: minor })).toEqual({ outcome: "refused", status: 403, body: refused });
    expect(await signInRegionDecision({ headers: headersFor("MY"), body: { region: "NY" } }, 321, { env: PROD, readStatus: minor })).toMatchObject({ outcome: "refused", status: 403 });
    expect(await signInRegionDecision({ headers: headersFor("MY"), body: {} }, 321, { env: PROD, readStatus: adult })).toEqual({ outcome: "allowed" });
    const reads = minor.mock.calls.length;
    expect(await signInRegionDecision({ headers: headersFor("PH"), body: {} }, 321, { env: PROD, readStatus: minor })).toEqual({ outcome: "allowed" });
    expect(minor.mock.calls.length).toBe(reads);
    expect((await signInRegionDecision({ headers: headersFor("MY"), body: {} }, 321, { env: PROD, readStatus: async () => { throw new Error("down"); } })).status).toBe(503);
    expect(await signInRegionDecision({ headers: headersFor("MY"), body: {} }, 321, { env: {}, readStatus: minor })).toEqual({ outcome: "allowed" });
    expect(await signInRegionDecision({ headers: headersFor("US", "TX"), body: {} }, 321, { env: PROD, readStatus: minor })).toMatchObject({ outcome: "refused", status: 403 });
    expect(await signInRegionDecision({ headers: headersFor("US"), body: {} }, 321, { env: PROD, readStatus: minor })).toMatchObject({ outcome: "region_required", status: 428 });
  });
  test("REAL password login: an MY 16-17 account gets 403 and no session (nothing pending); an MY adult signs in", async () => {
    mocks.readStatus.mockResolvedValue({ band: "16_17" });
    const make = () => ({ headers: headersFor("MY"), ip: "203.0.113.9", body: { identifier: "existing", password: "fixture" }, session: session() });
    let req = make(), r = res();
    await inProduction(() => login(req, r));
    expect(r.status).toHaveBeenCalledWith(403); expect(r.json).toHaveBeenCalledWith(refused);
    expect(req.session.user).toBeUndefined(); expect(req.session.pendingRegionSignIn).toBeUndefined();
    mocks.readStatus.mockResolvedValue({ band: "adult" });
    req = make(); await inProduction(() => login(req, res()));
    expect(req.session.user).toMatchObject({ id: 321 });
  });
  test("REAL OAuth callback, existing identity: an MY 16-17 account is redirected ?error=region_requires_adult with no session", async () => {
    mocks.oauthIdentity = { user_id: 321 };
    mocks.readStatus.mockResolvedValue({ band: "16_17" });
    const req = { headers: headersFor("MY"), body: {}, query: {}, session: session() }, r = res();
    await inProduction(() => handleOAuthCallback(req, r, { provider: "google", providerUserId: "fixture-provider-user", email: "existing@example.test", emailVerified: true, name: "Existing" }));
    expect(new URL(r.redirect.mock.calls[0][0], "https://app.example").searchParams.get("error")).toBe("region_requires_adult");
    expect(req.session.user).toBeUndefined(); expect(req.session.pendingRegionSignIn).toBeUndefined();
  });
  test("REAL second-factor completion: an MY 16-17 account gets 403 and no session", async () => {
    mocks.readStatus.mockResolvedValue({ band: "16_17" });
    const req = { headers: headersFor("MY"), ip: "203.0.113.9", body: { code: "123456" }, session: { ...session(), pendingTwoFactor: { userId: 321, email: "existing@example.test", expiresAt: "2999-01-01T00:00:00Z" } } };
    req.session.regenerate = session().regenerate.bind(req.session);
    const r = res();
    await inProduction(() => verifyTwoFactorLogin(req, r));
    expect(r.status).toHaveBeenCalledWith(403); expect(r.json).toHaveBeenCalledWith(refused);
    expect(req.session.user).toBeUndefined(); expect(req.session.pendingRegionSignIn).toBeUndefined();
  });
  test("a pending US region confirmation finished from MY by a 16-17 account is refused (the declared state can't open MY)", async () => {
    mocks.readStatus.mockResolvedValue({ band: "16_17" });
    const req = { headers: headersFor("MY"), body: { region: "NY" }, session: { ...session(), pendingRegionSignIn: { userId: 321, via: "password", at: Date.now() } } };
    const r = res();
    await inProduction(() => confirmSignInRegion(req, r, { establish: establishSessionForUserId }));
    expect(r.status).toHaveBeenCalledWith(403);
    expect(req.session.user).toBeUndefined(); expect(req.session.pendingRegionSignIn).toBeUndefined();
  });
});


// ─── 2.2.19z.13 (owner, 27 Nov 2026, #2870): Kenya is open to people aged 18 or older only, as Malaysia ───
// Data only: signupRegions.json adultOnlyCountries ["MY", "KE"] (Data Protection Act 2019 s.33, rule 4). z.12's
// adultOnlyCountry() decides it; no code changed. MY, PH and the US cases are restated alongside.
describe("adult-only countries (KE, 2.2.19z.13): the same outcome as MY", () => {
  const { signInRegionDecision } = await_import_region;
  const session = () => ({ regenerate: vi.fn(function (cb) { for (const k of Object.keys(this)) if (!["regenerate", "save"].includes(k)) delete this[k]; cb(); }), save: vi.fn((cb) => cb()) });
  const res = () => ({ status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis(), redirect: vi.fn() });
  const at = (country, opts) => regions.stateGateOutcome({ headers: headersFor(country) }, { env: PROD, ...opts });
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.oauthIdentity = null;
    mocks.account = { id: 321, username: "existing", password: "x", created_via: "password", email: "existing@example.test" };
    mocks.saveUser.mockImplementation(async (username, _hash, name, email, birthDate) => ({ id: 123, username, name, email, birth_date: birthDate }));
  });

  test("the rule: KE 16-17 refused (even with ask or a declared state); KE adults allowed; MY still refused, PH allowed, US unchanged; off outside production", () => {
    expect(regions.signupRegions.adultOnlyCountries).toContain("KE");
    expect(regions.adultOnlyCountry({ headers: headersFor("KE") })).toBe(true);
    expect(regions.adultOnlyCountry({ headers: headersFor(" ke ") })).toBe(true);
    expect(at("KE", { minor: true })).toBe("refused");
    expect(at("KE", { minor: true, ask: true })).toBe("refused");
    expect(at("KE", { minor: true, ask: true, declaredState: "NY" })).toBe("refused");
    expect(at("KE", { minor: false, ask: true })).toBe("allowed");
    expect(at("MY", { minor: true, ask: true })).toBe("refused");
    expect(at("PH", { minor: true, ask: true })).toBe("allowed");
    expect(at("US", { minor: true, ask: true })).toBe("region_required");
    for (const s of ["MS", "TN", "TX", "UT", "LA"]) expect(regions.stateGateOutcome({ headers: headersFor("US", s) }, { env: PROD, minor: true }), s).toBe("refused");
    for (const c of ["XX", "T1", undefined]) expect(regions.adultOnlyCountry({ headers: headersFor(c) }), String(c)).toBe(false);
    expect(regions.stateGateOutcome({ headers: headersFor("KE") }, { minor: true, env: {} })).toBe("allowed");
    expect(regions.stateGateOutcome({ headers: headersFor("KE") }, { minor: true, env: PROD, regions: { ...regions.signupRegions, enforceStateGates: false } })).toBe("allowed");
    expect(signupRegionRefusal({ headers: headersFor("KE"), body: {} }, { birthDate: MINOR, env: PROD })).toEqual({ status: 403, body: refused });
    expect(signupRegionRefusal({ headers: headersFor("KE"), body: {} }, { birthDate: ADULT, ageSignal: iosSignal(16, 17), env: PROD })).toEqual({ status: 403, body: refused });
    expect(signupRegionRefusal({ headers: headersFor("KE"), body: {} }, { birthDate: ADULT, env: PROD })).toBeNull();
  });
  test.each([["email (password)", signupCompleteProfile], ["OAuth (social)", oauthCompleteProfile]])("REAL %s sign-up: KE 16-17 is refused 403 before any account; a KE adult completes and is never asked a state; MY 16-17 still refused", async (_n, handler) => {
    let { req, res: r } = request({ country: "KE" });
    await inProduction(() => handler(req, r));
    expect(r.status).toHaveBeenCalledWith(403); expect(r.json).toHaveBeenCalledWith(refused);
    expect(mocks.saveUser).not.toHaveBeenCalled(); expect(mocks.insertUser).not.toHaveBeenCalled();
    ({ req, res: r } = request({ country: "KE", body: { region: "NY" } }));
    await inProduction(() => handler(req, r));
    expect(r.status).toHaveBeenCalledWith(403);
    ({ req, res: r } = request({ country: "MY" }));
    await inProduction(() => handler(req, r));
    expect(r.status).toHaveBeenCalledWith(403);
    expect(mocks.saveUser).not.toHaveBeenCalled();
    ({ req, res: r } = request({ country: "KE", birthDate: ADULT }));
    await inProduction(() => handler(req, r));
    expect(r.status).not.toHaveBeenCalledWith(428);
    expect(r.status).toHaveBeenCalledWith(201);
    expect(JSON.stringify(r.json.mock.calls)).not.toMatch(/"KE"/);
  });
  test("the sign-in rule: KE 16-17 refused, KE adult allowed, a failed read is 503, off outside production", async () => {
    const minor = async () => ({ band: "16_17" }), adult = async () => ({ band: "adult" });
    expect(await signInRegionDecision({ headers: headersFor("KE"), body: {} }, 321, { env: PROD, readStatus: minor })).toEqual({ outcome: "refused", status: 403, body: refused });
    expect(await signInRegionDecision({ headers: headersFor("KE"), body: { region: "NY" } }, 321, { env: PROD, readStatus: minor })).toMatchObject({ outcome: "refused", status: 403 });
    expect(await signInRegionDecision({ headers: headersFor("KE"), body: {} }, 321, { env: PROD, readStatus: adult })).toEqual({ outcome: "allowed" });
    expect((await signInRegionDecision({ headers: headersFor("KE"), body: {} }, 321, { env: PROD, readStatus: async () => { throw new Error("down"); } })).status).toBe(503);
    expect(await signInRegionDecision({ headers: headersFor("KE"), body: {} }, 321, { env: {}, readStatus: minor })).toEqual({ outcome: "allowed" });
    expect(await signInRegionDecision({ headers: headersFor("MY"), body: {} }, 321, { env: PROD, readStatus: minor })).toMatchObject({ outcome: "refused" });
    expect(await signInRegionDecision({ headers: headersFor("PH"), body: {} }, 321, { env: PROD, readStatus: minor })).toEqual({ outcome: "allowed" });
  });
  test("REAL password login: a KE 16-17 account gets 403 and no session; a KE adult signs in", async () => {
    mocks.readStatus.mockResolvedValue({ band: "16_17" });
    const make = () => ({ headers: headersFor("KE"), ip: "203.0.113.9", body: { identifier: "existing", password: "fixture" }, session: session() });
    let req = make(), r = res();
    await inProduction(() => login(req, r));
    expect(r.status).toHaveBeenCalledWith(403); expect(r.json).toHaveBeenCalledWith(refused);
    expect(req.session.user).toBeUndefined(); expect(req.session.pendingRegionSignIn).toBeUndefined();
    mocks.readStatus.mockResolvedValue({ band: "adult" });
    req = make(); await inProduction(() => login(req, res()));
    expect(req.session.user).toMatchObject({ id: 321 });
  });
  test("REAL OAuth callback and second factor: a KE 16-17 account gets region_requires_adult and no session", async () => {
    mocks.oauthIdentity = { user_id: 321 };
    mocks.readStatus.mockResolvedValue({ band: "16_17" });
    const oreq = { headers: headersFor("KE"), body: {}, query: {}, session: session() }, or = res();
    await inProduction(() => handleOAuthCallback(oreq, or, { provider: "google", providerUserId: "fixture-provider-user", email: "existing@example.test", emailVerified: true, name: "Existing" }));
    expect(new URL(or.redirect.mock.calls[0][0], "https://app.example").searchParams.get("error")).toBe("region_requires_adult");
    expect(oreq.session.user).toBeUndefined();
    const treq = { headers: headersFor("KE"), ip: "203.0.113.9", body: { code: "123456" }, session: { ...session(), pendingTwoFactor: { userId: 321, email: "existing@example.test", expiresAt: "2999-01-01T00:00:00Z" } } };
    treq.session.regenerate = session().regenerate.bind(treq.session);
    const tr = res();
    await inProduction(() => verifyTwoFactorLogin(treq, tr));
    expect(tr.status).toHaveBeenCalledWith(403); expect(tr.json).toHaveBeenCalledWith(refused);
    expect(treq.session.user).toBeUndefined();
  });
});
