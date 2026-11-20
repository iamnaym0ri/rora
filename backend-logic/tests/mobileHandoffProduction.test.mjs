// API release 2.2.13b (owner brief, 11 Nov 2026): the shipped apps' OAuth handoff in an explicit PRODUCTION mode.
// The real /mobile-trial router, the real start wrapper (prepareMobileTrialOAuth) and the real callback wrapper
// (captureMobileTrialCallback), with the real handoff store on an in-memory stand-in for Redis (the store's own
// compare-and-swap script is emulated exactly), express-session, and two cookie jars: the app's and the system
// browser's. The provider is mocked: the "callback" sets the same session markers the ordinary callback sets. No
// network, no database, no provider, no real account.
import { describe, expect, test, vi } from "vitest";
import crypto from "node:crypto";
import express from "express";
import session from "express-session";
import request from "supertest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";

// ─── An in-memory Redis with exactly the commands the handoff store uses ───────────────────────────────────────────
vi.mock("ioredis", () => {
  const data = new Map();
  const live = (k) => { const e = data.get(k); if (!e) return null; if (e.until && e.until <= Date.now()) { data.delete(k); return null; } return e.v; };
  class FakeRedis {
    constructor() { this.status = "wait"; }
    on() { return this; }
    async connect() { this.status = "ready"; }
    async get(k) { return live(k); }
    async set(k, v, ex, ttl, nx) { if (nx === "NX" && live(k) !== null) return null; data.set(k, { v, until: ex === "EX" ? Date.now() + Number(ttl) * 1000 : 0 }); return "OK"; }
    async del(k) { data.delete(k); return 1; }
    // handoffStore.js SWAP: compare the current value, then replace it (with EX) or delete it.
    async eval(_script, _n, k, expected, next, ttl) {
      if (live(k) !== expected) return 0;
      if (next === "") data.delete(k); else data.set(k, { v: next, until: Date.now() + Number(ttl) * 1000 });
      return 1;
    }
  }
  return { default: FakeRedis };
});
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
vi.mock("../shared/rateLimit.js", () => ({ rateLimitKeyed: async () => ({ allowed: true }) }));
vi.mock("../middlewares/requireAuth.js", () => ({ default: (req, res, next) => (req.session?.user ? next() : res.sendStatus(401)) }));
vi.mock("../mobileArch/pushProof.js", () => ({ registerPushProof: async () => ({ ok: true }), removePushProof: async () => {} }));
vi.mock("../shared/protectedData.js", () => ({
  encryptField: ({ purpose, context, plaintext }) => `sealed:${purpose}:${context}:${Buffer.from(plaintext).toString("base64url")}`,
  decryptField: ({ purpose, context, ciphertext }) => {
    const [tag, p, c, body] = String(ciphertext).split(":");
    if (tag !== "sealed" || p !== purpose || c !== context) throw new Error("wrong context");
    return Buffer.from(body, "base64url").toString("utf8");
  },
}));
vi.mock("../roraArch/contracts/sessionGuard.js", () => ({ validateSessionUser: async (req) => ({ ok: true, user: { ...req.session.user } }) }));
vi.mock("../roraArch/contracts/sessionDevice.js", () => ({ stampSessionDevice: () => {} }));
vi.mock("../roraArch/services/signupEligibilityService.js", () => ({
  eligibilityKey: (req) => crypto.createHash("sha256").update(`eligibility:${req.sessionID}`).digest("hex"),
}));
const eligibility = vi.hoisted(() => ({ decisions: new Map(), bound: [] }));
vi.mock("../roraArch/models/signupEligibilityModel.js", () => ({
  readDecision: async (key) => eligibility.decisions.get(key) || null,
  recordDecision: async (key, birthHash) => { const d = { state: "eligible", birth_hash: birthHash }; eligibility.decisions.set(key, d); return d; },
  bindPending: async (key, token) => { eligibility.bound.push({ key, token }); return true; },
  // Release 2.2.16 (migration 52): this file's pending signups are all screened ones (no owning session).
  readPendingSignupOwner: async () => ({ flow: "oauth", owner_key: null }),
  movePendingSignupOwner: async () => false,
}));
const links = vi.hoisted(() => []);
vi.mock("../roraArch/services/authOnboardingService.js", () => ({
  LINK_OUTCOMES: { SUCCESS: "success", ALREADY_MINE: "already_mine" },
  linkProviderIdentity: async (args) => { links.push(args); return { outcome: "success" }; },
}));

