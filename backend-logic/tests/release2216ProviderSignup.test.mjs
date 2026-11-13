// Release 2.2.16 (owner brief, 12 Nov 2026), item 2: provider sign-up goes straight to profile setup.
//
// The owner's rule: "Continue with Google/Apple/Discord" for someone with no account means signing up with it. The
// provider comes first; the birthday is taken from the provider when it gave a complete one (Google, behind
// RORA_GOOGLE_BIRTHDAY_ENABLED), otherwise the person enters it at profile setup. Under the minimum age the pending
// signup and every provider field are deleted at once, and the rejection sticks to the session AND to the provider
// account. An already-linked account still signs in; an email match still confirms with the password; email sign-up
// is unchanged.
//
// REAL here: the ordinary provider callback (handleOAuthCallback), profile setup (oauthPendingSignupStatus,
// oauthCompleteProfile), the eligibility service (assertSignupEligibility, decideProviderBirthday, screenSignupBirthday,
// the purge), the provider sign-up contract (owner key, provider identity key, sealed birthday, Google scopes) and the
// Google strategy's verify step (passportSetup.js). EMULATED: the database rows, with the semantics of the live SQL
// functions (record_signup_eligibility_v1 keeps a live rejection sticky and deletes a bound pending signup;
// bind_signup_eligibility_v1 needs an eligible decision) and migration 52's owner column.
//
// RED on 2.2.15 (f4837f36): the login callback lands on /register?reason=oauth_not_linked, profile setup has no
// status route, and complete-profile demands a birthday and a screened decision.
import crypto from "node:crypto";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { generateKeyMaterial } from "../shared/protectedData.js";
import { legalCatalog } from "../roraArch/contracts/legalCatalog.js";

process.env.RORA_DATA_KEY_ACTIVE ||= "k1";
process.env.RORA_DATA_KEY_K1 ||= generateKeyMaterial();
process.env.RORA_INDEX_KEY_ACTIVE ||= "k1";
process.env.RORA_INDEX_KEY_K1 ||= generateKeyMaterial();
process.env.GOOGLE_CLIENT_ID ||= "fixture-google-client";
process.env.GOOGLE_CLIENT_SECRET ||= "fixture-google-secret";

