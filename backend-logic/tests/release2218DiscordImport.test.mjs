// Release 2.2.18 (owner item 7): the app's Discord "Import profile", and a plain linked Discord on the owner's card.
//
// The REAL /mobile-trial router and handoff store, the real start and callback wrappers, the REAL ordinary callback
// (handleOAuthCallback) and its link decision (linkProviderIdentity), and the REAL connector writers
// (connectorContract: linkDiscordConnector, ensureDiscordLinkConnector, withPlainDiscordLink) on in-memory tables.
// The provider leg applies the real scope rule (mainController beginOAuth: discordScopes(...)) and the real snapshot
// rule (passportSetup's Discord verify: discordImportRequested || discordLinkRequested, mayReadDiscordConnections).
// Harness from release2215SignIn.test.mjs. No network, no database, no real account.
//   1. A mobile Discord link with profileImport:true asks Discord for `connections` and writes the user_connectors
//      row with them (the web's profile_import=1 outcome); importAudience "self".
//   2. Without the flag the link is made as before, plus a minimal owner-only row (no connections).
//   3. Any other provider and every non-link intent: nothing new (no flag recorded, no snapshot, no row).
//   4. The owner's read shows a Discord linked before 2.2.18 (no row); nobody else's does; a removed card stays removed.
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
const mem = vi.hoisted(() => ({ store: null }));
vi.mock("../shared/db.js", () => ({ supabase: { from(table) {
  if (table === "moderation_subject_state") {
    const query = { select: () => query, eq: () => query, maybeSingle: f.moderation };
    return query;
  }
  if (table === "user_connectors" || table === "oauth_identities") return mem.store.client.from(table);
  throw new Error(`Unexpected DB access: ${table}`);
} } }));
vi.mock("bcrypt", () => ({ default: { compare: f.compare } }));
vi.mock("../middlewares/requireAuth.js", () => ({ default: (req, res, next) => (req.session?.user ? next() : res.sendStatus(401)) }));
vi.mock("../mobileArch/pushProof.js", () => ({ registerPushProof: async () => ({ ok: true }), removePushProof: async () => {} }));
vi.mock("../roraArch/contracts/sessionGuard.js", () => ({ validateSessionUser: async (req) => ({ ok: true, user: { ...req.session.user } }) }));