const config = await import("../mobileArch/trialConfig.js");
const origins = await import("../mobileArch/webViewOrigins.js");
const { mobileTrialRouter, prepareMobileTrialOAuth, captureMobileTrialCallback } = await import("../mobileArch/mobileTrial.js");

const API = "https://api.rorasocial.com";
const PROD = {
  RORA_MOBILE_HANDOFF_ENABLED: "1", RORA_MOBILE_HANDOFF_API_ORIGIN: API, REDIS_URL: "redis://fixture.invalid:6379",
  GOOGLE_CALLBACK_URL: `${API}/rora/main/auth/google/callback`, DISCORD_CALLBACK_URL: `${API}/rora/main/auth/discord/callback`,
  APPLE_CALLBACK_URL: `${API}/rora/main/auth/apple/callback`, RORA_NATIVE_APP_ORIGINS: "https://localhost,capacitor://localhost",
};
const TRIAL = { RORA_MOBILE_TRIAL_ENABLED: "1", RORA_DEPLOYMENT_TIER: "staging", RORA_MOBILE_TRIAL_API_ORIGIN: "https://api.trial.test",
  RORA_MOBILE_TRIAL_CALLBACK: "roratrial://oauth/return", REDIS_URL: "redis://trial" };

// ─── 1. The configuration matrix ──────────────────────────────────────────────────────────────────────────────────
describe("configuration", () => {
  test("off by default: with the flag unset, production behaves exactly as today", () => {
    expect(config.mobileHandoffConfig({})).toBeNull();
    const { RORA_MOBILE_HANDOFF_ENABLED, ...unflagged } = PROD;
    expect(config.mobileHandoffConfig(unflagged)).toBeNull();
    expect(config.mobileHandoffConfig({ ...PROD, RORA_MOBILE_HANDOFF_ENABLED: "true" })).toBeNull();
    expect(config.mobileTrialConfig(PROD)).toBeNull(); // the development trial never resolves on production values
  });
  test("production mode on: the production API origin, the fixed app callback, Redis required", () => {
    expect(config.mobileHandoffConfig(PROD)).toEqual({ apiOrigin: API, callback: "roratrial://oauth/return", mode: "production" });
    // The callback is not configurable: a stray variable cannot point it elsewhere.
    expect(config.mobileHandoffConfig({ ...PROD, RORA_MOBILE_TRIAL_CALLBACK: "https://attacker.test", RORA_MOBILE_HANDOFF_CALLBACK: "https://attacker.test" }).callback).toBe("roratrial://oauth/return");
  });
  test("wrong origin, wrong callback origin, no Redis, or both modes: refused (closed)", () => {
    for (const origin of ["http://api.rorasocial.com", "https://api.trial.test", "https://rorasocial.com", "https://www.rorasocial.com",
      "https://api.rorasocial.com/rora", "https://api.rorasocial.com:8443", "https://u:p@api.rorasocial.com", "https://api.rorasocial.com/?x=1", "", "not a url"]) {
      expect(() => config.mobileHandoffConfig({ ...PROD, RORA_MOBILE_HANDOFF_API_ORIGIN: origin }), origin).toThrow();
    }
    // Not the API's own public origin: a provider callback that lands elsewhere could never complete a browser leg.
    expect(() => config.mobileHandoffConfig({ ...PROD, GOOGLE_CALLBACK_URL: "https://rorasocial.com/rora/main/auth/google/callback" })).toThrow();
    expect(() => config.mobileHandoffConfig({ ...PROD, APPLE_CALLBACK_URL: "https://api.trial.test/rora/main/auth/apple/callback" })).toThrow();
    expect(() => config.mobileHandoffConfig({ ...PROD, GOOGLE_CALLBACK_URL: "", DISCORD_CALLBACK_URL: "", APPLE_CALLBACK_URL: "" })).toThrow();
    expect(() => config.mobileHandoffConfig({ ...PROD, REDIS_URL: "" })).toThrow(/Redis/);
    expect(() => config.mobileHandoffConfig({ ...PROD, ...TRIAL })).toThrow(/exclusive/);
    expect(() => config.mobileHandoffConfig({ ...TRIAL, RORA_MOBILE_HANDOFF_ENABLED: "1" })).toThrow(/exclusive/);
  });
  test("the development trial is unchanged", () => {
    expect(config.mobileTrialConfig(TRIAL)).toEqual({ apiOrigin: "https://api.trial.test", callback: "roratrial://oauth/return" });
    expect(config.mobileHandoffConfig(TRIAL)).toEqual({ apiOrigin: "https://api.trial.test", callback: "roratrial://oauth/return", mode: "trial" });
    for (const mutation of [{ RORA_DEPLOYMENT_TIER: "production" }, { RORA_MOBILE_TRIAL_API_ORIGIN: API }, { RORA_MOBILE_TRIAL_CALLBACK: "https://attacker.test" }, { REDIS_URL: "" }]) {
      expect(() => config.mobileTrialConfig({ ...TRIAL, ...mutation })).toThrow();
    }
  });
});

