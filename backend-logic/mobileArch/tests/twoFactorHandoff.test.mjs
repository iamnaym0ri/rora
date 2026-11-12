import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import Redis from "ioredis";

import { createHandoffStore, digest, OUTCOMES, INTENTS } from "../handoffStore.js";
import {
  completedTwoFactorChallenge,
  completedExistingLogin,
  completedPendingSignup,
  completedLinkProof,
} from "../handoffAccountState.js";

const token = () => randomBytes(32).toString("base64url");
const url = process.env.RORA_TRIAL_TEST_REDIS_URL;
const NOW = 10_000;

const challenged = (over = {}, pendingOver = {}) => ({
  pendingTwoFactor: { userId: 7, email: "a@b.c", expiresAt: new Date(NOW + 60_000).toISOString(), ...pendingOver },
  oauthLast: {
    bucket: "existing_identity_two_factor",
    intent: "login",
    matchedBy: "oauth_identity",
    userId: 7,
    provider: "google",
    at: 1_000,
    ...over,
  },
});

const ctx = { provider: "google", startedAt: 900 };

test("a matched provider identity with a second factor outstanding is recognised", () => {
  assert.equal(completedTwoFactorChallenge(challenged(), ctx, NOW), true);
});

test("it is never a successful login", () => {
  // The load-bearing pair. A challenge and a session are mutually exclusive,
  // and the success predicate must refuse this state outright.
  const state = challenged();
  assert.equal(completedExistingLogin(state, ctx), false, "a challenge is not a login");
  assert.equal(completedPendingSignup(state, ctx), false);
  assert.equal(completedLinkProof(state, ctx), false);

  // And a session user means the challenge already finished somewhere else.
  assert.equal(
    completedTwoFactorChallenge({ ...challenged(), user: { id: 7 } }, ctx, NOW),
    false,
    "a session user means this is not an outstanding challenge",
  );
});

test("an expired or malformed challenge is refused", () => {
  assert.equal(
    completedTwoFactorChallenge(challenged({}, { expiresAt: new Date(NOW - 1).toISOString() }), ctx, NOW),
    false,
    "expired",
  );
  for (const expiresAt of [undefined, null, "", "not-a-date", NaN]) {
    assert.equal(completedTwoFactorChallenge(challenged({}, { expiresAt }), ctx, NOW), false, `expiresAt=${JSON.stringify(expiresAt)}`);
  }
  for (const userId of [undefined, null, 0, -1, "seven"]) {
    assert.equal(completedTwoFactorChallenge(challenged({}, { userId }), ctx, NOW), false, `userId=${JSON.stringify(userId)}`);
  }
  assert.equal(completedTwoFactorChallenge({ oauthLast: challenged().oauthLast }, ctx, NOW), false, "no challenge at all");
});

test("Apple is a handoff provider and a pending Apple challenge is recognised like Google's", () => {
  assert.equal(completedTwoFactorChallenge(challenged({ provider: "apple" }), { ...ctx, provider: "apple" }, NOW), true);
  assert.equal(completedTwoFactorChallenge(challenged({ provider: "apple" }), ctx, NOW), false, "the provider must match the attempt");
});

test("the marker must describe the same account the challenge is for", () => {
  assert.equal(
    completedTwoFactorChallenge(challenged({ userId: 9 }), ctx, NOW),
    false,
    "a marker for another account cannot authorise this challenge",
  );
});

test("the marker refuses every wrong field, one at a time", () => {
  const cases = {
    "a success bucket": { bucket: "existing_identity_login" },
    "a signup bucket": { bucket: "pending_signup_created" },
    "the connect intent": { intent: "connect" },
    "matched by email rather than identity": { matchedBy: "email" },
    "an unknown provider": { provider: "github" },
    "no timestamp": { at: undefined },
  };
  for (const [label, over] of Object.entries(cases)) {
    assert.equal(completedTwoFactorChallenge(challenged(over), ctx, NOW), false, label);
  }
  assert.equal(completedTwoFactorChallenge(challenged(), { provider: "discord", startedAt: 900 }, NOW), false, "provider must match the attempt");
  assert.equal(completedTwoFactorChallenge(challenged({ at: 899 }), ctx, NOW), false, "a marker older than the attempt is a replay");
});

