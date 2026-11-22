// Release 2.2.15 (owner brief, 12 Nov 2026): app and website sign-in fixes, server side.
//
// The REAL /mobile-trial router, the real start and callback wrappers, the REAL ordinary callback
// (authOnboardingService.handleOAuthCallback), the real link proposal service, the real password login
// (identityService.login) and the real idle-session middleware (sessionTimeout: the one that rewrites a signed-in
// session on every request), behind express-session with a memory store, the real handoff store on an in-memory
// stand-in for Redis, and two cookie jars: the app's and the system browser's. Only the provider (a fixed profile
// per test), the models (vi.fn fixtures) and Redis are stand-ins. No network, no database, no real account.
//
// RED on R″ 9e707361 / GREEN on 2.2.15:
//   C   the app session's lost update erased the attempt binding → the link's redemption was refused (Google, 02:18Z);
//       a refused or failed handoff left no class of failure in the log.
//   3   a provider account no Rora account uses lands on Create account (web redirect; app reason).
//   4   an email match continues in the app as on the web (link proposal moved like the 2FA challenge).
//   5   Register → a provider that is already linked signs the person in, in the app.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";
import express from "express";
import session from "express-session";
import request from "supertest";
import { generateKeyMaterial } from "../shared/protectedData.js";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";
process.env.RORA_DATA_KEY_ACTIVE ||= "k1";
process.env.RORA_DATA_KEY_K1 ||= generateKeyMaterial();
process.env.RORA_VERIFIER_KEY_ACTIVE ||= "k1";
process.env.RORA_VERIFIER_KEY_K1 ||= generateKeyMaterial();