const db = vi.hoisted(() => ({ decisions: new Map(), pending: new Map(), users: [], identities: [] }));
vi.mock("../roraArch/models/signupEligibilityModel.js", () => {
  const live = (row) => row && row.expires > Date.now() ? row : null;
  return {
    readDecision: async (key) => { const row = live(db.decisions.get(key)); return row ? { ...row } : null; },
    // record_signup_eligibility_v1: a live rejection stays; a rejection deletes the bound pending signup; a live
    // eligible decision keeps its first birthday hash.
    recordDecision: async (key, birthHash, rejected) => {
      if (!rejected && !birthHash) throw new Error("invalid_eligibility_decision");
      const old = live(db.decisions.get(key));
      let row;
      if (rejected || old?.state === "rejected") row = { state: "rejected", birth_hash: null, pending_token: old?.pending_token ?? null, expires: old?.state === "rejected" ? old.expires : Date.now() + 86_400_000 };
      else row = { state: "eligible", birth_hash: old ? old.birth_hash : birthHash, pending_token: old?.pending_token ?? null, expires: old ? old.expires : Date.now() + 1_800_000 };
      if (row.state === "rejected" && row.pending_token) { db.pending.delete(row.pending_token); row.pending_token = null; }
      db.decisions.set(key, row);
      return { ...row };
    },
    bindPending: async (key, token) => {
      const row = live(db.decisions.get(key));
      if (!row || row.state !== "eligible") return false;
      if (row.pending_token && row.pending_token !== token) db.pending.delete(row.pending_token);
      row.pending_token = token;
      return true;
    },
    deleteOwnedProviderSignups: async (owner) => {
      const out = [];
      for (const [token, row] of db.pending) if (row.owner_key === owner && row.flow === "oauth") { out.push({ provider: row.provider, provider_user_id: row.provider_user_id }); db.pending.delete(token); }
      return out;
    },
    readPendingSignupOwner: async (token) => { const row = db.pending.get(token); return row ? { flow: row.flow, owner_key: row.owner_key, expires_at: row.expires_at } : null; },
    movePendingSignupOwner: async (token, owner) => { const row = db.pending.get(token); if (!row?.owner_key || row.flow !== "oauth") return false; row.owner_key = owner; return true; },
    holdAccount: vi.fn(), accountNeedsReview: vi.fn(async () => false),
  };
});
vi.mock("../roraArch/models/authOnboardingModel.js", () => ({
  createPendingSignup: async (row) => {
    // Migration 52's CHECKs, as the database enforces them.
    if (row.ownerKey && !/^[a-f0-9]{64}$/.test(row.ownerKey)) throw Object.assign(new Error("check"), { code: "23514" });
    if (row.providerBirthDateEnc && !(row.flow === "oauth" && row.ownerKey)) throw Object.assign(new Error("check"), { code: "23514" });
    const token = row.token || crypto.randomUUID();
    db.pending.set(token, { token, flow: row.flow, email: row.email, provider: row.provider, provider_user_id: row.providerUserId,
      provider_email_verified: row.providerEmailVerified, email_verified: row.emailVerified, name: row.name,
      owner_key: row.ownerKey || null, provider_birth_date_enc: row.providerBirthDateEnc || null,
      expires_at: new Date(Date.now() + 1_800_000).toISOString() });
    return { ...db.pending.get(token) };
  },
  getPendingSignup: async (token) => (db.pending.has(token) ? { ...db.pending.get(token) } : null),
  deletePendingSignup: async (token) => { db.pending.delete(token); },
  insertUser: async ({ username, name, email, birthDate }) => { const user = { id: 500 + db.users.length, username, name, email, birth_date: birthDate }; db.users.push(user); return user; },
  setEmailVerified: vi.fn(), setCreatedVia: vi.fn(), updateLastLogin: vi.fn(),
  createOAuthIdentity: async (row) => { db.identities.push(row); return row; },
  findOAuthIdentity: async (provider, providerUserId) => db.identities.find((i) => i.provider === provider && i.providerUserId === providerUserId) ? { user_id: 7 } : null,
  findOAuthIdentityByUserId: vi.fn(async () => null), listOAuthProviders: vi.fn(async () => []),
}));
vi.mock("../roraArch/models/identityModel.js", () => ({
  saveUser: async (username, _hash, name, email, birthDate) => { const user = { id: 500 + db.users.length, username, name, email, birth_date: birthDate }; db.users.push(user); return user; },
  findUserByUsername: vi.fn(async () => null), ensureProfileDefaults: vi.fn(), findUserProfile: vi.fn(async () => ({})),
  findUserByEmail: vi.fn(async () => null),
  findUserByIdentifier: vi.fn(async (id) => (Number(id) === 7 ? { id: 7, username: "linked", email: "linked@example.test", birth_date: "1990-01-01" } : null)),
}));
vi.mock("../roraArch/models/settingsModel.js", () => ({ upsertSettingsRow: vi.fn(), getSettingsRow: vi.fn(async () => ({ settings: {} })) }));
vi.mock("../roraArch/services/accountLifecycleService.js", () => ({ resolveDeactivationForLogin: vi.fn(async () => null) }));
vi.mock("../roraArch/contracts/backerClaimCode.js", () => ({ reserveBackerClaim: vi.fn(async () => ({ ok: true })), finalizeReservation: vi.fn(), releaseReservation: vi.fn() }));
vi.mock("../roraArch/contracts/usernameReservation.js", () => ({
  isWaitlistOnly: vi.fn(async () => false), parseSignupUsernameInput: (value) => ({ username: value, hasClaim: false }),
  validateReservationClaim: vi.fn(), markReservationClaimed: vi.fn(), isUsernameActivelyReserved: vi.fn(async () => ({ ok: true, reserved: false })), RESERVATION_ERROR: {},
}));
vi.mock("../roraArch/contracts/connectorContract.js", () => ({ linkDiscordConnector: vi.fn(), refreshDiscordConnectorOnSignIn: vi.fn(), unlinkConnector: vi.fn() }));
vi.mock("../roraArch/services/starterVerseService.js", () => ({ ensureStarterVerseMemberships: vi.fn() }));
vi.mock("../roraArch/services/legalConsentService.js", () => ({ persistLegalAcceptanceForUser: vi.fn() }));
vi.mock("../roraArch/services/accountAgeSignalService.js", () => ({ recordAgeSignal: vi.fn(), UNRECORDED_SIGNAL_REASON: "store_signal_unrecorded" }));
vi.mock("../roraArch/services/emailSender.js", () => ({ sendVerificationEmail: vi.fn() }));
vi.mock("../roraArch/services/friendActivityService.js", () => ({ emitUpdatedProfile: vi.fn() }));
vi.mock("../shared/db.js", () => ({ supabase: { from() { throw new Error("no database in this test"); }, rpc() { throw new Error("no database in this test"); } } }));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("../shared/rateLimit.js", () => ({ rateLimitKeyed: vi.fn(async () => ({ allowed: true })) }));
vi.mock("bcrypt", () => ({ default: { hash: vi.fn(async () => "test-hash"), compare: vi.fn(async () => false) } }));

