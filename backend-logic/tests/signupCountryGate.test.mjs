/**
 * PS-GEO-API-905 (owner Part 4 §5 G-1): sign-up only from the approved
 * countries, on every new-account path, refused before anything is recorded.
 * REAL signupEligibilityService and authOnboardingService handlers (the sign-up
 * harness of signupBirthday.test.mjs); models are fixtures. The gate is
 * enforced only in production, so these tests set NODE_ENV=production around
 * each request. Country codes are synthetic request headers.
 *
 *   npx vitest run tests/signupCountryGate.test.mjs
 */
import crypto from "node:crypto";
import { legalCatalog } from "../roraArch/contracts/legalCatalog.js";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pending: { email: "demo@example.test", name: "Demo", email_verified: true, password_hash: "hash", expires_at: "2099-01-01", flow: "oauth", provider: "google", provider_user_id: "demo-provider" },
  saveUser: vi.fn(), insertUser: vi.fn(), removePending: vi.fn(), createIdentity: vi.fn(), saveLegal: vi.fn(), recordSignal: vi.fn(), createPending: vi.fn(async () => ({ token: "pending-token" })),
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
  findOAuthIdentity: vi.fn(async () => null), createPendingSignup: mocks.createPending,
  setEmailVerified: vi.fn(), setCreatedVia: vi.fn(), deletePendingSignup: mocks.removePending, createOAuthIdentity: mocks.createIdentity,
}));
vi.mock("../roraArch/models/identityModel.js", () => ({
  saveUser: mocks.saveUser, findUserByUsername: vi.fn(async () => null), findUserByEmail: vi.fn(async () => null),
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
vi.mock("../roraArch/services/accountAgeSignalService.js", () => ({ recordAgeSignal: mocks.recordSignal, UNRECORDED_SIGNAL_REASON: "store_signal_unrecorded" }));
vi.mock("../roraArch/services/emailSender.js", () => ({ sendVerificationEmail: vi.fn() }));
vi.mock("bcrypt", () => ({ default: { hash: vi.fn(async () => "test-hash") } }));

const { signupCompleteProfile, oauthCompleteProfile, signupStart, handleOAuthCallback } = await import("../roraArch/services/authOnboardingService.js");
const { screenSignupBirthday } = await import("../roraArch/services/signupEligibilityService.js");
const eligibilityModel = await import("../roraArch/models/signupEligibilityModel.js");
const regions = await import("../roraArch/contracts/signupRegions.js");

// 2.2.19z.11 (owner, 25 Nov): PH added for the Google Play closed test (data signup-regions-2026-11-25.1).
// 2.2.19z.12 (owner, 26 Nov): MY added, for people aged 18 or older only (adultOnlyCountries; signup-regions-2026-11-26.1).
// 2.2.19z.13 (owner, 27 Nov): KE added, 18 or older only, as MY (signup-regions-2026-11-27.1).
const APPROVED = ["US", "CA", "AR", "CL", "CR", "TT", "JP", "KR", "HK", "SG", "NZ", "CH", "PH", "MY", "KE"];
function request(country, body = {}) {
  const req = {
    sessionID: "fixture-session", headers: country === undefined ? {} : { "cf-ipcountry": country },
    body: { signupToken: "verified-token", username: "new_roran", name: "Demo", birthDate: "2000-02-29", acceptedTerms: true, acceptedPrivacy: true,
      shownLegal: { idempotencyKey: "11111111-1111-4111-8111-111111111111", ...Object.fromEntries(Object.entries(legalCatalog.current).map(([key, id]) => [key, { id, sha256: legalCatalog.documents[id].sha256 }])) }, ...body },
    session: { regenerate: vi.fn((cb) => cb()), save: vi.fn((cb) => cb()) },
  };
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis(), set: vi.fn().mockReturnThis(), redirect: vi.fn() };
  return { req, res };
}
async function inProduction(run) {
  const before = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try { return await run(); } finally { process.env.NODE_ENV = before; }
}
const refusedBody = { ok: false, code: "country_not_available", message: "Rora isn't available in your country yet." };

describe("the data and the decision", () => {
  test("signupRegions.json carries exactly the 15 approved countries (PH since 25 Nov, MY since 26 Nov, KE since 27 Nov) and the gated states (data only)", () => {
    expect([...regions.signupRegions.countries].sort()).toEqual([...APPROVED].sort());
    expect(regions.signupRegions.countries).toHaveLength(15);
    expect(regions.signupRegions.countries).toContain("PH");
    expect(regions.signupRegions.countries).toContain("MY");
    expect(regions.signupRegions.countries).toContain("KE");
    expect(regions.signupRegions.version).toBe("signup-regions-2026-11-27.1");
    // MY (owner, 26 Nov: PDPA Regulations 2013 reg. 3(3)) and KE (owner, 27 Nov: Data Protection Act 2019 s.33) are
    // adult-only, rule 4. Every adult-only country is approved.
    expect(regions.signupRegions.adultOnlyCountries).toEqual(["MY", "KE"]);
    expect(Object.keys(regions.signupRegions.adultOnlyCountriesBasis)).toEqual(["MY", "KE"]);
    expect(regions.signupRegions.adultOnlyCountriesBasis.MY).toMatch(/reg\. 3\(3\)/);
    expect(regions.signupRegions.adultOnlyCountriesBasis.KE).toMatch(/Data Protection Act 2019 s\.33/);
    expect(regions.signupRegions.adultOnlyCountriesBasis.KE).toMatch(/Online Safety Bill 2026/);
    for (const c of regions.signupRegions.adultOnlyCountries) expect(regions.signupRegions.countries, c).toContain(c);
    expect(regions.signupRegions.parentLinkRegions).toEqual(["US-TX"]);
    expect(regions.signupRegions.gatedUsStates).toEqual(["MS", "TN", "TX", "UT", "LA"]);
    expect(Object.keys(regions.signupRegions.gatedUsStatesBasis).sort()).toEqual([...regions.signupRegions.gatedUsStates].sort());
    expect(regions.signupRegions.enforceCountryGate).toBe(true);
  });
  test("the header: trimmed and upper-cased; XX, T1, malformed and absent are not approved while enforced", () => {
    const prod = { NODE_ENV: "production" };
    const at = (v) => regions.countryGateDecision({ headers: v === undefined ? {} : { "cf-ipcountry": v } }, { env: prod });
    for (const c of APPROVED) expect(at(c), c).toEqual({ enforced: true, allowed: true });
    expect(at(" jp ")).toEqual({ enforced: true, allowed: true });
    for (const c of ["GB", "DE", "FR", "BR", "IN", "AU", "ID", "VN", "CN", "RU", "XX", "T1", "U", "USA", "", undefined]) expect(at(c).allowed, String(c)).toBe(false);
  });
  test("PH (owner, 25 Nov, the Play closed test) and MY (26 Nov): allowed in production; XX, T1 and an absent header still fail closed", () => {
    const prod = { NODE_ENV: "production" };
    const at = (v) => regions.countryGateDecision({ headers: v === undefined ? {} : { "cf-ipcountry": v } }, { env: prod });
    expect(at("PH")).toEqual({ enforced: true, allowed: true });
    expect(at(" ph ")).toEqual({ enforced: true, allowed: true });
    expect(at("MY")).toEqual({ enforced: true, allowed: true });
    expect(at(" my ")).toEqual({ enforced: true, allowed: true });
    expect(at("KE")).toEqual({ enforced: true, allowed: true });
    expect(at(" ke ")).toEqual({ enforced: true, allowed: true });
    for (const c of ["XX", "T1", undefined]) expect(at(c), String(c)).toEqual({ enforced: true, allowed: false });
  });
  test("not enforced outside production, or when the data switches it off", () => {
    const req = { headers: { "cf-ipcountry": "GB" } };
    expect(regions.countryGateDecision(req, { env: { NODE_ENV: "development" } })).toEqual({ enforced: false, allowed: true });
    expect(regions.countryGateDecision(req, { env: {} })).toEqual({ enforced: false, allowed: true });
    expect(regions.countryGateDecision(req, { env: { NODE_ENV: "production" }, regions: { ...regions.signupRegions, enforceCountryGate: false } })).toEqual({ enforced: false, allowed: true });
  });
});

describe("every new-account path refuses before anything is recorded", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.saveUser.mockImplementation(async (username, _hash, name, email, birthDate) => ({ id: 123, username, name, email, birth_date: birthDate }));
  });
  test.each([["the birthday screen", screenSignupBirthday, { birthDate: "2000-02-29" }], ["email start", signupStart, { email: "x@example.test", password: "a-long-fixture-password" }],
    ["password completion", signupCompleteProfile, {}], ["social completion", oauthCompleteProfile, {}]])("%s: GB is refused 403 country_not_available; nothing read, recorded or created", async (_name, handler, body) => {
    const { req, res } = request("GB");
    if (handler === screenSignupBirthday) req.body = body; else Object.assign(req.body, body);
    await inProduction(() => handler(req, res));
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(refusedBody);
    expect(eligibilityModel.recordDecision).not.toHaveBeenCalled();
    expect(eligibilityModel.readDecision).not.toHaveBeenCalled();
    expect(mocks.saveUser).not.toHaveBeenCalled();
    expect(mocks.insertUser).not.toHaveBeenCalled();
    expect(JSON.stringify(res.json.mock.calls)).not.toMatch(/GB/);
  });
  test("an absent header (a request that skipped Cloudflare) is refused the same way", async () => {
    const { req, res } = request(undefined);
    await inProduction(() => signupCompleteProfile(req, res));
    expect(res.status).toHaveBeenCalledWith(403);
    expect(mocks.saveUser).not.toHaveBeenCalled();
  });
  test("an approved country completes as before", async () => {
    const { req, res } = request("NZ");
    await inProduction(() => signupCompleteProfile(req, res));
    expect(res.status).toHaveBeenCalledWith(201);
    expect(mocks.saveUser).toHaveBeenCalledOnce();
  });
  test("the OAuth new-account branch redirects with ?error=country_not_available and keeps no pending profile", async () => {
    const { req, res } = request("GB");
    await inProduction(() => handleOAuthCallback(req, res, { provider: "google", providerUserId: "fixture-provider-user", email: "new@example.test", emailVerified: true, name: "New" }));
    expect(res.redirect).toHaveBeenCalledOnce();
    expect(new URL(res.redirect.mock.calls[0][0], "https://app.example").searchParams.get("error")).toBe("country_not_available");
    expect(mocks.createPending).not.toHaveBeenCalled();
  });
  test("outside production nothing is gated (development servers have no Cloudflare)", async () => {
    const { req, res } = request(undefined);
    await signupCompleteProfile(req, res);
    expect(res.status).toHaveBeenCalledWith(201);
  });
});