const { mobileTrialRouter, prepareMobileTrialOAuth, captureMobileTrialCallback } = await import("../mobileArch/mobileTrial.js");
const { handleOAuthCallback } = await import("../roraArch/services/authOnboardingService.js");
const { discordScopes, discordImportRequested, discordLinkRequested, mayReadDiscordConnections, mobileDiscordImportRequested } = await import("../roraArch/contracts/discordImport.js");
const { buildDiscordConnectorSnapshot } = await import("../roraArch/contracts/oauthContracts.js");
const connectors = await import("../roraArch/contracts/connectorContract.js");
const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
const scopesAsked = [];
// A verified Steam connection (public) and a hidden one: only public verified connections are kept.
const DISCORD_CONNECTIONS = [{ type: "steam", name: "persona_steam", verified: true, visibility: 1 }, { type: "twitch", name: "x", verified: true, visibility: 0 }];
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
  mem.store = createMemoryTables({ user_connectors: [], oauth_identities: [] });
  scopesAsked.length = 0;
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
  // `staleActivity`: the last recorded activity is over a minute old, so the next request DOES rewrite the session
  // (in production that happens once a minute per signed-in session even with the 2.2.15 throttle).
  app.post("/test/sign-in", (req, res) => { req.session.user = { id: Number(req.body.id) }; req.session.lastActivity = Date.now() - (req.body.staleActivity ? 120_000 : 0); req.session.save(() => res.sendStatus(204)); });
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
      // The scope beginOAuth asks Discord for (mainController.js), recorded for the test.
      if (p === "discord") scopesAsked.push(discordScopes(req.session?.oauthIntent?.profileImport === true || mobileDiscordImportRequested(req)));
      req.session.save(() => res.redirect(`https://provider.example.invalid/${p}/authorize`));
    });
    // The real callback wrapper, then the REAL ordinary callback with the provider's profile.
    // passportSetup's Discord verify, with the token response's granted scopes and the connections endpoint.
    const callback = [captureMobileTrialCallback, (req, res) => {
      const profile = { ...provider.profile };
      if (p === "discord") {
        const granted = (scopesAsked.at(-1) || []).join(" ");
        const mayRead = mayReadDiscordConnections(req, granted);
        const snapshot = discordImportRequested(req) || discordLinkRequested(req)
          ? buildDiscordConnectorSnapshot({ id: profile.providerUserId, username: "persona_d", global_name: "Persona D", avatar: "a".repeat(32), connections: mayRead ? DISCORD_CONNECTIONS : [] })
          : null;
        if (snapshot) profile.connectorSnapshot = { ...snapshot, connectionsFetched: mayRead };
      }
      return handleOAuthCallback(req, res, profile);
    }];
    app.get(`/rora/main/auth/${p}/callback`, ...callback);
    app.post(`/rora/main/auth/${p}/callback`, ...callback);
  }
  return app;
}
const token = () => crypto.randomBytes(32).toString("base64url");
const challengeOf = (verifier) => crypto.createHash("sha256").update(verifier).digest("base64url");
// The 2.2.15 app declares handoff version 2; `version: 0` (nothing sent) is the 2.2.14 app (the phones' current builds).
async function createAttempt(appAgent, { provider: p, intent, version = 2, extra = {} }) {
  const verifier = token(); const state = token();
  const created = await appAgent.post("/rora/main/mobile-trial/attempt").send({ challenge: challengeOf(verifier), state, provider: p, intent, ...(version ? { version } : {}), ...extra });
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

const NEW_DISCORD = { provider: "discord", providerUserId: "discord-new", email: USER.email, emailVerified: true };
const NEW_GOOGLE_LINK = { provider: "google", providerUserId: "google-new-link", email: USER.email, emailVerified: true };
async function linkFromApp(extra, profile = NEW_DISCORD) {
  const app = buildApp();
  const appAgent = request.agent(app);
  await appAgent.post("/test/sign-in").send({ id: USER.id });
  f.auth.findOAuthIdentity.mockResolvedValue(null);
  const attempt = await createAttempt(appAgent, { provider: profile.provider, intent: "link", extra });
  const leg = await browserLeg(app, attempt, profile);
  expect(leg.code, JSON.stringify(leg)).toMatch(/^[A-Za-z0-9_-]{43}$/);
  const redeemed = await redeem(appAgent, attempt, leg.code);
  expect(redeemed.status, JSON.stringify(redeemed.body)).toBe(200);
  expect(redeemed.body).toMatchObject({ outcome: "link_proof", result: "connect_success", provider: profile.provider });
  return redeemed;
}
const discordRows = () => (mem.store.tables.user_connectors || []).filter((r) => r.connector_key === "discord");

describe("the app's Discord Import profile", () => {
  test("profileImport:true asks for connections and writes the connector row with them, audience self", async () => {
    await linkFromApp({ profileImport: true });
    expect(scopesAsked).toEqual([["identify", "email", "connections"]]);
    expect(f.auth.createOAuthIdentity).toHaveBeenCalledWith({ userId: USER.id, provider: "discord", providerUserId: "discord-new", email: USER.email });
    const rows = discordRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ user_id: USER.id, connector_type: "social", status: "linked", external_username: "persona_d" });
    expect(rows[0].metadata).toMatchObject({ importAudience: "self", identity: { externalId: "discord-new", username: "persona_d", displayName: "Persona D" } });
    expect(rows[0].metadata.connections.map((c) => c.type)).toEqual(["steam"]);
    expect(rows[0].metadata.linkedOnly).toBeUndefined();
  });

  test("without the flag: the link exactly as before (basic scopes), plus a minimal owner-only row", async () => {
    await linkFromApp({});
    expect(scopesAsked).toEqual([["identify", "email"]]);
    const rows = discordRows();
    expect(rows).toHaveLength(1);
    expect(rows[0].metadata).toMatchObject({ importAudience: "self", linkedOnly: true, connections: [], identity: { externalId: "discord-new", username: "persona_d" } });
  });

  test("the flag is recorded only as the literal true, and only for a Discord link", async () => {
    for (const value of ["true", 1, "1", {}]) {
      scopesAsked.length = 0; mem.store = createMemoryTables({ user_connectors: [], oauth_identities: [] });
      await linkFromApp({ profileImport: value });
      expect(scopesAsked).toEqual([["identify", "email"]]);
      expect(discordRows()[0].metadata.linkedOnly).toBe(true);
    }
  });

  test("another provider's link is exactly as before: no snapshot, no connector row", async () => {
    await linkFromApp({ profileImport: true }, NEW_GOOGLE_LINK);
    expect(scopesAsked).toEqual([]);
    expect(mem.store.tables.user_connectors || []).toEqual([]);
  });

  test("an existing connector row is never replaced by a plain link (create-only)", async () => {
    mem.store = createMemoryTables({ user_connectors: [{ id: 1, user_id: USER.id, connector_type: "social", connector_key: "discord", status: "unlinked", metadata: { importAudience: "friends" } }], oauth_identities: [] });
    await linkFromApp({});
    expect(discordRows()).toEqual([{ id: 1, user_id: USER.id, connector_type: "social", connector_key: "discord", status: "unlinked", metadata: { importAudience: "friends" } }]);
  });
});