const { handleOAuthCallback, oauthPendingSignupStatus, oauthCompleteProfile } = await import("../roraArch/services/authOnboardingService.js");
const { screenSignupBirthday, eligibilityKey } = await import("../roraArch/services/signupEligibilityService.js");
const { providerIdentityKey, googleSignInScopes, GOOGLE_BIRTHDAY_SCOPE, completeProviderBirthday, sealProviderBirthday, openProviderBirthday } = await import("../roraArch/contracts/providerSignup.js");
const { oauthCompleteProfileSchema, oauthPendingSignupSchema } = await import("../roraArch/schemas/oauthCompleteProfileSchema.js");
const { logger } = await import("../shared/logger.js");

const ADULT = "1990-05-17";
const UNDER = (() => { const d = new Date(); return `${d.getUTCFullYear() - 12}-01-15`; })();
const NEW_GOOGLE = { provider: "google", providerUserId: "google-new-1", email: "nobody@example.test", emailVerified: true, name: "New Person" };
const NEW_APPLE = { provider: "apple", providerUserId: "apple-new-1", email: "relay@example.test", emailVerified: true, name: null };
const NEW_DISCORD = { provider: "discord", providerUserId: "discord-new-1", email: "d@example.test", emailVerified: true, name: "D" };
const shownLegal = { idempotencyKey: "11111111-1111-4111-8111-111111111111", ...Object.fromEntries(Object.entries(legalCatalog.current).map(([key, id]) => [key, { id, sha256: legalCatalog.documents[id].sha256 }])) };

let sessionCounter = 0;
const newSession = () => { sessionCounter += 1; return { id: `session-${sessionCounter}-${crypto.randomUUID()}`, data: { save: (cb) => cb(), regenerate: (cb) => cb() } }; };
function response() {
  return { statusCode: 200, headers: {}, body: undefined, url: undefined,
    status(n) { this.statusCode = n; return this; }, set(k, v) { this.headers[k] = v; return this; },
    json(body) { this.body = body; return this; }, redirect(url) { this.url = url; return this; } };
}
async function callback(session, profile, intent = "login") {
  const req = { query: { intent }, headers: {}, ip: "127.0.0.1", sessionID: session.id, session: session.data };
  const res = response();
  await handleOAuthCallback(req, res, { ...profile });
  return { req, res, target: res.url ? new URL(res.url, "https://rorasocial.com") : null };
}
async function status(session, signupToken) {
  const res = response();
  await oauthPendingSignupStatus({ body: { signupToken }, headers: {}, sessionID: session.id, session: session.data }, res);
  return res;
}
async function complete(session, signupToken, extra = {}) {
  const res = response();
  const req = { body: { signupToken, username: `new_roran_${sessionCounter}`, name: "Demo", acceptedTerms: true, acceptedPrivacy: true, shownLegal, ...extra },
    headers: {}, sessionID: session.id, session: session.data };
  await oauthCompleteProfile(req, res);
  return res;
}
async function screen(session, birthDate) {
  const res = response();
  await screenSignupBirthday({ body: { birthDate }, headers: {}, sessionID: session.id, session: session.data }, res);
  return res;
}
const everything = (...responses) => JSON.stringify(responses.map((r) => [r.url, r.body, r.headers]));