// ─── 2. No CORS widening ─────────────────────────────────────────────────────────────────────────────────────────
test("production mode adds no CORS origin: only the operator's RORA_NATIVE_APP_ORIGINS, exactly as with the flag off", () => {
  const { RORA_MOBILE_HANDOFF_ENABLED, ...off } = PROD;
  expect(config.mobileHandoffConfig(PROD).mode).toBe("production");
  expect(origins.trialWebViewOrigins(PROD)).toEqual([]);
  expect(origins.webViewAllowedOrigins(PROD)).toEqual(origins.webViewAllowedOrigins(off));
  expect(origins.webViewAllowedOrigins(PROD)).toEqual(origins.configuredNativeOrigins(PROD));
  expect(origins.webViewAllowedOrigins({ ...PROD, RORA_NATIVE_APP_ORIGINS: "" })).toEqual([]);
  // The trial (development tier) keeps its development origins, unchanged.
  expect(origins.trialWebViewOrigins(TRIAL)).toEqual([...origins.CAPACITOR_WEBVIEW_ORIGINS]);
});

// ─── 3 + 4. The router and an end-to-end handoff ────────────────────────────────────────────────────────────────
function withEnv(env, fn) {
  const keys = new Set([...Object.keys(PROD), ...Object.keys(TRIAL), "RORA_MOBILE_HANDOFF_CALLBACK", "OAUTH_REDIRECT_COMPLETE_URL"]);
  const saved = Object.fromEntries([...keys].map((k) => [k, process.env[k]]));
  for (const k of keys) delete process.env[k];
  Object.assign(process.env, env);
  return Promise.resolve().then(fn).finally(() => { for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } });
}
const PROVIDER_USER = { google: "g-123", discord: "d-123", apple: "a-123" };
function buildApp() {
  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));
  app.use(session({ secret: "fixture-secret", resave: false, saveUninitialized: false, cookie: { secure: false, sameSite: "lax", maxAge: 30 * 86400 * 1000 } }));
  // Test-only: an app session that is already signed in (for the link intent), and a probe of who is signed in.
  app.post("/test/sign-in", (req, res) => { req.session.user = { id: Number(req.body.id) }; req.session.save(() => res.sendStatus(204)); });
  app.get("/test/who", (req, res) => res.json({ user: req.session.user || null }));
  // Test-only: the ordinary birthday screen's result for THIS session (signupEligibilityService keys it by session).
  app.post("/test/screen", (req, res) => {
    req.session.screened = true;
    req.session.save(() => { eligibility.decisions.set(eligibilityKeyFor(req.sessionID), { state: "eligible", birth_hash: "fixture-birth-hash" }); res.json({ key: eligibilityKeyFor(req.sessionID) }); });
  });
  app.use("/rora/main/mobile-trial", mobileTrialRouter);
  for (const provider of ["google", "discord", "apple"]) {
    // The real start wrapper, then the "provider" (mocked: no redirect to a real provider).
    app.get(`/rora/main/auth/${provider}/start`, prepareMobileTrialOAuth(provider), (req, res) => res.redirect(`https://provider.example.invalid/${provider}/authorize`));
    // The real callback wrapper, then a stand-in for the ordinary callback: it sets exactly the session markers the
    // real handleOAuthCallback sets for each outcome and issues the redirect it would issue on the web.
    const callback = [captureMobileTrialCallback, (req, res) => {
      const outcome = req.query.outcome || req.body?.outcome;
      const at = Date.now();
      if (outcome === "login") {
        return req.session.regenerate(() => {
          req.session.user = { id: 42 };
          req.session.oauthLast = { bucket: "existing_identity_login", intent: "login", matchedBy: "oauth_identity", userId: 42, provider, at };
          req.session.save(() => res.redirect("https://rorasocial.com/main/feed"));
        });
      }
      if (outcome === "signup") {
        req.session.oauthLast = { bucket: "pending_signup_created", intent: "signup", provider, at };
        return req.session.save(() => res.redirect(`https://rorasocial.com/register/complete?token=${req.query.token}`));
      }
      if (outcome === "link") {
        req.mobileLinkProof = { provider, providerUserId: PROVIDER_USER[provider], email: null };
        req.session.oauthLast = { bucket: "mobile_link_proof", intent: "link", provider, at };
        return req.session.save(() => res.redirect("https://rorasocial.com/main/settings"));
      }
      return res.redirect("https://rorasocial.com/login?error=oauth_failed");
    }];
    app.get(`/rora/main/auth/${provider}/callback`, ...callback);
    app.post(`/rora/main/auth/${provider}/callback`, ...callback); // Apple: a cross-site form_post
  }
  return app;
}
const token = () => crypto.randomBytes(32).toString("base64url");
const eligibilityKeyFor = (sessionId) => crypto.createHash("sha256").update(`eligibility:${sessionId}`).digest("hex");
const challengeOf = (verifier) => crypto.createHash("sha256").update(verifier).digest("base64url");