const redisFault = vi.hoisted(() => ({ error: null }));
vi.mock("ioredis", () => {
  const data = new Map();
  const live = (k) => { const e = data.get(k); if (!e) return null; if (e.until && e.until <= Date.now()) { data.delete(k); return null; } return e.v; };
  class FakeRedis {
    constructor() { this.status = "wait"; }
    on() { return this; }
    async connect() { this.status = "ready"; }
    async get(k) { if (redisFault.error) throw redisFault.error; return live(k); }
    async set(k, v, ex, ttl, nx) { if (nx === "NX" && live(k) !== null) return null; data.set(k, { v, until: ex === "EX" ? Date.now() + Number(ttl) * 1000 : 0 }); return "OK"; }
    async del(k) { data.delete(k); return 1; }
    async eval(_script, _n, k, expected, next, ttl) {
      if (live(k) !== expected) return 0;
      if (next === "") data.delete(k); else data.set(k, { v: next, until: Date.now() + Number(ttl) * 1000 });
      return 1;
    }
  }
  return { default: FakeRedis };
});
const f = vi.hoisted(() => ({
  identity: { findUserByIdentifier: vi.fn(), findUserByEmail: vi.fn(), findUserProfile: vi.fn() },
  auth: Object.fromEntries(["findOAuthIdentity", "findOAuthIdentityByUserId", "createOAuthIdentity",
    "listOAuthProviders", "updateLastLogin", "expireActiveVerificationCodes", "createVerificationCode",
    "getActiveVerificationCode", "incrementAndGetVerification", "consumeVerificationCode",
    "createPendingSignup", "deletePendingSignup"].map((k) => [k, vi.fn()])),
  settings: vi.fn(), moderation: vi.fn(), lifecycle: vi.fn(), mail: vi.fn(), compare: vi.fn(), waitlist: vi.fn(),
  eligibility: vi.fn(), decisions: new Map(), bound: [], pendingRows: new Map(),
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));
vi.mock("../roraArch/models/identityModel.js", () => f.identity);
vi.mock("../roraArch/models/authOnboardingModel.js", () => f.auth);
vi.mock("../roraArch/models/settingsModel.js", () => ({ getSettingsRow: f.settings }));
vi.mock("../roraArch/models/accountDeletionModel.js", () => ({ findPendingRequest: async () => null }));
vi.mock("../roraArch/services/accountLifecycleService.js", () => ({ resolveDeactivationForLogin: f.lifecycle }));
vi.mock("../roraArch/services/emailSender.js", () => ({ sendVerificationEmail: f.mail }));
vi.mock("../roraArch/services/friendActivityService.js", () => ({ emitUpdatedProfile: vi.fn() }));
vi.mock("../roraArch/services/starterVerseService.js", () => ({ ensureStarterVerseMemberships: vi.fn() }));
vi.mock("../roraArch/services/legalConsentService.js", () => ({ persistLegalAcceptanceForUser: vi.fn() }));
vi.mock("../roraArch/services/signupEligibilityService.js", () => ({
  assertSignupEligibility: f.eligibility,
  eligibilityKey: (req) => crypto.createHash("sha256").update(`eligibility:${req.sessionID}`).digest("hex"),
  sendEligibilityError: vi.fn(),
  // Release 2.2.16 exports (the provider sign-up path); exercised for real in release2216ProviderSignup.test.mjs.
  decideProviderBirthday: vi.fn(), providerIdentityRejected: async () => false, ELIGIBILITY_REVIEW_MESSAGE: "review",
}));
vi.mock("../roraArch/models/signupEligibilityModel.js", () => ({
  readDecision: async (key) => f.decisions.get(key) || null,
  recordDecision: async (key, birthHash) => { const d = { state: "eligible", birth_hash: birthHash }; f.decisions.set(key, d); return d; },
  bindPending: async (key, token) => { f.bound.push({ key, token }); return true; },
  // Release 2.2.16 (migration 52): the pending signup's owning session, read and moved by the app handoff.
  readPendingSignupOwner: async (token) => f.pendingRows.get(token) || null,
  movePendingSignupOwner: async (token, key) => { const row = f.pendingRows.get(token); if (!row?.owner_key) return false; row.owner_key = key; return true; },
  deleteOwnedProviderSignups: async () => [],
}));
vi.mock("../roraArch/contracts/usernameReservation.js", () => ({ isWaitlistOnly: f.waitlist }));
vi.mock("../shared/mediaUpload.js", () => ({ uploadToBucket: vi.fn() }));
vi.mock("../moderationArch/moderationHooks.js", () => ({ moderateUserProfile: vi.fn() }));
vi.mock("../shared/rateLimit.js", () => ({ rateLimitKeyed: async () => ({ allowed: true }) }));
vi.mock("../shared/logger.js", () => ({ logger: f.log }));
vi.mock("../shared/db.js", () => ({ supabase: { from(table) {
  if (table !== "moderation_subject_state") throw new Error(`Unexpected DB access: ${table}`);
  const query = { select: () => query, eq: () => query, maybeSingle: f.moderation };
  return query;
} } }));
vi.mock("bcrypt", () => ({ default: { compare: f.compare } }));
vi.mock("../middlewares/requireAuth.js", () => ({ default: (req, res, next) => (req.session?.user ? next() : res.sendStatus(401)) }));
vi.mock("../mobileArch/pushProof.js", () => ({ registerPushProof: async () => ({ ok: true }), removePushProof: async () => {} }));
vi.mock("../roraArch/contracts/sessionGuard.js", () => ({ validateSessionUser: async (req) => ({ ok: true, user: { ...req.session.user } }) }));

const { mobileTrialRouter, prepareMobileTrialOAuth, captureMobileTrialCallback } = await import("../mobileArch/mobileTrial.js");
const { handleOAuthCallback } = await import("../roraArch/services/authOnboardingService.js");
const { getOAuthLinkContext } = await import("../roraArch/services/oauthAccountLinkService.js");
const { login } = await import("../roraArch/services/identityService.js");
const { default: sessionTimeout } = await import("../middlewares/sessionTimeout.js");

const API = "https://api.rorasocial.com";
const PROD = {
  RORA_MOBILE_HANDOFF_ENABLED: "1", RORA_MOBILE_HANDOFF_API_ORIGIN: API, REDIS_URL: "redis://fixture.invalid:6379",
  GOOGLE_CALLBACK_URL: `${API}/rora/main/auth/google/callback`, DISCORD_CALLBACK_URL: `${API}/rora/main/auth/discord/callback`,
  APPLE_CALLBACK_URL: `${API}/rora/main/auth/apple/callback`, FRONTEND_URL: "https://rorasocial.com",
};
const USER = { id: 42, email: "person@example.test", username: "person", password: "existing-hash", created_via: "email", birth_date: "2000-01-01" };
const NEW_GOOGLE = { provider: "google", providerUserId: "google-new", email: "nobody@example.test", emailVerified: true, name: "New Person" };
const MATCHING_GOOGLE = { provider: "google", providerUserId: "google-42", email: USER.email, emailVerified: true };
const LINKED_DISCORD = { provider: "discord", providerUserId: "discord-42", email: USER.email, emailVerified: true };
const LINKED_APPLE = { provider: "apple", providerUserId: "apple-42", email: USER.email, emailVerified: true };

const saved = {};
beforeEach(() => {
  vi.resetAllMocks();
  for (const k of Object.keys(PROD)) { saved[k] = process.env[k]; process.env[k] = PROD[k]; }
  redisFault.error = null;
  f.decisions.clear(); f.bound.length = 0; f.pendingRows.clear();
  f.identity.findUserByIdentifier.mockImplementation(async (id) => (String(id) === String(USER.id) || String(id).toLowerCase() === USER.email ? { ...USER } : null));
  f.identity.findUserByEmail.mockImplementation(async (email) => (email === USER.email ? { ...USER } : null));
  f.identity.findUserProfile.mockResolvedValue({});
  // Discord and Apple are linked to USER; the "matching" Google account is not linked to anyone yet.
  f.auth.findOAuthIdentity.mockImplementation(async (provider, providerUserId) => (
    (provider === "discord" && providerUserId === "discord-42") || (provider === "apple" && providerUserId === "apple-42") ? { user_id: USER.id } : null));
  f.auth.findOAuthIdentityByUserId.mockResolvedValue(null);
  f.auth.listOAuthProviders.mockResolvedValue(["discord", "apple"]);
  f.auth.createOAuthIdentity.mockResolvedValue({});
  f.auth.incrementAndGetVerification.mockResolvedValue({ attempts: 1, max_attempts: 8 });
  f.auth.createPendingSignup.mockImplementation(async (row) => {
    const t = row.token || crypto.randomUUID();
    f.pendingRows.set(t, { flow: row.flow, owner_key: row.ownerKey || null });
    return { token: t };
  });
  f.settings.mockResolvedValue({ settings: { account: { twoFactorEnabled: false } } });
  f.compare.mockImplementation(async (password) => password === "correct");
  f.moderation.mockResolvedValue({ data: null });
  f.lifecycle.mockResolvedValue(null);
  f.waitlist.mockResolvedValue(false);
  f.eligibility.mockResolvedValue({});
});
afterEach(() => { for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } });

