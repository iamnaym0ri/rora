// Release 2.2.19k S3 (owner brief J1–J5): "Add account" through the shipped apps' OAuth handoff, WITHOUT logging out
// first. The REAL /mobile-trial router, the real start and callback wrappers and the real handoff store (on the same
// in-memory Redis stand-in tests/mobileHandoffProduction.test.mjs uses), express-session, and two cookie jars: the
// app's and the system browser's. The provider and the ordinary callback are stand-ins that set exactly the session
// markers the real callback sets. The account-device hooks are recorded, not run (their own suite runs them).
//   - a signed-in app can start a login or a signup (before 2.2.19k: 409 mobile_logout_required);
//   - a login redemption rotates the app session to the new account and links it to THIS app's device ('handoff'),
//     after the session exists; nothing is linked in the system browser;
//   - a signup redemption hands the pending signup to the signed-in app session (complete-profile does the rest);
//   - a second factor redeemed into a signed-in app session keeps it signed in until the code is verified;
//   - a link still requires a signed-in app session (unchanged).
import { describe, expect, test, vi } from "vitest";
import crypto from "node:crypto";
import express from "express";
import session from "express-session";
import request from "supertest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";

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
  readPendingSignupOwner: async () => ({ flow: "oauth", owner_key: null }),
  movePendingSignupOwner: async () => false,
}));
vi.mock("../roraArch/services/authOnboardingService.js", () => ({
  LINK_OUTCOMES: { SUCCESS: "success", ALREADY_MINE: "already_mine" },
  linkProviderIdentity: async () => ({ outcome: "success" }),
}));
const hooks = vi.hoisted(() => ({ linked: [], prepared: [], deviceLink: null }));
vi.mock("../roraArch/services/accountDevices.js", () => ({
  linkSignedInAccount: async (req, args) => {
    hooks.linked.push({ sessionUserId: req.session?.user?.id ?? null, ...args });
    if (hooks.deviceLink) req.accountDeviceLink = hooks.deviceLink;
    return { linked: hooks.deviceLink !== "full" };
  },
  prepareSessionDevice: async (req) => { hooks.prepared.push(req.session?.user?.id ?? null); return null; },
}));

const { mobileTrialRouter, prepareMobileTrialOAuth, captureMobileTrialCallback } = await import("../mobileArch/mobileTrial.js");