describe("a Discord linked before 2.2.18 (no connector row)", () => {
  test("the owner's read shows it, from the sign-in identity; others see it only as the Linked accounts setting allows", async () => {
    mem.store = createMemoryTables({ user_connectors: [], oauth_identities: [{ id: 9, user_id: USER.id, provider: "discord", provider_user_id: "175928847299117063", created_at: "2026-09-01T00:00:00Z" }] });
    const rows = await connectors.withPlainDiscordLink(USER.id, []);
    expect(rows).toHaveLength(1);
    const card = connectors.buildConnectorCardView(rows[0]);
    expect(card).toMatchObject({ connectorKey: "discord", identity: { avatar: null, accountCreatedAt: "2016-04-30T11:18:25.796Z" }, connections: [] });
    const { mayShowDiscordImport } = await import("../roraArch/contracts/discordImport.js");
    // 2.2.18a: no Discord-only gate; the caller's linked_accounts_visibility check decides for everyone else.
    expect(mayShowDiscordImport(rows[0], "self")).toBe(true);
    expect(mayShowDiscordImport(rows[0], "friend")).toBe(true);
  });
  test("nothing is added when any Discord connector row exists (a removed card stays removed) or there is no identity", async () => {
    mem.store = createMemoryTables({ user_connectors: [{ id: 1, user_id: USER.id, connector_type: "social", connector_key: "discord", status: "unlinked", metadata: {} }],
      oauth_identities: [{ id: 9, user_id: USER.id, provider: "discord", provider_user_id: "1", created_at: "2026-09-01T00:00:00Z" }] });
    expect(await connectors.withPlainDiscordLink(USER.id, [])).toEqual([]);
    mem.store = createMemoryTables({ user_connectors: [], oauth_identities: [] });
    expect(await connectors.withPlainDiscordLink(USER.id, [])).toEqual([]);
  });
  test("wiring (source): the owner's reads, and others' reads behind the Linked accounts setting, add it", () => {
    const ctl = fs.readFileSync(new URL("../roraArch/mainController.js", import.meta.url), "utf8");
    expect(ctl).toMatch(/connectors\.withPlainDiscordLink\(req\.session\.user\.id, await connectors\.getUserConnectors\(req\.session\.user\.id\)\)/);
    expect(ctl).toMatch(/visible\("linked_accounts_visibility"\)\s*\? connectors\.getUserConnectors\(profileUserId\)\s*[\s\S]{0,300}\.then\(\(rows\) => connectors\.withPlainDiscordLink\(profileUserId, rows\)\)/);
    const passport = fs.readFileSync(new URL("../roraArch/services/passportSetup.js", import.meta.url), "utf8");
    expect(passport).toMatch(/const snapshot = discordImportRequested\(req\) \|\| discordLinkRequested\(req\) \? buildDiscordConnectorSnapshot\(\{/);
  });
});