const deferred = () => { let resolve; const promise = new Promise((r) => { resolve = r; }); return { promise, resolve }; };
let gate = null;
let provider = { profile: null };
function buildApp() {
  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));
  app.use(session({ store: new session.MemoryStore(), secret: "fixture-secret", resave: false, saveUninitialized: false, rolling: true,
    cookie: { secure: false, sameSite: "lax", maxAge: 30 * 86400 * 1000 } }));
  // The production idle-session middleware: a signed-in session is MODIFIED (and so rewritten whole) on every request.
  app.use(sessionTimeout);
  // `staleActivity`: the last recorded activity is older than the activity interval (ten minutes since 22 Nov 2026), so the next request DOES rewrite the session
  // (in production that happens once per ten minutes per signed-in session).
  app.post("/test/sign-in", (req, res) => { req.session.user = { id: Number(req.body.id) }; req.session.lastActivity = Date.now() - (req.body.staleActivity ? 11 * 60_000 : 0); req.session.save(() => res.sendStatus(204)); });
  app.post("/test/set-field", (req, res) => { req.session.webConnectState = req.body.value; req.session.save(() => res.sendStatus(204)); });
  app.get("/test/field", (req, res) => res.json({ value: req.session.webConnectState ?? null, lastActivity: req.session.lastActivity }));
  app.get("/test/who", (req, res) => res.json({ user: req.session.user || null }));
  app.post("/test/screen", (req, res) => {
    req.session.screened = true;
    req.session.save(() => { f.decisions.set(crypto.createHash("sha256").update(`eligibility:${req.sessionID}`).digest("hex"), { state: "eligible", birth_hash: "fixture-birth-hash" }); res.sendStatus(204); });
  });
  // An ordinary signed-in app request (the 5-second /calls/incoming poll on 12 Nov) that READ the session before
  // /attempt saved and finishes after it: the lost update of root cause C.
  app.get("/test/poll", async (req, res) => { gate.loaded.resolve(); await gate.release.promise; res.sendStatus(204); });
  app.use("/rora/main/mobile-trial", mobileTrialRouter);
  app.get("/rora/main/auth/oauth/link-context", getOAuthLinkContext);
  app.post("/rora/main/login", login);
  for (const p of ["google", "discord", "apple"]) {
    // The real start wrapper, then the intent stash the real start route performs (mainController.stashOAuthIntent).
    app.get(`/rora/main/auth/${p}/start`, prepareMobileTrialOAuth(p), (req, res) => {
      req.session.oauthIntent = { provider: p, intent: String(req.query.intent || ""), createdAt: Date.now(), maxAgeMs: 900000, trace: "t" };
      req.session.save(() => res.redirect(`https://provider.example.invalid/${p}/authorize`));
    });
    // The real callback wrapper, then the REAL ordinary callback with the provider's profile.
    const callback = [captureMobileTrialCallback, (req, res) => handleOAuthCallback(req, res, { ...provider.profile })];
    app.get(`/rora/main/auth/${p}/callback`, ...callback);
    app.post(`/rora/main/auth/${p}/callback`, ...callback);
  }
  return app;
}
const token = () => crypto.randomBytes(32).toString("base64url");
const challengeOf = (verifier) => crypto.createHash("sha256").update(verifier).digest("base64url");
// The 2.2.15 app declares handoff version 2; `version: 0` (nothing sent) is the 2.2.14 app (the phones' current builds).
async function createAttempt(appAgent, { provider: p, intent, version = 2 }) {
  const verifier = token(); const state = token();
  const created = await appAgent.post("/rora/main/mobile-trial/attempt").send({ challenge: challengeOf(verifier), state, provider: p, intent, ...(version ? { version } : {}) });
  expect(created.status, JSON.stringify(created.body)).toBe(200);
  return { ...created.body, verifier, state, provider: p };
}
async function browserLeg(app, attempt, profile) {
  provider.profile = profile;
  const url = new URL(attempt.browserUrl);
  const browser = request.agent(app);
  expect((await browser.get(`${url.pathname}${url.search}`)).status).toBe(302);
  const back = attempt.provider === "apple"
    ? await browser.post(`/rora/main/auth/apple/callback`).type("form").send({ code: "provider-code", state: "provider-state" })
    : await browser.get(`/rora/main/auth/${attempt.provider}/callback`).query({ code: "provider-code", state: "provider-state" });
  expect([302, 303]).toContain(back.status);
  const ret = new URL(back.headers.location);
  expect(`${ret.protocol}//${ret.host}${ret.pathname}`).toBe("roratrial://oauth/return");
  return { browser, code: ret.searchParams.get("code"), error: ret.searchParams.get("error"), reason: ret.searchParams.get("reason"), keys: [...ret.searchParams.keys()] };
}
const redeem = (agent, attempt, code) => agent.post("/rora/main/mobile-trial/redeem").send({ attempt: attempt.attempt, state: attempt.state, code, verifier: attempt.verifier });