/** One app sign-in, as the shipped app runs it: attempt, browser leg, provider callback, roratrial return. */
async function browserLeg(app, appAgent, { provider, intent, outcome, verifier = token(), state = token(), signupToken = crypto.randomUUID() }) {
  const created = await appAgent.post("/rora/main/mobile-trial/attempt").send({ challenge: challengeOf(verifier), state, provider, intent });
  expect(created.status, JSON.stringify(created.body)).toBe(200);
  const browserUrl = new URL(created.body.browserUrl);
  // The shipped app accepts the URL only on its own API origin, this path, and this attempt (mobileOAuth.js).
  expect(browserUrl.origin).toBe(API);
  expect(browserUrl.pathname).toBe(`/rora/main/auth/${provider}/start`);
  expect(browserUrl.searchParams.get("mobile_attempt")).toBe(created.body.attempt);
  const browser = request.agent(app); // the system browser: its own cookie jar
  const start = await browser.get(`${browserUrl.pathname}${browserUrl.search}`);
  expect(start.status).toBe(302);
  expect(start.headers.location).toContain("provider.example.invalid");
  const back = provider === "apple"
    ? await browser.post(`/rora/main/auth/${provider}/callback`).type("form").send({ outcome, code: "provider-code", state: "provider-state" }).query({ token: signupToken })
    : await browser.get(`/rora/main/auth/${provider}/callback`).query({ outcome, token: signupToken });
  expect(back.status).toBe(302);
  const ret = new URL(back.headers.location);
  expect(`${ret.protocol}//${ret.host}${ret.pathname}`).toBe("roratrial://oauth/return");
  expect(ret.searchParams.get("attempt")).toBe(created.body.attempt);
  expect(ret.searchParams.get("state")).toBe(state);
  return { attempt: created.body.attempt, state, verifier, code: ret.searchParams.get("code"), error: ret.searchParams.get("error"), signupToken };
}