const API = "https://api.rorasocial.com";
const PROD = {
  RORA_MOBILE_HANDOFF_ENABLED: "1", RORA_MOBILE_HANDOFF_API_ORIGIN: API, REDIS_URL: "redis://fixture.invalid:6379",
  GOOGLE_CALLBACK_URL: `${API}/rora/main/auth/google/callback`, DISCORD_CALLBACK_URL: `${API}/rora/main/auth/discord/callback`,
  APPLE_CALLBACK_URL: `${API}/rora/main/auth/apple/callback`, RORA_NATIVE_APP_ORIGINS: "https://localhost,capacitor://localhost",
};
function withEnv(env, fn) {
  const keys = new Set([...Object.keys(PROD), "RORA_MOBILE_TRIAL_ENABLED", "RORA_DEPLOYMENT_TIER", "RORA_MOBILE_TRIAL_API_ORIGIN", "RORA_MOBILE_TRIAL_CALLBACK", "OAUTH_REDIRECT_COMPLETE_URL"]);
  const saved = Object.fromEntries([...keys].map((k) => [k, process.env[k]]));
  for (const k of keys) delete process.env[k];
  Object.assign(process.env, env);
  return Promise.resolve().then(fn).finally(() => { for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } });
}
function buildApp() {
  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));
  app.use(session({ secret: "fixture-secret", resave: false, saveUninitialized: false, cookie: { secure: false, sameSite: "lax", maxAge: 30 * 86400 * 1000 } }));
  app.post("/test/sign-in", (req, res) => { req.session.user = { id: Number(req.body.id) }; req.session.save(() => res.sendStatus(204)); });
  app.get("/test/who", (req, res) => res.json({ user: req.session.user || null, pendingTwoFactor: req.session.pendingTwoFactor?.userId ?? null, sid: req.sessionID }));
  // Test-only: the ordinary birthday screen's result for THIS session (signupEligibilityService keys it by session).
  app.post("/test/screen", (req, res) => {
    eligibility.decisions.set(crypto.createHash("sha256").update(`eligibility:${req.sessionID}`).digest("hex"), { state: "eligible", birth_hash: "fixture-birth-hash" });
    res.sendStatus(204);
  });
  app.use("/rora/main/mobile-trial", mobileTrialRouter);
  // 2.2.19z.10 (#2852): two providers, so a callback for another provider than the app attempt's can be shown.
  for (const provider of ["google", "discord"]) {
  // #2843: the start stashes the query intent and the callback records it in its marker, exactly as the real
  // stashOAuthIntent/handleOAuthCallback do (a hard-coded "login" marker hid that add_account never completed).
  app.get(`/rora/main/auth/${provider}/start`, prepareMobileTrialOAuth(provider), (req, res) => {
    req.session.oauthIntent = { intent: String(req.query.intent || "") };
    req.session.save(() => res.redirect(`https://provider.example.invalid/${provider}/authorize`));
  });
  app.get(`/rora/main/auth/${provider}/callback`, captureMobileTrialCallback, (req, res) => {
    const outcome = req.query.outcome;
    const at = Date.now();
    const intent = req.session.oauthIntent?.intent || "";
    delete req.session.oauthIntent;
    if (outcome === "login") {
      return req.session.regenerate(() => {
        req.session.user = { id: 42 };
        req.session.oauthLast = { bucket: "existing_identity_login", intent, matchedBy: "oauth_identity", userId: 42, provider, at };
        req.session.save(() => res.redirect("https://rorasocial.com/main/feed"));
      });
    }
    if (outcome === "two_factor") {
      req.session.pendingTwoFactor = { userId: 42, email: "person@example.test", expiresAt: new Date(Date.now() + 600_000).toISOString() };
      req.session.oauthLast = { bucket: "existing_identity_two_factor", intent, matchedBy: "oauth_identity", userId: 42, provider, at };
      return req.session.save(() => res.redirect("https://rorasocial.com/login?error=oauth_two_factor_required"));
    }
    if (outcome === "signup") {
      req.session.oauthLast = { bucket: "pending_signup_created", intent, provider, at };
      return req.session.save(() => res.redirect(`https://rorasocial.com/register/complete?token=${req.query.token}`));
    }
    return res.redirect("https://rorasocial.com/login?error=oauth_failed");
  });
  }
  return app;
}
const token = () => crypto.randomBytes(32).toString("base64url");
const challengeOf = (verifier) => crypto.createHash("sha256").update(verifier).digest("base64url");
async function browserLeg(app, appAgent, { intent, outcome, verifier = token(), state = token(), signupToken = crypto.randomUUID() }) {
  const created = await appAgent.post("/rora/main/mobile-trial/attempt").send({ challenge: challengeOf(verifier), state, provider: "google", intent });
  expect(created.status, JSON.stringify(created.body)).toBe(200);
  const browserUrl = new URL(created.body.browserUrl);
  const browser = request.agent(app);
  expect((await browser.get(`${browserUrl.pathname}${browserUrl.search}`)).status).toBe(302);
  const back = await browser.get("/rora/main/auth/google/callback").query({ outcome, token: signupToken });
  const ret = new URL(back.headers.location);
  // #2843: a completed browser leg hands the app a code, never the generic "step required" stop.
  if (outcome !== "failed") expect(ret.searchParams.get("error"), back.headers.location).toBeNull();
  return { attempt: created.body.attempt, state, verifier, code: ret.searchParams.get("code"), signupToken };
}

