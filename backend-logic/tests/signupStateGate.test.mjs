/**
 * PS-AGE-LEGAL-901 (owner Part 4 §4 16-11): 18+ only in the gated US states
 * (signupRegions.json gatedUsStates: MS, TN). A 16-17 person (the effective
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

const { signupCompleteProfile, oauthCompleteProfile, handleOAuthCallback } = await import("../roraArch/services/authOnboardingService.js");
const { login } = await import("../roraArch/services/identityService.js");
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
  test("16-17 in MS or TN is refused; other states, adults and non-US visitors are not", () => {
    expect(regions.signupRegions.gatedUsStates).toEqual(["MS", "TN"]);
    expect(at("US", "MS", { minor: true })).toBe("refused");
    expect(at("US", "tn", { minor: true })).toBe("refused");
    for (const s of ["CA", "NY", "FL", "NE", "UT", "LA", "TX"]) expect(at("US", s, { minor: true }), s).toBe("allowed");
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
  test("the rule: only a gated-state visitor costs an age read; a failed read refuses as retryable", async () => {
    const read = vi.fn(async () => ({ band: "16_17" }));
    expect(await signInRegionRefusal({ headers: headersFor("US", "MS") }, 321, { env: PROD, readStatus: read })).toEqual({ status: 403, body: refused });
    expect(await signInRegionRefusal({ headers: headersFor("US", "NY") }, 321, { env: PROD, readStatus: read })).toBeNull();
    expect(await signInRegionRefusal({ headers: headersFor("US", undefined) }, 321, { env: PROD, readStatus: read })).toBeNull();
    expect(await signInRegionRefusal({ headers: headersFor("US", "MS") }, 321, { env: {}, readStatus: read })).toBeNull();
    expect(read).toHaveBeenCalledTimes(1);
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
    expect(fn.indexOf("signInRegionRefusal(req, pending.userId)")).toBeGreaterThan(0);
    expect(fn.indexOf("signInRegionRefusal(req, pending.userId)")).toBeLessThan(fn.indexOf("establishSessionForUserId(req, pending.userId)"));
  });
});