// ─── The store, against real Redis ──────────────────────────────────

test("a login attempt may settle as a session, a challenge or (release 2.2.16) a signup, and nothing else", { skip: url ? false : "RORA_TRIAL_TEST_REDIS_URL not set" }, async (t) => {
  const redis = new Redis(url);
  t.after(() => redis.quit());
  const store = createHandoffStore(redis);

  const start = async () => {
    const verifier = token();
    const state = token();
    const id = await store.create({ challenge: digest(verifier), state, provider: "google", sessionId: "app-session" });
    return { id, proof: { verifier, state, sessionId: "app-session" } };
  };

  // A login attempt accepts the challenge outcome...
  const a = await start();
  const contextA = await store.begin(a.id, "google", "browser-session");
  assert.equal(contextA.intent, INTENTS.LOGIN);
  const completedA = await store.complete(contextA, {
    outcome: OUTCOMES.TWO_FACTOR, userId: 7, encryptedSessionId: "sealed",
  });
  const redeemed = await store.redeem(a.id, { ...a.proof, code: completedA.code });
  assert.equal(redeemed.outcome, OUTCOMES.TWO_FACTOR);
  assert.equal(redeemed.userId, 7);
  assert.equal(redeemed.encryptedSessionId, "sealed");

  // ...but still not a link. Release 2.2.16 (owner rule, provider sign-up): restated, a new provider account on a
  // login round trip IS a signup now (asserted in signupHandoff.test.mjs), so only the link stays refused here.
  const b = await start();
  const contextB = await store.begin(b.id, "google", "browser-session");
  await assert.rejects(store.complete(contextB, { outcome: OUTCOMES.LINK, encryptedLinkProof: "x" }));
  await assert.rejects(store.complete(contextB, { outcome: OUTCOMES.TWO_FACTOR, userId: 0, encryptedSessionId: "x" }));
  await assert.rejects(store.complete(contextB, { outcome: OUTCOMES.TWO_FACTOR, userId: 7 }), "must carry the sealed reference");
});

test("a link attempt can never settle as a challenge (a signup may, release 2.2.15)", { skip: url ? false : "RORA_TRIAL_TEST_REDIS_URL not set" }, async (t) => {
  const redis = new Redis(url);
  t.after(() => redis.quit());
  const store = createHandoffStore(redis);

  // Release 2.2.15 (owner brief 5): a signup round trip for an already-linked account with a second factor ends,
  // as on the web, in the ordinary sign-in challenge. It is still a challenge, not a session.
  const signupId = await store.create({
    challenge: digest(token()), state: token(), provider: "google", sessionId: "app",
    intent: INTENTS.SIGNUP, eligibilityKey: "a".repeat(64),
  });
  const signupContext = await store.begin(signupId, "google", "browser");
  const settled = await store.complete(signupContext, { outcome: OUTCOMES.TWO_FACTOR, userId: 7, encryptedSessionId: "sealed" });
  assert.match(settled.code, /^[A-Za-z0-9_-]{43}$/, "a signup attempt may settle as the sign-in challenge");

  const linkId = await store.create({
    challenge: digest(token()), state: token(), provider: "google", sessionId: "app",
    intent: INTENTS.LINK, linkUserId: 42,
  });
  const linkContext = await store.begin(linkId, "google", "browser");
  await assert.rejects(
    store.complete(linkContext, { outcome: OUTCOMES.TWO_FACTOR, userId: 42, encryptedSessionId: "sealed" }),
    "a link attempt has exactly one permitted outcome",
  );
});
