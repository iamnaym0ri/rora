import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import Redis from "ioredis";

import { createHandoffStore, digest, OUTCOMES, INTENTS } from "../handoffStore.js";
import { completedLinkProof, completedPendingSignup, completedExistingLogin } from "../handoffAccountState.js";

const token = () => randomBytes(32).toString("base64url");
const url = process.env.RORA_TRIAL_TEST_REDIS_URL;

// ─── The link marker ────────────────────────────────────────────────

const linkMarker = (over = {}) => ({
  oauthLast: { bucket: "mobile_link_proof", intent: "link", provider: "google", at: 1_000, ...over },
});

test("Apple is a handoff provider and completes a link proof like the others", () => {
  assert.equal(completedLinkProof(linkMarker({ provider: "apple" }), { provider: "apple", startedAt: 900 }), true);
  assert.equal(completedLinkProof(linkMarker({ provider: "apple" }), { provider: "discord", startedAt: 900 }), false);
});

test("a link proof is recognised only when the browser stayed anonymous", () => {
  assert.equal(completedLinkProof(linkMarker(), { provider: "google", startedAt: 900 }), true);

  // The whole point of this outcome: the browser leg must not have signed
  // anyone in. If it did, some other branch ran and nothing may be handed back.
  assert.equal(
    completedLinkProof({ ...linkMarker(), user: { id: 5 } }, { provider: "google", startedAt: 900 }),
    false,
    "a session user means this was not a bare identity proof",
  );
  assert.equal(
    completedLinkProof({ ...linkMarker(), pendingTwoFactor: { userId: 5 } }, { provider: "google", startedAt: 900 }),
    false,
  );
});

test("the link marker refuses every wrong field, one at a time", () => {
  const cases = {
    "a login bucket": { bucket: "existing_identity_login" },
    "a signup bucket": { bucket: "pending_signup_created" },
    "the login intent": { intent: "login" },
    "the connect intent": { intent: "connect" },
    "an unknown provider": { provider: "github" },
    "no timestamp": { at: undefined },
  };
  for (const [label, over] of Object.entries(cases)) {
    assert.equal(completedLinkProof(linkMarker(over), { provider: "google", startedAt: 900 }), false, label);
  }
  assert.equal(
    completedLinkProof(linkMarker(), { provider: "discord", startedAt: 900 }),
    false,
    "the provider must match the attempt that started",
  );
  assert.equal(
    completedLinkProof(linkMarker({ at: 899 }), { provider: "google", startedAt: 900 }),
    false,
    "a marker older than the attempt is a replay of an earlier round trip",
  );
});

test("the three markers never accept each other's evidence", () => {
  const login = { user: { id: 5 }, oauthLast: { bucket: "existing_identity_login", intent: "login", matchedBy: "oauth_identity", userId: 5, provider: "google", at: 1_000 } };
  const signup = { oauthLast: { bucket: "pending_signup_created", intent: "signup", provider: "google", at: 1_000 } };
  const link = linkMarker();
  const ctx = { provider: "google", startedAt: 900 };

  assert.deepEqual(
    [completedExistingLogin(login, ctx), completedPendingSignup(login, ctx), completedLinkProof(login, ctx)],
    [true, false, false],
  );
  assert.deepEqual(
    [completedExistingLogin(signup, ctx), completedPendingSignup(signup, ctx), completedLinkProof(signup, ctx)],
    [false, true, false],
  );
  assert.deepEqual(
    [completedExistingLogin(link, ctx), completedPendingSignup(link, ctx), completedLinkProof(link, ctx)],
    [false, false, true],
  );
});

// ─── The store, against real Redis ──────────────────────────────────

test("a link attempt binds to the account that asked for it", { skip: url ? false : "RORA_TRIAL_TEST_REDIS_URL not set" }, async (t) => {
  const redis = new Redis(url);
  t.after(() => redis.quit());
  const store = createHandoffStore(redis);

  const base = { provider: "google", sessionId: "app-session" };
  const start = async (extra = {}) => {
    const verifier = token();
    const state = token();
    const id = await store.create({ ...base, challenge: digest(verifier), state, ...extra });
    return { id, proof: { verifier, state, sessionId: "app-session" } };
  };

  // A link without an account is refused: there is nothing to attach to.
  for (const linkUserId of [undefined, null, 0, -1, "7", 1.5, Number.MAX_SAFE_INTEGER + 2]) {
    await assert.rejects(
      store.create({ ...base, challenge: digest(token()), state: token(), intent: INTENTS.LINK, linkUserId }),
      `linkUserId=${JSON.stringify(linkUserId)}`,
    );
  }

  const link = await start({ intent: INTENTS.LINK, linkUserId: 42 });
  const context = await store.begin(link.id, "google", "browser-session");
  assert.equal(context.intent, INTENTS.LINK);
  assert.equal(context.linkUserId, 42, "the browser leg learns which account, and cannot change it");

  // An attempt may only finish as the outcome its intent asked for.
  await assert.rejects(
    store.complete(context, { outcome: OUTCOMES.EXISTING_LOGIN, userId: 42, encryptedSessionId: "sealed" }),
    "a link attempt cannot be completed as a login",
  );
  await assert.rejects(
    store.complete(context, { outcome: OUTCOMES.SIGNUP, encryptedSignupToken: "sealed" }),
    "a link attempt cannot be completed as a signup",
  );
  await assert.rejects(store.complete(context, { outcome: OUTCOMES.LINK }), "a link completion must carry the sealed proof");
  await assert.rejects(
    store.complete({ ...context, browserSession: digest("someone-else") }, { outcome: OUTCOMES.LINK, encryptedLinkProof: "sealed" }),
    "the completing browser session must be the one that began",
  );

  const completed = await store.complete(context, { outcome: OUTCOMES.LINK, encryptedLinkProof: "sealed-proof" });

  const proof = { ...link.proof, code: completed.code };
  const race = await Promise.allSettled(Array.from({ length: 10 }, () => store.redeem(link.id, proof)));
  const winners = race.filter((r) => r.status === "fulfilled");
  assert.equal(winners.length, 1, "one successful consume among ten");

  const value = winners[0].value;
  assert.equal(value.outcome, OUTCOMES.LINK);
  assert.equal(value.encryptedLinkProof, "sealed-proof");
  assert.equal(value.linkUserId, 42, "the account travels with the redemption, from the record");
  assert.equal("userId" in value, false, "a link redemption is not a login");
  assert.equal("encryptedSessionId" in value, false, "a link redemption carries no session");

  await assert.rejects(store.redeem(link.id, proof), "the attempt is gone after its one consume");
});

test("a login attempt cannot be turned into a link by the browser leg", { skip: url ? false : "RORA_TRIAL_TEST_REDIS_URL not set" }, async (t) => {
  const redis = new Redis(url);
  t.after(() => redis.quit());
  const store = createHandoffStore(redis);

  const verifier = token();
  const state = token();
  const id = await store.create({ challenge: digest(verifier), state, provider: "google", sessionId: "app-session" });
  const context = await store.begin(id, "google", "browser-session");

  assert.equal(context.intent, INTENTS.LOGIN);
  assert.equal(context.linkUserId, null, "a login attempt names no account to attach to");
  await assert.rejects(
    store.complete(context, { outcome: OUTCOMES.LINK, encryptedLinkProof: "sealed" }),
    "the recorded intent decides the outcome, not the browser leg",
  );
});