describe("Add account through the mobile handoff, signed in", () => {
  test("a signed-in app logs in to another account: the app session rotates to it and it is linked to the app's device ('handoff'), after the session exists", () => withEnv(PROD, async () => {
    const app = buildApp();
    const appAgent = request.agent(app);
    await appAgent.post("/test/sign-in").send({ id: 7 });
    const before = (await appAgent.get("/test/who")).body;
    hooks.linked.length = 0;
    const leg = await browserLeg(app, appAgent, { intent: "login", outcome: "login" });
    // The browser leg (the system browser) linked nothing.
    expect(hooks.linked).toEqual([]);
    const redeemed = await appAgent.post("/rora/main/mobile-trial/redeem").send({ attempt: leg.attempt, state: leg.state, code: leg.code, verifier: leg.verifier });
    expect(redeemed.status, JSON.stringify(redeemed.body)).toBe(200);
    expect(redeemed.body).toEqual({ userId: 42 });
    const after = (await appAgent.get("/test/who")).body;
    expect(after.user).toEqual({ id: 42 });
    expect(after.sid).not.toBe(before.sid); // rotated
    expect(hooks.linked).toEqual([{ sessionUserId: 42, userId: 42, via: "handoff" }]);
  }));

  test("a signed-in app starts a signup: the pending signup token comes back and the app stays signed in until profile setup creates the account", () => withEnv(PROD, async () => {
    const app = buildApp();
    const appAgent = request.agent(app);
    await appAgent.post("/test/sign-in").send({ id: 7 });
    await appAgent.post("/test/screen");
    hooks.linked.length = 0;
    const leg = await browserLeg(app, appAgent, { intent: "signup", outcome: "signup" });
    const redeemed = await appAgent.post("/rora/main/mobile-trial/redeem").send({ attempt: leg.attempt, state: leg.state, code: leg.code, verifier: leg.verifier });
    expect(redeemed.status, JSON.stringify(redeemed.body)).toBe(200);
    expect(redeemed.body).toMatchObject({ signupToken: leg.signupToken, provider: "google" });
    expect((await appAgent.get("/test/who")).body.user).toEqual({ id: 7 });
    expect(hooks.linked).toEqual([]);
  }));

  test("a second factor redeemed into a signed-in app keeps it signed in (as the password sign-in does) and carries the challenge; nothing is linked yet", () => withEnv(PROD, async () => {
    const app = buildApp();
    const appAgent = request.agent(app);
    await appAgent.post("/test/sign-in").send({ id: 7 });
    const before = (await appAgent.get("/test/who")).body;
    hooks.linked.length = 0;
    const leg = await browserLeg(app, appAgent, { intent: "login", outcome: "two_factor" });
    const redeemed = await appAgent.post("/rora/main/mobile-trial/redeem").send({ attempt: leg.attempt, state: leg.state, code: leg.code, verifier: leg.verifier });
    expect(redeemed.status, JSON.stringify(redeemed.body)).toBe(200);
    expect(redeemed.body).toMatchObject({ userId: 42 });
    const after = (await appAgent.get("/test/who")).body;
    expect(after).toMatchObject({ user: { id: 7 }, pendingTwoFactor: 42, sid: before.sid });
    expect(hooks.linked).toEqual([]);
  }));

  test("signed out, nothing changed: the login redemption regenerates the anonymous app session and links the account", () => withEnv(PROD, async () => {
    const app = buildApp();
    const appAgent = request.agent(app);
    hooks.linked.length = 0;
    const leg = await browserLeg(app, appAgent, { intent: "login", outcome: "login" });
    expect((await appAgent.post("/rora/main/mobile-trial/redeem").send({ attempt: leg.attempt, state: leg.state, code: leg.code, verifier: leg.verifier })).status).toBe(200);
    expect((await appAgent.get("/test/who")).body.user).toEqual({ id: 42 });
    expect(hooks.linked).toEqual([{ sessionUserId: 42, userId: 42, via: "handoff" }]);
  }));

  test("a link still needs a signed-in app session (unchanged)", () => withEnv(PROD, async () => {
    const app = buildApp();
    const appAgent = request.agent(app);
    expect((await appAgent.post("/rora/main/mobile-trial/attempt").send({ challenge: challengeOf(token()), state: token(), provider: "google", intent: "link" })).status).toBe(401);
  }));

  // 2.2.19n S3: "Create or log into existing account" sends intent=add_account (it used to answer 400
  // mobile_intent_unsupported). It finishes as a login does: an existing identity signs in (and is linked to this
  // app's device), a new one comes back as the pending signup for profile setup. The redemption says deviceLink.
  test("add_account: accepted, signs in an existing identity and links it; deviceLink in the redemption", () => withEnv(PROD, async () => {
    const app = buildApp();
    const appAgent = request.agent(app);
    await appAgent.post("/test/sign-in").send({ id: 7 });
    hooks.linked.length = 0;
    hooks.deviceLink = "linked";
    const leg = await browserLeg(app, appAgent, { intent: "add_account", outcome: "login" });
    const redeemed = await appAgent.post("/rora/main/mobile-trial/redeem").send({ attempt: leg.attempt, state: leg.state, code: leg.code, verifier: leg.verifier });
    expect(redeemed.status, JSON.stringify(redeemed.body)).toBe(200);
    expect(redeemed.body).toEqual({ userId: 42, deviceLink: "linked" });
    expect((await appAgent.get("/test/who")).body.user).toEqual({ id: 42 });
    expect(hooks.linked).toEqual([{ sessionUserId: 42, userId: 42, via: "handoff" }]);
    hooks.deviceLink = "full";
    const second = await browserLeg(app, appAgent, { intent: "add_account", outcome: "login" });
    const full = await appAgent.post("/rora/main/mobile-trial/redeem").send({ attempt: second.attempt, state: second.state, code: second.code, verifier: second.verifier });
    expect(full.body).toEqual({ userId: 42, deviceLink: "full" });
    hooks.deviceLink = null;
  }));

  test("add_account: a second factor is carried into the signed-in app, as for a login (#2843)", () => withEnv(PROD, async () => {
    const app = buildApp();
    const appAgent = request.agent(app);
    await appAgent.post("/test/sign-in").send({ id: 7 });
    const before = (await appAgent.get("/test/who")).body;
    const leg = await browserLeg(app, appAgent, { intent: "add_account", outcome: "two_factor" });
    const redeemed = await appAgent.post("/rora/main/mobile-trial/redeem").send({ attempt: leg.attempt, state: leg.state, code: leg.code, verifier: leg.verifier });
    expect(redeemed.status, JSON.stringify(redeemed.body)).toBe(200);
    expect((await appAgent.get("/test/who")).body).toMatchObject({ user: { id: 7 }, pendingTwoFactor: 42, sid: before.sid });
  }));

  test("add_account: a new identity comes back as the pending signup (profile setup creates and links the account)", () => withEnv(PROD, async () => {
    const app = buildApp();
    const appAgent = request.agent(app);
    await appAgent.post("/test/sign-in").send({ id: 7 });
    await appAgent.post("/test/screen"); // this fixture's pending signup has no owner: the screened (2.2.15) binding
    hooks.linked.length = 0;
    const leg = await browserLeg(app, appAgent, { intent: "add_account", outcome: "signup" });
    const redeemed = await appAgent.post("/rora/main/mobile-trial/redeem").send({ attempt: leg.attempt, state: leg.state, code: leg.code, verifier: leg.verifier });
    expect(redeemed.status, JSON.stringify(redeemed.body)).toBe(200);
    expect(redeemed.body).toMatchObject({ signupToken: leg.signupToken });
    expect((await appAgent.get("/test/who")).body.user).toEqual({ id: 7 });
    expect(hooks.linked).toEqual([]);
  }));
});

