import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import Redis from "ioredis";

import { createHandoffStore, digest, OUTCOMES, INTENTS } from "../handoffStore.js";
import { completedPendingSignup, completedExistingLogin } from "../handoffAccountState.js";

const token = () => randomBytes(32).toString("base64url");
const ELIGIBILITY = "a".repeat(64);
const url = process.env.RORA_TRIAL_TEST_REDIS_URL;

// ─── The signup marker, with no Redis needed ────────────────────────

const freshSignupMarker = (over = {}) => ({
  oauthLast: { bucket: "pending_signup_created", intent: "signup", provider: "google", at: 1_000, ...over },
});

test("a pending signup is recognised only when no account was reached", () => {
  assert.equal(completedPendingSignup(freshSignupMarker(), { provider: "google", startedAt: 900 }), true);

  // The load-bearing check: a session user means something other than a
  // pending signup happened, and nothing may be handed to the app.
  const signedIn = { ...freshSignupMarker(), user: { id: 5 } };
  assert.equal(completedPendingSignup(signedIn, { provider: "google", startedAt: 900 }), false);

  const midChallenge = { ...freshSignupMarker(), pendingTwoFactor: { userId: 5 } };
  assert.equal(completedPendingSignup(midChallenge, { provider: "google", startedAt: 900 }), false);
});

test("the signup marker refuses every wrong field, one at a time", () => {
  const cases = {
    "another bucket": { bucket: "existing_identity_login" },
    // Release 2.2.16 (owner rule, provider sign-up): restated. A LOGIN round trip with a new provider account now
    // creates the pending signup too, so the login intent is accepted (asserted below); connect and link never are.
    "the connect intent": { intent: "connect" },
    "the link intent": { intent: "link" },
    "an unknown provider": { provider: "github" },
    "no timestamp": { at: undefined },
    "a non-numeric timestamp": { at: "soon" },
  };
  for (const [label, over] of Object.entries(cases)) {
    assert.equal(
      completedPendingSignup(freshSignupMarker(over), { provider: "google", startedAt: 900 }),
      false,
      label,
    );
  }
  assert.equal(
    completedPendingSignup(freshSignupMarker({ intent: "login" }), { provider: "google", startedAt: 900 }),
    true,
    "release 2.2.16: a login round trip that created a pending signup",
  );
  assert.equal(
    completedPendingSignup(freshSignupMarker(), { provider: "discord", startedAt: 900 }),
    false,
    "the provider must match the attempt that started",
  );
  assert.equal(
    completedPendingSignup(freshSignupMarker({ at: 899 }), { provider: "google", startedAt: 900 }),
    false,
    "a marker older than the attempt is a replay of an earlier round trip",
  );
});

test("Apple is a handoff provider and completes a pending signup like the others", () => {
  assert.equal(completedPendingSignup(freshSignupMarker({ provider: "apple" }), { provider: "apple", startedAt: 900 }), true);
  assert.equal(
    completedPendingSignup(freshSignupMarker({ provider: "apple" }), { provider: "google", startedAt: 900 }),
    false,
    "the provider must still match the attempt that started",
  );
});

test("the two markers never accept each other's evidence", () => {
  const login = { user: { id: 5 }, oauthLast: { bucket: "existing_identity_login", intent: "login", matchedBy: "oauth_identity", userId: 5, provider: "google", at: 1_000 } };
  assert.equal(completedExistingLogin(login, { provider: "google", startedAt: 900 }), true);
  assert.equal(completedPendingSignup(login, { provider: "google", startedAt: 900 }), false);
  assert.equal(completedExistingLogin(freshSignupMarker(), { provider: "google", startedAt: 900 }), false);
});

// ─── The store, against real Redis ──────────────────────────────────