describe("C: the Google link on 12 Nov (lost update of the app session)", () => {
  test("an app request that overlaps /attempt no longer erases the attempt: the link redeems", async () => {
    const app = buildApp();
    const appAgent = request.agent(app);
    await appAgent.post("/test/sign-in").send({ id: USER.id, staleActivity: true });
    f.auth.findOAuthIdentity.mockResolvedValue(null);
    gate = { loaded: deferred(), release: deferred() };
    const poll = appAgent.get("/test/poll").then((r) => r);      // reads the signed-in session now…
    await gate.loaded.promise;
    const attempt = await createAttempt(appAgent, { provider: "google", intent: "link" });
    gate.release.resolve(); expect((await poll).status).toBe(204); // …and writes it back after /attempt saved
    const leg = await browserLeg(app, attempt, MATCHING_GOOGLE);
    expect(leg.code).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const redeemed = await redeem(appAgent, attempt, leg.code);
    expect(redeemed.status, JSON.stringify(redeemed.body)).toBe(200);
    expect(redeemed.body).toMatchObject({ outcome: "link_proof", result: "connect_success", provider: "google" });
    expect(f.auth.createOAuthIdentity).toHaveBeenCalledWith({ userId: USER.id, provider: "google", providerUserId: "google-42", email: USER.email });
    // Still bound to the app session that asked: another signed-in session with every value is refused.
    const again = await createAttempt(appAgent, { provider: "google", intent: "link" });
    const leg2 = await browserLeg(app, again, MATCHING_GOOGLE);
    const other = request.agent(app); await other.post("/test/sign-in").send({ id: USER.id });
    expect((await redeem(other, again, leg2.code)).status).toBe(400);
    expect((await redeem(appAgent, { ...again, verifier: token() }, leg2.code)).status).toBe(400);
    expect((await redeem(appAgent, again, leg2.code)).status).toBe(200);
    expect((await redeem(appAgent, again, leg2.code)).status).toBe(400); // single use
  });

  test("the class: an ordinary signed-in request no longer rewrites the session, so a field another request saved survives (the web's Connect state)", async () => {
    const app = buildApp();
    const agent = request.agent(app);
    await agent.post("/test/sign-in").send({ id: USER.id });
    gate = { loaded: deferred(), release: deferred() };
    const poll = agent.get("/test/poll").then((r) => r);           // an ordinary request reads the session…
    await gate.loaded.promise;
    await agent.post("/test/set-field").send({ value: "connect-state" }); // …another saves a new field (the Connect start)…
    gate.release.resolve(); expect((await poll).status).toBe(204);  // …and the first one finishes after it
    expect((await agent.get("/test/field")).body.value).toBe("connect-state");
    // Activity is still recorded, at most once per ten minutes since the Redis session speed-ups (22 Nov 2026; was a
    // minute); the thirty-day idle window is unchanged.
    const { ACTIVITY_WRITE_INTERVAL_MS, SESSION_IDLE_MAX_AGE_MS } = await import("../middlewares/sessionTimeout.js");
    expect(ACTIVITY_WRITE_INTERVAL_MS).toBe(600_000); expect(SESSION_IDLE_MAX_AGE_MS).toBe(30 * 86_400_000);
    const stale = request.agent(app);
    await stale.post("/test/sign-in").send({ id: USER.id, staleActivity: true });
    const before = Date.now();
    expect((await stale.get("/test/field")).body.lastActivity).toBeGreaterThanOrEqual(before);
  });

  test("a cancelled attempt is bound the same way (no session marker), and only by its own verifier and state", async () => {
    const app = buildApp();
    const appAgent = request.agent(app);
    const attempt = await createAttempt(appAgent, { provider: "google", intent: "login" });
    const cancel = (agent, body) => agent.post("/rora/main/mobile-trial/cancel").send(body);
    expect((await cancel(request.agent(app), { attempt: attempt.attempt, state: attempt.state, verifier: attempt.verifier })).status).toBe(400);
    expect((await cancel(appAgent, { attempt: attempt.attempt, state: token(), verifier: attempt.verifier })).status).toBe(400);
    expect((await cancel(appAgent, { attempt: attempt.attempt, state: attempt.state, verifier: attempt.verifier })).status).toBe(204);
    expect((await cancel(appAgent, { attempt: attempt.attempt, state: attempt.state, verifier: attempt.verifier })).status).toBe(400);
  });

  test("the failure log names the class of failure and nothing else", async () => {
    const app = buildApp();
    const appAgent = request.agent(app);
    const attempt = await createAttempt(appAgent, { provider: "google", intent: "login" });
    // A refusal: another session presents a real attempt.
    expect((await redeem(request.agent(app), attempt, token())).status).toBe(400);
    expect(f.log.info).toHaveBeenCalledWith({ context: "mobileTrial", code: "mobile_attempt_invalid", check: "app_session", status: 400 }, "Mobile handoff refused");
    // A failure: Redis throws an error whose message carries what must never be logged.
    redisFault.error = Object.assign(new Error(`ECONNRESET ${USER.email} user 42 ${attempt.attempt}`), { name: "ReplyError", code: "ECONNRESET" });
    const failed = await redeem(appAgent, attempt, token());
    expect(failed.status).toBe(503); expect(failed.body).toEqual({ code: "mobile_trial_unavailable" });
    const line = f.log.warn.mock.calls.find(([, msg]) => msg === "Mobile trial operation failed");
    expect(line[0]).toEqual({ context: "mobileTrial", errorClass: "ReplyError", errorCode: "ECONNRESET" });
    expect(JSON.stringify(f.log.warn.mock.calls) + JSON.stringify(f.log.info.mock.calls)).not.toMatch(new RegExp(`${USER.email}|${attempt.attempt}|${attempt.state}`));
  });
});