beforeEach(() => {
  db.decisions.clear(); db.pending.clear(); db.users.length = 0; db.identities.length = 0;
  delete process.env.RORA_GOOGLE_BIRTHDAY_ENABLED;
});

describe("a login (or signup) with a new provider account ends at profile setup", () => {
  test.each([["Google", NEW_GOOGLE], ["Apple", NEW_APPLE], ["Discord", NEW_DISCORD]])("%s: one round trip, a pending signup owned by this session, no account, no session", async (_label, profile) => {
    const s = newSession();
    const { req, target } = await callback(s, profile, "login");
    expect(target.pathname).toBe("/register/complete");
    expect(target.searchParams.get("via")).toBe(profile.provider);
    const token = target.searchParams.get("token");
    const row = db.pending.get(token);
    expect(row).toMatchObject({ flow: "oauth", provider: profile.provider, owner_key: eligibilityKey(req) });
    expect(row.provider_birth_date_enc).toBeNull();
    expect(req.session.user).toBeUndefined();
    expect(db.users).toHaveLength(0);
    expect(db.decisions.size).toBe(0);
  });

  test("without a provider birthday: profile setup shows the selector; the birthday is required; an adult finishes", async () => {
    const s = newSession();
    const token = (await callback(s, NEW_DISCORD)).target.searchParams.get("token");
    const st = await status(s, token);
    expect(st.body).toEqual({ birthdayNeeded: true });
    expect(st.headers["Cache-Control"]).toBe("no-store");
    const missing = await complete(s, token);
    expect(missing.statusCode).toBe(400);
    expect(missing.body.code).toBe("invalid_birth_date");
    const done = await complete(s, token, { birthDate: ADULT });
    expect(done.statusCode, JSON.stringify(done.body)).toBe(201);
    expect(db.users.at(-1).birth_date).toBe(ADULT);
    expect(db.identities.at(-1)).toMatchObject({ provider: "discord", providerUserId: "discord-new-1" });
    expect(db.pending.has(token)).toBe(false);
  });

  test("the 2.2.15 app's profile setup (birthday screened on the page first, then sent again) still finishes", async () => {
    const s = newSession();
    const token = (await callback(s, NEW_GOOGLE)).target.searchParams.get("token");
    expect((await screen(s, ADULT)).body).toEqual({ eligible: true });
    const done = await complete(s, token, { birthDate: ADULT });
    expect(done.statusCode, JSON.stringify(done.body)).toBe(201);
    // A different birthday than the one screened in this session is refused, as before.
    const s2 = newSession();
    const t2 = (await callback(s2, { ...NEW_GOOGLE, providerUserId: "google-new-2" })).target.searchParams.get("token");
    await screen(s2, ADULT);
    expect((await complete(s2, t2, { birthDate: "1991-05-17" })).body.code).toBe("eligibility_changed");
  });

  test("with the provider's complete birthday (switch on): no selector, and the account is created with it; it never reaches a client", async () => {
    process.env.RORA_GOOGLE_BIRTHDAY_ENABLED = "true";
    const s = newSession();
    const { res: cb, target } = await callback(s, { ...NEW_GOOGLE, birthday: { year: 1990, month: 5, day: 17 } });
    const token = target.searchParams.get("token");
    const sealed = db.pending.get(token).provider_birth_date_enc;
    expect(sealed).toMatch(/^v1\.birthday\./);
    expect(sealed).not.toContain(ADULT);
    const st = await status(s, token);
    expect(st.body).toEqual({ birthdayNeeded: false });
    const done = await complete(s, token);
    expect(done.statusCode, JSON.stringify(done.body)).toBe(201);
    expect(db.users.at(-1).birth_date).toBe(ADULT);
    expect(everything(cb, st, done)).not.toContain(ADULT);
    expect(JSON.stringify(logger.info.mock.calls.concat(logger.warn.mock.calls, logger.error.mock.calls))).not.toContain(ADULT);
  });

  test("a birthday without a year (or partial) is no birthday: the selector is shown", async () => {
    process.env.RORA_GOOGLE_BIRTHDAY_ENABLED = "true";
    const s = newSession();
    const token = (await callback(s, { ...NEW_GOOGLE, birthday: { month: 5, day: 17 } })).target.searchParams.get("token");
    expect(db.pending.get(token).provider_birth_date_enc).toBeNull();
    expect((await status(s, token)).body).toEqual({ birthdayNeeded: true });
    expect(completeProviderBirthday({ year: 1990, month: 2, day: 30 })).toBeNull();
    expect(completeProviderBirthday({ year: 1990, month: 2 })).toBeNull();
    expect(completeProviderBirthday({ year: 1990, month: 2, day: 3 })).toBe("1990-02-03");
  });

  test("with the switch off (or from Apple or Discord), a birthday on the profile is not kept: the selector is shown", async () => {
    // The strategy never asks for it while the switch is off (below); the callback refuses to keep one anyway.
    for (const profile of [{ ...NEW_GOOGLE, birthday: { year: 1990, month: 5, day: 17 } }]) {
      const s = newSession();
      const token = (await callback(s, profile)).target.searchParams.get("token");
      expect(db.pending.get(token).provider_birth_date_enc).toBeNull();
      expect((await status(s, token)).body).toEqual({ birthdayNeeded: true });
    }
    process.env.RORA_GOOGLE_BIRTHDAY_ENABLED = "true";
    for (const profile of [{ ...NEW_APPLE, birthday: { year: 1990, month: 5, day: 17 } }, { ...NEW_DISCORD, birthday: { year: 1990, month: 5, day: 17 } }]) {
      const s = newSession();
      const token = (await callback(s, profile)).target.searchParams.get("token");
      expect(db.pending.get(token).provider_birth_date_enc).toBeNull();
      expect((await status(s, token)).body).toEqual({ birthdayNeeded: true });
    }
  });

  test("only the session that started it may finish it (another session is told to return to its own)", async () => {
    const s = newSession();
    const token = (await callback(s, NEW_DISCORD)).target.searchParams.get("token");
    const other = newSession();
    expect((await status(other, token)).body.code).toBe("eligibility_session_required");
    expect((await complete(other, token, { birthDate: ADULT })).body.code).toBe("eligibility_session_required");
    expect(db.users).toHaveLength(0);
  });
});

