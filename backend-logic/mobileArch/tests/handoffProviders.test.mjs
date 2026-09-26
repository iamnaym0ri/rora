import test from "node:test";
import assert from "node:assert/strict";
import { HANDOFF_PROVIDERS, isHandoffProvider } from "../handoffProviders.js";
import { completedExistingLogin } from "../handoffAccountState.js";

test("the handoff provider list is the closed set of configured-capable providers", () => {
  assert.deepEqual([...HANDOFF_PROVIDERS], ["google", "discord", "apple"]);
  assert.equal(Object.isFrozen(HANDOFF_PROVIDERS), true);
  for (const provider of HANDOFF_PROVIDERS) assert.equal(isHandoffProvider(provider), true, provider);
  for (const other of ["github", "GOOGLE", "", null, undefined, "apple ", 0]) assert.equal(isHandoffProvider(other), false, String(other));
});

test("an Apple login marker completes an existing-account login exactly like Google's", () => {
  const session = {
    user: { id: 5 },
    oauthLast: { bucket: "existing_identity_login", intent: "login", matchedBy: "oauth_identity", userId: 5, provider: "apple", at: 1_000 },
  };
  assert.equal(completedExistingLogin(session, { provider: "apple", startedAt: 900 }), true);
  assert.equal(completedExistingLogin(session, { provider: "google", startedAt: 900 }), false, "the provider must match the attempt");
  assert.equal(
    completedExistingLogin({ ...session, oauthLast: { ...session.oauthLast, provider: "github" } }, { startedAt: 900 }),
    false,
    "a provider outside the list never completes",
  );
});