// 2.2.19z.10 (#2852, the A16 in #2850): an app attempt abandoned in the system browser (the person closed the tab
// before the provider answered) left its context in that browser's API session, and the next WEBSITE sign-in in the
// same browser was captured for the app (roratrial://...mobile_browser_step_required) instead of signing in.
describe("a stale app attempt in the browser does not capture a website sign-in", () => {
  async function abandonedAttempt(app, browser) {
    const appAgent = request.agent(app);
    const created = await appAgent.post("/rora/main/mobile-trial/attempt").send({ challenge: challengeOf(token()), state: token(), provider: "google", intent: "add_account" });
    expect(created.status).toBe(200);
    const browserUrl = new URL(created.body.browserUrl);
    expect((await browser.get(`${browserUrl.pathname}${browserUrl.search}`)).status).toBe(302); // never comes back
  }

  test("a web start clears it: the website callback in the same browser is an ordinary web sign-in", () => withEnv(PROD, async () => {
    const app = buildApp();
    const browser = request.agent(app);
    await abandonedAttempt(app, browser);
    expect((await browser.get("/rora/main/auth/google/start").query({ intent: "login" })).status).toBe(302);
    const back = await browser.get("/rora/main/auth/google/callback").query({ outcome: "login" });
    expect(back.headers.location).toBe("https://rorasocial.com/main/feed");
    expect((await browser.get("/test/who")).body.user).toEqual({ id: 42 });
  }));

  test("a callback for another provider than the attempt's is not captured (no web start in between)", () => withEnv(PROD, async () => {
    const app = buildApp();
    const browser = request.agent(app);
    await abandonedAttempt(app, browser);
    const back = await browser.get("/rora/main/auth/discord/callback").query({ outcome: "login" });
    expect(back.headers.location).toBe("https://rorasocial.com/main/feed");
  }));

  test("a context older than the attempt's lifetime is not captured; a live one still is (the app path is unchanged)", () => withEnv(PROD, async () => {
    const app = buildApp();
    const browser = request.agent(app);
    await abandonedAttempt(app, browser);
    const realNow = Date.now;
    const spy = vi.spyOn(Date, "now").mockImplementation(() => realNow() + 301_000);
    try {
      const back = await browser.get("/rora/main/auth/google/callback").query({ outcome: "login" });
      expect(back.headers.location).toBe("https://rorasocial.com/main/feed");
    } finally { spy.mockRestore(); }
    const appAgent = request.agent(app);
    await appAgent.post("/test/sign-in").send({ id: 7 });
    const leg = await browserLeg(app, appAgent, { intent: "add_account", outcome: "login" });
    expect(leg.code).toBeTruthy();
  }));
});