describe("under the minimum age: everything is deleted and the rejection sticks to the provider account", () => {
  test("a birthday entered at profile setup: the signup and every provider field go at once; session and provider rejected", async () => {
    const s = newSession();
    const token = (await callback(s, NEW_GOOGLE)).target.searchParams.get("token");
    const refused = await complete(s, token, { birthDate: UNDER });
    expect(refused.statusCode).toBe(403);
    expect(refused.body.code).toBe("eligibility_review_required");
    expect(db.pending.size).toBe(0);
    expect(db.users).toHaveLength(0);
    const providerDecision = db.decisions.get(providerIdentityKey("google", NEW_GOOGLE.providerUserId));
    expect(providerDecision).toMatchObject({ state: "rejected", birth_hash: null });
    // No birthday is stored in either rejection.
    expect(JSON.stringify([...db.decisions.values()])).not.toContain(UNDER);
    // The same Google account, a new session, another birthday: refused before anything is kept.
    const fresh = newSession();
    const again = await callback(fresh, NEW_GOOGLE);
    expect(again.target.pathname).toBe("/login");
    expect(again.target.searchParams.get("error")).toBe("eligibility_review_required");
    expect(db.pending.size).toBe(0);
    // The same session with another provider account is refused too (the session's own rejection, as today).
    expect((await callback(s, NEW_DISCORD)).target.searchParams.get("error")).toBe("eligibility_review_required");
  });

  test("the ordinary birthday screen (the 2.2.15 app's profile setup) reaches the provider signup too", async () => {
    const s = newSession();
    const token = (await callback(s, NEW_APPLE)).target.searchParams.get("token");
    const res = await screen(s, UNDER);
    expect(res.statusCode).toBe(403);
    expect(db.pending.has(token)).toBe(false);
    expect(db.decisions.get(providerIdentityKey("apple", NEW_APPLE.providerUserId))?.state).toBe("rejected");
  });

  test("the provider's own birthday under the minimum: refused when profile setup opens, before anything is typed", async () => {
    process.env.RORA_GOOGLE_BIRTHDAY_ENABLED = "true";
    const s = newSession();
    const [y] = UNDER.split("-").map(Number);
    const token = (await callback(s, { ...NEW_GOOGLE, birthday: { year: y, month: 1, day: 15 } })).target.searchParams.get("token");
    const st = await status(s, token);
    expect(st.statusCode).toBe(403);
    expect(st.body.code).toBe("eligibility_review_required");
    expect(db.pending.size).toBe(0);
    expect(db.decisions.get(providerIdentityKey("google", NEW_GOOGLE.providerUserId))?.state).toBe("rejected");
    expect(db.decisions.get(eligibilityKey({ sessionID: s.id, session: s.data }))?.state).toBe("rejected");
  });

  test("an abandoned signup simply expires (30 minutes); an expired one cannot be finished", async () => {
    const s = newSession();
    const token = (await callback(s, NEW_DISCORD)).target.searchParams.get("token");
    db.pending.get(token).expires_at = new Date(Date.now() - 1000).toISOString();
    expect((await status(s, token)).statusCode).toBe(410);
    expect((await complete(s, token, { birthDate: ADULT })).body.code).toBe("token_expired");
  });
});