describe("3: a provider account no Rora account uses lands on Create account", () => {
  // Release 2.2.16 (owner rule, 12 Nov: provider sign-up straight to profile setup): RESTATED. The 2.2.15 Register
  // landing (then the same provider again) is gone: a login round trip with a new provider account creates the pending
  // signup at once, owned by this session, and goes to profile setup, where the age check now happens.
  test("web: the login callback goes straight to profile setup with a pending signup owned by this session", async () => {
    const res = { redirect: vi.fn(), set() { return this; } };
    const req = { query: { intent: "login" }, headers: {}, ip: "127.0.0.1", sessionID: "browser-session", session: { save: (cb) => cb() } };
    await handleOAuthCallback(req, res, NEW_GOOGLE);
    const target = new URL(res.redirect.mock.calls[0][0]);
    expect(target.pathname).toBe("/register/complete");
    expect(target.searchParams.get("via")).toBe("google");
    expect(target.searchParams.get("reason")).toBeNull();
    expect(f.auth.createPendingSignup).toHaveBeenCalledOnce();
    expect(f.auth.createPendingSignup.mock.calls[0][0].ownerKey).toMatch(/^[a-f0-9]{64}$/);
    // Nothing from the provider profile is kept in the session; no account and no session user.
    expect(JSON.stringify(req.session)).not.toMatch(/google-new|nobody@example\.test|New Person/);
    expect(req.session.user).toBeUndefined();
    // A share's next path still travels.
    const res2 = { redirect: vi.fn() };
    await handleOAuthCallback({ query: { intent: "login", next: "/s/abc" }, headers: {}, sessionID: "browser-session-2", session: { save: (cb) => cb() } }, res2, NEW_GOOGLE);
    expect(new URL(res2.redirect.mock.calls[0][0]).searchParams.get("next")).toBe("/s/abc");
  });

  test("app: a login round trip with a new provider account redeems as the signup continuation (no second round trip)", async () => {
    const app = buildApp();
    const appAgent = request.agent(app);
    const attempt = await createAttempt(appAgent, { provider: "google", intent: "login" });
    const leg = await browserLeg(app, attempt, NEW_GOOGLE);
    expect(leg.error).toBeNull();
    expect(leg.keys.sort()).toEqual(["attempt", "code", "state"]);
    const redeemed = await redeem(appAgent, attempt, leg.code);
    expect(redeemed.body).toMatchObject({ outcome: "signup_continuation", provider: "google" });
    expect((await appAgent.get("/test/who")).body.user).toBeNull();
  });

  test("app: every other stop carries the web's own code, from the fixed list only", async () => {
    const app = buildApp();
    // A deactivated account (the web's ?oauth_error=account_deactivated).
    f.lifecycle.mockResolvedValue({ reactivateAfter: "2026-12-01T00:00:00Z" });
    const a = await createAttempt(request.agent(app), { provider: "discord", intent: "login" });
    expect((await browserLeg(app, a, LINKED_DISCORD)).reason).toBe("account_deactivated");
    f.lifecycle.mockResolvedValue(null);
    // An email match the provider did not verify: the web's oauth_email_match_needs_link.
    const b = await createAttempt(request.agent(app), { provider: "google", intent: "login" });
    expect((await browserLeg(app, b, { ...MATCHING_GOOGLE, emailVerified: false })).reason).toBe("oauth_email_match_needs_link");
  });
});