describe("production mode, end to end (mocked provider)", () => {
  test("the router: 404 when off (as today), reachable in production mode, push-proof stays closed", () => withEnv({}, async () => {
    const app = buildApp();
    expect((await request(app).post("/rora/main/mobile-trial/attempt").send({})).status).toBe(404);
    expect((await request(app).post("/rora/main/mobile-trial/redeem").send({})).status).toBe(404);
    await withEnv(PROD, async () => {
      const attempt = await request(app).post("/rora/main/mobile-trial/attempt").send({});
      expect(attempt.status).toBe(400); // reached the handoff: an empty body is refused, not unknown
      expect((await request(app).post("/rora/main/mobile-trial/push-proof/remove").send({})).status).toBe(404);
      expect((await request(app).post("/rora/main/mobile-trial/push-proof/register").send({})).status).toBe(404);
    });
    await withEnv({ ...PROD, RORA_MOBILE_HANDOFF_API_ORIGIN: "https://api.trial.test" }, async () => {
      expect((await request(app).post("/rora/main/mobile-trial/attempt").send({})).status).toBe(503); // misconfigured: closed
    });
  }));

  test.each(["google", "discord", "apple"])("login with %s: the browser leg's code redeems only into the app session that asked", (provider) => withEnv(PROD, async () => {
    const app = buildApp();
    const appAgent = request.agent(app);
    const leg = await browserLeg(app, appAgent, { provider, intent: "login", outcome: "login" });
    expect(leg.code).toMatch(/^[A-Za-z0-9_-]{43}$/);
    // An intercepting app holds attempt, state and code, but neither the app's session nor its verifier.
    const intercepted = { attempt: leg.attempt, state: leg.state, code: leg.code };
    expect((await request(app).post("/rora/main/mobile-trial/redeem").send(intercepted)).status).toBe(400);
    expect((await request(app).post("/rora/main/mobile-trial/redeem").send({ ...intercepted, verifier: token() })).status).toBe(400);
    const other = request.agent(app);
    await other.post("/rora/main/mobile-trial/attempt").send({ challenge: challengeOf(token()), state: token(), provider, intent: "login" });
    expect((await other.post("/rora/main/mobile-trial/redeem").send({ ...intercepted, verifier: leg.verifier })).status).toBe(400); // even with the verifier
    // The app's own session without the verifier, or with a wrong state, is refused, and does not burn the attempt.
    expect((await appAgent.post("/rora/main/mobile-trial/redeem").send(intercepted)).status).toBe(400);
    expect((await appAgent.post("/rora/main/mobile-trial/redeem").send({ ...intercepted, verifier: leg.verifier, state: token() })).status).toBe(400);
    expect((await appAgent.get("/test/who")).body.user).toBeNull();
    // The real redemption: the app session becomes the signed-in session.
    const redeemed = await appAgent.post("/rora/main/mobile-trial/redeem").send({ ...intercepted, verifier: leg.verifier });
    expect(redeemed.status, JSON.stringify(redeemed.body)).toBe(200);
    // 2.2.19n S3: deviceLink beside userId (no device store in this test: "failed").
    expect(redeemed.body).toEqual({ userId: 42, deviceLink: "failed" });
    expect((await appAgent.get("/test/who")).body.user).toEqual({ id: 42 });
    // Single use.
    expect((await appAgent.post("/rora/main/mobile-trial/redeem").send({ ...intercepted, verifier: leg.verifier })).status).toBe(400);
  }));

  test("signup: the app gets a pending-signup token (no session), bound to its own screened eligibility", () => withEnv(PROD, async () => {
    const app = buildApp();
    const appAgent = request.agent(app);
    const unscreened = await appAgent.post("/rora/main/mobile-trial/attempt").send({ challenge: challengeOf(token()), state: token(), provider: "google", intent: "signup" });
    // Release 2.2.16 (owner brief, provider sign-up): RESTATED. An app that was not screened may now start a signup:
    // the age check moved to profile setup for the provider path (release2216ProviderSignup.test.mjs). An app that
    // screened first (below) keeps its screened binding exactly as before.
    expect(unscreened.status, JSON.stringify(unscreened.body)).toBe(200);
    // The app's birthday screen runs first, in the app's own session (the ordinary eligibility route).
    const { key } = (await appAgent.post("/test/screen")).body;
    const leg = await browserLeg(app, appAgent, { provider: "google", intent: "signup", outcome: "signup" });
    const redeemed = await appAgent.post("/rora/main/mobile-trial/redeem").send({ attempt: leg.attempt, state: leg.state, code: leg.code, verifier: leg.verifier });
    expect(redeemed.status, JSON.stringify(redeemed.body)).toBe(200);
    expect(redeemed.body).toEqual({ outcome: "signup_continuation", signupToken: leg.signupToken, provider: "google" });
    expect((await appAgent.get("/test/who")).body.user).toBeNull(); // not a session: complete-profile still runs in the app
    expect(eligibility.bound.at(-1)).toEqual({ key, token: leg.signupToken });
  }));

  test.each(["google", "apple"])("link with %s: the provider identity attaches to the signed-in app account only", (provider) => withEnv(PROD, async () => {
    const app = buildApp();
    const appAgent = request.agent(app);
    expect((await appAgent.post("/rora/main/mobile-trial/attempt").send({ challenge: challengeOf(token()), state: token(), provider, intent: "link" })).status).toBe(401);
    await appAgent.post("/test/sign-in").send({ id: 7 });
    const before = links.length;
    const leg = await browserLeg(app, appAgent, { provider, intent: "link", outcome: "link" });
    const redeemed = await appAgent.post("/rora/main/mobile-trial/redeem").send({ attempt: leg.attempt, state: leg.state, code: leg.code, verifier: leg.verifier });
    expect(redeemed.status, JSON.stringify(redeemed.body)).toBe(200);
    expect(redeemed.body).toMatchObject({ outcome: "link_proof", result: "success", provider });
    expect(links.slice(before)).toEqual([{ userId: 7, provider, providerUserId: PROVIDER_USER[provider], email: null, trace: "mobile-link" }]);
  }));

  test("a provider failure returns an error to the app and nothing redeemable", () => withEnv(PROD, async () => {
    const app = buildApp();
    const appAgent = request.agent(app);
    const leg = await browserLeg(app, appAgent, { provider: "discord", intent: "login", outcome: "failed" });
    expect(leg.code).toBeNull();
    expect(leg.error).toBe("mobile_browser_step_required");
    expect((await appAgent.get("/test/who")).body.user).toBeNull();
  }));
});