describe("unchanged paths", () => {
  test("an already-linked provider account still signs straight in on the web", async () => {
    db.identities.push({ provider: "discord", providerUserId: "discord-linked", userId: 7 });
    const s = newSession();
    const { req, target } = await callback(s, { provider: "discord", providerUserId: "discord-linked", email: "linked@example.test", emailVerified: true });
    expect(target.pathname).not.toBe("/register/complete");
    expect(req.session.user?.id).toBe(7);
    expect(db.pending.size).toBe(0);
  });

  test("a session that already passed the birthday screen keeps the screened binding (no owner, no provider birthday)", async () => {
    process.env.RORA_GOOGLE_BIRTHDAY_ENABLED = "true";
    const s = newSession();
    await screen(s, ADULT);
    const token = (await callback(s, { ...NEW_GOOGLE, birthday: { year: 1990, month: 5, day: 17 } }, "signup")).target.searchParams.get("token");
    expect(db.pending.get(token)).toMatchObject({ owner_key: null, provider_birth_date_enc: null });
    expect(db.decisions.get(eligibilityKey({ sessionID: s.id, session: s.data })).pending_token).toBe(token);
    expect((await status(s, token)).body).toEqual({ birthdayNeeded: true });
    expect((await complete(s, token, { birthDate: ADULT })).statusCode).toBe(201);
  });

  test("the profile setup schemas: the birthday may be omitted (the handler decides); the status route takes only the token", () => {
    const base = { signupToken: crypto.randomUUID(), username: "x_user", acceptedTerms: true, acceptedPrivacy: true, shownLegal };
    expect(oauthCompleteProfileSchema.safeParse(base).success).toBe(true);
    expect(oauthCompleteProfileSchema.safeParse({ ...base, birthDate: "1990-02-30" }).success).toBe(false);
    expect(oauthPendingSignupSchema.safeParse({ signupToken: base.signupToken }).success).toBe(true);
    expect(oauthPendingSignupSchema.safeParse({ signupToken: base.signupToken, birthDate: ADULT }).success).toBe(false);
  });
});