describe("4: an email match continues in the app as it does on the web", () => {
  test("the link proposal moves to the app session (no session, no link), then the account's password links and signs in", async () => {
    const app = buildApp();
    const appAgent = request.agent(app);
    const attempt = await createAttempt(appAgent, { provider: "google", intent: "login" });
    const leg = await browserLeg(app, attempt, MATCHING_GOOGLE);
    expect(leg.code).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(f.auth.createOAuthIdentity).not.toHaveBeenCalled();
    // Intercepted values without the app's session or verifier redeem nothing.
    expect((await redeem(request.agent(app), attempt, leg.code)).status).toBe(400);
    expect((await redeem(appAgent, { ...attempt, verifier: token() }, leg.code)).status).toBe(400);
    const redeemed = await redeem(appAgent, attempt, leg.code);
    expect(redeemed.status, JSON.stringify(redeemed.body)).toBe(200);
    expect(redeemed.body).toEqual({ outcome: "link_confirmation", provider: "google" });
    expect((await redeem(appAgent, attempt, leg.code)).status).toBe(400); // single use
    expect((await appAgent.get("/test/who")).body.user).toBeNull();       // NOT a session
    expect(f.auth.createOAuthIdentity).not.toHaveBeenCalled();             // NOT a link yet
    // The browser's copy is gone; the app session now holds the web's own proposal.
    expect((await leg.browser.get("/rora/main/auth/oauth/link-context")).body.link).toBeNull();
    const context = (await appAgent.get("/rora/main/auth/oauth/link-context")).body;
    expect(context.link).toMatchObject({ provider: "google", identifier: USER.email });
    expect(context.link).not.toHaveProperty("providerUserId");
    // The ordinary password step: a wrong password links nothing; the right one links and signs in.
    expect((await appAgent.post("/rora/main/login").send({ identifier: USER.email, password: "wrong", oauthLinkToken: context.link.token })).status).toBe(401);
    expect(f.auth.createOAuthIdentity).not.toHaveBeenCalled();
    const signedIn = await appAgent.post("/rora/main/login").send({ identifier: USER.email, password: "correct", oauthLinkToken: context.link.token });
    expect(signedIn.status, JSON.stringify(signedIn.body)).toBe(200);
    expect(f.auth.createOAuthIdentity).toHaveBeenCalledWith({ userId: USER.id, provider: "google", providerUserId: "google-42", email: USER.email });
    expect((await appAgent.get("/test/who")).body.user).toMatchObject({ id: USER.id });
  });

  test("the proposal is only moved when the browser leg really staged one for this provider", async () => {
    const app = buildApp();
    const appAgent = request.agent(app);
    const attempt = await createAttempt(appAgent, { provider: "google", intent: "login" });
    // An unverified email stages nothing: the app gets the web's needs-link sentence instead (no code).
    const leg = await browserLeg(app, attempt, { ...MATCHING_GOOGLE, emailVerified: false });
    expect(leg.code).toBeNull(); expect(leg.reason).toBe("oauth_email_match_needs_link");
  });
});