test("signup attempts travel their own path through the store", { skip: url ? false : "RORA_TRIAL_TEST_REDIS_URL not set" }, async (t) => {
  const redis = new Redis(url);
  t.after(() => redis.quit());
  const store = createHandoffStore(redis);

  const start = async (intent, extra = {}) => {
    const verifier = token();
    const state = token();
    const id = await store.create({
      challenge: digest(verifier), state, provider: "google", sessionId: "app-session",
      intent, ...(intent === INTENTS.SIGNUP ? { eligibilityKey: ELIGIBILITY } : {}), ...extra,
    });
    return { id, proof: { verifier, state, sessionId: "app-session" } };
  };

  await assert.rejects(
    store.create({ challenge: digest(token()), state: token(), provider: "google", sessionId: "app", intent: INTENTS.SIGNUP }),
    "a signup attempt without the app's eligibility key is refused",
  );
  await assert.rejects(
    store.create({ challenge: digest(token()), state: token(), provider: "google", sessionId: "app", intent: INTENTS.SIGNUP, eligibilityKey: "not-a-key" }),
    "the eligibility key must be the shape the eligibility service derives",
  );
  await assert.rejects(
    store.create({ challenge: digest(token()), state: token(), provider: "google", sessionId: "app", intent: "connect" }),
    "an unimplemented intent cannot be started",
  );

  // An attempt may only finish as an outcome its intent allows. Release 2.2.16 (owner rule, provider sign-up):
  // restated. A login attempt whose provider account is new now finishes as the signup continuation (straight to
  // profile setup, no second round trip); it still can never finish as a link.
  const login = await start(INTENTS.LOGIN);
  const loginContext = await store.begin(login.id, "google", "browser-session");
  assert.equal(loginContext.intent, INTENTS.LOGIN);
  await assert.rejects(
    store.complete(loginContext, { outcome: OUTCOMES.LINK, encryptedLinkProof: "sealed" }),
    "a login attempt cannot be completed as a link",
  );
  const loginSignup = await store.complete(loginContext, { outcome: OUTCOMES.SIGNUP, encryptedSignupToken: "sealed" });
  assert.ok(loginSignup.code, "a login attempt can be completed as a signup (release 2.2.16)");

  const signup = await start(INTENTS.SIGNUP);
  const context = await store.begin(signup.id, "google", "browser-session");
  assert.equal(context.intent, INTENTS.SIGNUP);
  assert.equal(context.eligibilityKey, ELIGIBILITY, "the browser leg learns which decision to copy");

  // Release 2.2.15 (owner brief 5): a signup round trip may END as a sign-in, exactly as on the web ("Sign up with
  // Google" for a Google account that is already linked signs the person in). It can still never settle as a link,
  // and a login can still never settle as a signup (above).
  await assert.rejects(
    store.complete(context, { outcome: OUTCOMES.LINK, encryptedLinkProof: "sealed" }),
    "a signup attempt cannot be completed as a link",
  );
  {
    const linked = await start(INTENTS.SIGNUP);
    const linkedContext = await store.begin(linked.id, "google", "browser-session");
    const done = await store.complete(linkedContext, { outcome: OUTCOMES.EXISTING_LOGIN, userId: 42, encryptedSessionId: "sealed" });
    const redeemed = await store.redeem(linked.id, { ...linked.proof, code: done.code });
    assert.equal(redeemed.outcome, OUTCOMES.EXISTING_LOGIN, "a signup for an already-linked provider account signs in");
  }
  await assert.rejects(
    store.complete(context, { outcome: OUTCOMES.SIGNUP }),
    "a signup completion must carry the sealed token",
  );
  await assert.rejects(
    store.complete({ ...context, browserSession: digest("someone-else") }, { outcome: OUTCOMES.SIGNUP, encryptedSignupToken: "sealed" }),
    "the completing browser session must be the one that began",
  );

  const completed = await store.complete(context, { outcome: OUTCOMES.SIGNUP, encryptedSignupToken: "sealed-token" });

  // Exactly one redemption wins, as with a login.
  const proof = { ...signup.proof, code: completed.code };
  const race = await Promise.allSettled(Array.from({ length: 10 }, () => store.redeem(signup.id, proof)));
  const winners = race.filter((r) => r.status === "fulfilled");
  assert.equal(winners.length, 1, "one successful consume among ten");

  const value = winners[0].value;
  assert.equal(value.outcome, OUTCOMES.SIGNUP);
  assert.equal(value.encryptedSignupToken, "sealed-token");
  assert.equal(value.provider, "google");
  assert.equal("userId" in value, false, "a signup redemption carries no account");
  assert.equal("encryptedSessionId" in value, false, "a signup redemption carries no session");

  await assert.rejects(store.redeem(signup.id, proof), "the attempt is gone after its one consume");
});

test("a login redemption still reports its own outcome", { skip: url ? false : "RORA_TRIAL_TEST_REDIS_URL not set" }, async (t) => {
  const redis = new Redis(url);
  t.after(() => redis.quit());
  const store = createHandoffStore(redis);

  const verifier = token();
  const state = token();
  const id = await store.create({ challenge: digest(verifier), state, provider: "discord", sessionId: "app-session" });
  const context = await store.begin(id, "discord", "browser-session");
  assert.equal(context.intent, INTENTS.LOGIN, "an attempt with no stated intent is a login");

  const { code } = await store.complete(context, { outcome: OUTCOMES.EXISTING_LOGIN, userId: 42, encryptedSessionId: "sealed" });
  const redeemed = await store.redeem(id, { verifier, state, sessionId: "app-session", code });
  assert.deepEqual(redeemed, { outcome: OUTCOMES.EXISTING_LOGIN, userId: 42, encryptedSessionId: "sealed" });
});