describe("the Google birthday scope is never requested while the switch is off", () => {
  const BASE = ["profile", "email"];
  test("start: the scope list", () => {
    for (const value of [undefined, "", "false", "1", "TRUE ", "yes"]) {
      const env = value === undefined ? {} : { RORA_GOOGLE_BIRTHDAY_ENABLED: value };
      if (String(value || "").trim().toLowerCase() === "true") continue;
      expect(googleSignInScopes(BASE, { intent: "login" }, env)).toEqual(BASE);
      expect(googleSignInScopes(BASE, { intent: "signup" }, env)).toEqual(BASE);
    }
    const on = { RORA_GOOGLE_BIRTHDAY_ENABLED: "true" };
    expect(googleSignInScopes(BASE, { intent: "login" }, on)).toEqual([...BASE, GOOGLE_BIRTHDAY_SCOPE]);
    expect(googleSignInScopes(BASE, { intent: "signup" }, on)).toEqual([...BASE, GOOGLE_BIRTHDAY_SCOPE]);
    // Never for Connect or an app link, even with the switch on.
    expect(googleSignInScopes(BASE, { intent: "connect" }, on)).toEqual(BASE);
    expect(googleSignInScopes(BASE, { intent: "login", appLink: true }, on)).toEqual(BASE);
  });

  test("callback: the People API is called only when the switch is on AND the person granted the scope", async () => {
    const passport = (await import("passport")).default;
    await import("../roraArch/services/passportSetup.js");
    const verify = passport._strategy("google")._verify;
    expect(verify.length).toBe(5);
    const fetchSpy = vi.fn(async () => ({ ok: true, json: async () => ({ birthdays: [
      { metadata: { primary: true, source: { type: "PROFILE" } }, date: { month: 1, day: 2 } },
      { metadata: { source: { type: "ACCOUNT" } }, date: { year: 1990, month: 5, day: 17 } },
    ] }) }));
    vi.stubGlobal("fetch", fetchSpy);
    const run = (params) => new Promise((resolve, reject) => verify("access", undefined, params,
      { id: "g-1", displayName: "G", emails: [{ value: "g@example.test", verified: true }] }, (err, user) => (err ? reject(err) : resolve(user))));
    try {
      delete process.env.RORA_GOOGLE_BIRTHDAY_ENABLED;
      expect((await run({ scope: `openid email profile ${GOOGLE_BIRTHDAY_SCOPE}` })).birthday).toBeUndefined();
      expect(fetchSpy).not.toHaveBeenCalled();
      process.env.RORA_GOOGLE_BIRTHDAY_ENABLED = "true";
      expect((await run({ scope: "openid email profile" })).birthday).toBeUndefined(); // declined
      expect(fetchSpy).not.toHaveBeenCalled();
      expect((await run({ scope: `openid email profile ${GOOGLE_BIRTHDAY_SCOPE}` })).birthday).toEqual({ year: 1990, month: 5, day: 17 });
      expect(fetchSpy).toHaveBeenCalledOnce();
      // A People API failure is "no birthday", never a failed sign-in.
      fetchSpy.mockRejectedValueOnce(new Error("network"));
      expect((await run({ scope: GOOGLE_BIRTHDAY_SCOPE })).birthday).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
      delete process.env.RORA_GOOGLE_BIRTHDAY_ENABLED;
    }
  });
});