describe("5: Register → a provider that is already linked signs the person in (as on the web)", () => {
  test.each([["discord", LINKED_DISCORD], ["apple", LINKED_APPLE]])("signup intent with linked %s: the app session becomes the signed-in session", async (p, profile) => {
    const app = buildApp();
    const appAgent = request.agent(app);
    await appAgent.post("/test/screen"); // the Register age screen ran first, in the app's own session
    const attempt = await createAttempt(appAgent, { provider: p, intent: "signup" });
    const leg = await browserLeg(app, attempt, profile);
    expect(leg.code).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const redeemed = await redeem(appAgent, attempt, leg.code);
    expect(redeemed.status, JSON.stringify(redeemed.body)).toBe(200);
    // 2.2.19n S3: the redemption also says what happened to this device's account list (no device store here: "failed").
    expect(redeemed.body).toEqual({ userId: USER.id, deviceLink: "failed" });
    expect((await appAgent.get("/test/who")).body.user).toMatchObject({ id: USER.id });
    expect(f.auth.createPendingSignup).not.toHaveBeenCalled();
  });

  test("signup intent: a linked account with two-factor on gets the challenge; an email match gets the proposal", async () => {
    const app = buildApp();
    f.settings.mockResolvedValue({ settings: { account: { twoFactorEnabled: true } } });
    const a = request.agent(app); await a.post("/test/screen");
    const at = await createAttempt(a, { provider: "discord", intent: "signup" });
    const leg = await browserLeg(app, at, LINKED_DISCORD);
    expect((await redeem(a, at, leg.code)).body).toEqual({ outcome: "two_factor_continuation", userId: USER.id });
    f.settings.mockResolvedValue({ settings: { account: { twoFactorEnabled: false } } });
    const b = request.agent(app); await b.post("/test/screen");
    const bt = await createAttempt(b, { provider: "google", intent: "signup" });
    const leg2 = await browserLeg(app, bt, MATCHING_GOOGLE);
    expect((await redeem(b, bt, leg2.code)).body).toEqual({ outcome: "link_confirmation", provider: "google" });
  });

  test("a new person's signup is unchanged: a pending-signup token and no session", async () => {
    const app = buildApp();
    const appAgent = request.agent(app);
    await appAgent.post("/test/screen");
    const attempt = await createAttempt(appAgent, { provider: "google", intent: "signup" });
    const leg = await browserLeg(app, attempt, NEW_GOOGLE);
    const redeemed = await redeem(appAgent, attempt, leg.code);
    expect(redeemed.body).toMatchObject({ outcome: "signup_continuation", provider: "google" });
    expect((await appAgent.get("/test/who")).body.user).toBeNull();
    // Release 2.2.16: restated. A screened signup keeps the screened binding (bound to this app's decision).
    expect(f.bound.length).toBeGreaterThan(0);
  });
});

