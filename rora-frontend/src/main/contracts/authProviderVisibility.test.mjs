import test from "node:test";
import assert from "node:assert/strict";
import { normalizeProviderAvailability, visibleAuthProviders, PROVIDER_ORDER } from "./authProviderVisibility.js";

const DEFAULT_FLAGS = { google: true, discord: true, apple: false };
const APPLE_ON = { google: true, discord: true, apple: true };
const resolved = (providers) => ({ resolved: true, providers });
const unresolved = { resolved: false, providers: null };

test("the frontend flag permits showing a provider; it never establishes readiness", () => {
  // Apple flag on, server says Apple is not available: no button.
  assert.deepEqual(visibleAuthProviders(resolved({ google: true, discord: true, apple: false }), APPLE_ON), ["google", "discord"]);
  // Apple flag on, server says ready: Apple leads.
  assert.deepEqual(visibleAuthProviders(resolved({ google: true, discord: true, apple: true }), APPLE_ON), ["apple", "google", "discord"]);
  // Apple flag OFF, server says ready: still no button — the build decides what it shows.
  assert.deepEqual(visibleAuthProviders(resolved({ google: true, discord: true, apple: true }), DEFAULT_FLAGS), ["google", "discord"]);
});

test("an unresolved server answer offers only the providers live by default; Apple waits", () => {
  assert.deepEqual(visibleAuthProviders(unresolved, APPLE_ON), ["google", "discord"]);
  assert.deepEqual(visibleAuthProviders(null, APPLE_ON), ["google", "discord"]);
  assert.deepEqual(visibleAuthProviders(null, DEFAULT_FLAGS), ["google", "discord"]);
});

test("a provider the server reports unavailable is withheld even when live by default", () => {
  assert.deepEqual(visibleAuthProviders(resolved({ google: false, discord: true, apple: false }), DEFAULT_FLAGS), ["discord"]);
  assert.deepEqual(visibleAuthProviders(resolved({ google: false, discord: false, apple: false }), APPLE_ON), []);
});

test("the projection is one boolean per known provider and ignores anything else", () => {
  const normalized = normalizeProviderAvailability({
    providers: { google: { available: true, clientId: "leak?" }, apple: { available: "yes" }, github: { available: true } },
  });
  assert.deepEqual(normalized, { apple: false, google: true, discord: false });
  assert.deepEqual(Object.keys(normalized).sort(), [...PROVIDER_ORDER].sort());
  assert.deepEqual(normalizeProviderAvailability(null), { apple: false, google: false, discord: false });
  assert.deepEqual(normalizeProviderAvailability({ providers: "nonsense" }), { apple: false, google: false, discord: false });
});