describe("the provider sign-up contract", () => {
  test("the provider identity token is keyed, 64-hex, stable, and not the provider id", () => {
    const a = providerIdentityKey("google", "123");
    expect(a).toMatch(/^[a-f0-9]{64}$/);
    expect(providerIdentityKey("google", "123")).toBe(a);
    expect(providerIdentityKey("discord", "123")).not.toBe(a);
    expect(a).not.toBe(crypto.createHash("sha256").update("google:123").digest("hex"));
    expect(providerIdentityKey("google", "")).toBeNull();
  });
  test("the sealed birthday opens only for its own row", () => {
    const t1 = crypto.randomUUID(); const t2 = crypto.randomUUID();
    const sealed = sealProviderBirthday(t1, ADULT);
    expect(openProviderBirthday(t1, sealed)).toBe(ADULT);
    expect(() => openProviderBirthday(t2, sealed)).toThrow();
  });
});

// Release 2.2.17 (owner item 2): the provider profile step now screens the birthday on "Create account", right
// before completion (POST /auth/signup/eligibility, then complete-profile), instead of on a separate step. The
// eligibility decision that screen records must still satisfy completion, including a retry after a username refusal.
const { findUserByUsername } = await import("../roraArch/models/identityModel.js");
describe("2.2.17 item 2: screened on Create account, then completed (and retried after a username refusal)", () => {
  test.each([["the owner path (pending signup owned by this session)", false], ["the screened path (screened before the provider)", true]])(
    "%s: screen → username taken → screen again → complete finishes", async (_label, screenedFirst) => {
      const s = newSession();
      if (screenedFirst) expect((await screen(s, ADULT)).body).toEqual({ eligible: true });
      const token = (await callback(s, { ...NEW_APPLE, providerUserId: `apple-2217-${screenedFirst}` })).target.searchParams.get("token");
      expect(Boolean(db.pending.get(token).owner_key)).toBe(!screenedFirst);
      expect((await status(s, token)).body).toEqual({ birthdayNeeded: true });
      expect((await screen(s, ADULT)).body).toEqual({ eligible: true });
      findUserByUsername.mockResolvedValueOnce({ id: 9 });
      const taken = await complete(s, token, { birthDate: ADULT, username: "taken_name" });
      expect(taken.statusCode).toBe(409);
      expect(taken.body.code).toBe("username_taken");
      expect(db.pending.has(token)).toBe(true);
      expect(db.decisions.get(eligibilityKey({ sessionID: s.id, session: s.data })).pending_token).toBe(token);
      expect((await screen(s, ADULT)).body).toEqual({ eligible: true });
      const done = await complete(s, token, { birthDate: ADULT, username: "free_name" });
      expect(done.statusCode, JSON.stringify(done.body)).toBe(201);
      expect(db.users.at(-1)).toMatchObject({ username: "free_name", birth_date: ADULT });
    });

  test("a different birthday on the retry is refused (the first one screened in this session stands)", async () => {
    const s = newSession();
    const token = (await callback(s, { ...NEW_DISCORD, providerUserId: "discord-2217" })).target.searchParams.get("token");
    await screen(s, ADULT);
    findUserByUsername.mockResolvedValueOnce({ id: 9 });
    expect((await complete(s, token, { birthDate: ADULT, username: "taken_name" })).statusCode).toBe(409);
    expect((await screen(s, "1991-05-17")).body.code).toBe("eligibility_changed");
    expect((await complete(s, token, { birthDate: "1991-05-17", username: "free_name" })).body.code).toBe("eligibility_changed");
    expect(db.users).toHaveLength(0);
  });

  test("an under-age answer at the screen ends the provider signup before completion", async () => {
    const s = newSession();
    const token = (await callback(s, { ...NEW_GOOGLE, providerUserId: "google-2217" })).target.searchParams.get("token");
    expect((await screen(s, UNDER)).body.code).toBe("eligibility_review_required");
    expect(db.pending.has(token)).toBe(false);
    expect((await complete(s, token, { birthDate: ADULT })).statusCode).not.toBe(201);
    expect(db.users).toHaveLength(0);
  });
});