describe("compatibility: the 2.2.14 app (no handoff version) keeps exactly the returns it understands", () => {
  test("a stop is the bare step error (no reason field its parser would reject); an email match is a stop too", async () => {
    const app = buildApp();
    // Release 2.2.16 (owner rule, provider sign-up): RESTATED. A new provider account on a login round trip is no
    // longer a stop: it is the signup continuation, which the 2.2.14 app has understood since 2.2.13b (it opens
    // profile setup, whose own birthday step it still shows).
    const old = await createAttempt(request.agent(app), { provider: "google", intent: "login", version: 0 });
    const leg = await browserLeg(app, old, NEW_GOOGLE);
    expect(leg.keys.sort()).toEqual(["attempt", "code", "state"]);
    const old2 = await createAttempt(request.agent(app), { provider: "google", intent: "login", version: 0 });
    const leg2 = await browserLeg(app, old2, MATCHING_GOOGLE);
    expect(leg2.keys.sort()).toEqual(["attempt", "error", "state"]);
  });
  test("the fixes it can use still apply: the link survives the overlap, and Register → a linked provider signs in", async () => {
    const app = buildApp();
    const appAgent = request.agent(app);
    await appAgent.post("/test/sign-in").send({ id: USER.id, staleActivity: true });
    f.auth.findOAuthIdentity.mockResolvedValue(null);
    gate = { loaded: deferred(), release: deferred() };
    const poll = appAgent.get("/test/poll").then((r) => r);
    await gate.loaded.promise;
    const attempt = await createAttempt(appAgent, { provider: "google", intent: "link", version: 0 });
    gate.release.resolve(); await poll;
    const leg = await browserLeg(app, attempt, MATCHING_GOOGLE);
    expect((await redeem(appAgent, attempt, leg.code)).body).toMatchObject({ outcome: "link_proof", result: "connect_success" });
    f.auth.findOAuthIdentity.mockImplementation(async (p, id) => (p === "discord" && id === "discord-42" ? { user_id: USER.id } : null));
    const fresh = request.agent(app); await fresh.post("/test/screen");
    const signup = await createAttempt(fresh, { provider: "discord", intent: "signup", version: 0 });
    const leg2 = await browserLeg(app, signup, LINKED_DISCORD);
    // The shape 2.2.14 already handles: userId (2.2.19n adds deviceLink, a field an older app ignores).
    expect((await redeem(fresh, signup, leg2.code)).body).toEqual({ userId: USER.id, deviceLink: "failed" });
  });
});

test("the reason list: the frontend mirror is identical, and every reason has the web's sentence", async () => {
  const { HANDOFF_STEP_REASONS } = await import("../mobileArch/handoffReasons.js");
  const mirror = fs.readFileSync(new URL("../../rora-frontend/src/platform/urlPolicy.js", import.meta.url), "utf8");
  const listed = JSON.parse(`[${mirror.match(/HANDOFF_STEP_REASONS = Object\.freeze\(\[([^\]]*)\]\)/)[1].replace(/'/g, '"').replace(/\/\/[^\n]*/g, "").trim().replace(/,\s*$/, "")}]`);
  expect(listed).toEqual([...HANDOFF_STEP_REASONS]);
  const { KNOWN_OAUTH_ERROR_CODES } = await import("../../rora-frontend/src/main/utils/oauthErrorCopy.js");
  for (const reason of HANDOFF_STEP_REASONS) expect(KNOWN_OAUTH_ERROR_CODES, reason).toContain(reason);
});
