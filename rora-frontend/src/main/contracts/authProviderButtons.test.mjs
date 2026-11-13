// Release 2.2.17 (owner item 26): every provider button appears at once.
import test from "node:test";
import assert from "node:assert/strict";
import { authProviderButtons, decodeRememberedProviders, encodeRememberedProviders } from "./authProviderVisibility.js";

const FLAGS = { google: true, discord: true, apple: true };
const ready = { resolved: true, providers: { apple: true, google: true, discord: true } };

test("before any answer the buttons the build allows are reserved, invisibly, all together", () => {
  assert.deepEqual(authProviderButtons(null, FLAGS), { providers: ["apple", "google", "discord"], pending: true });
  assert.deepEqual(authProviderButtons(undefined, { google: true, discord: true, apple: false }), { providers: ["google", "discord"], pending: true });
});

test("an answer shows exactly the ready providers, Apple first, with nothing pending", () => {
  assert.deepEqual(authProviderButtons(ready, FLAGS), { providers: ["apple", "google", "discord"], pending: false });
  assert.deepEqual(authProviderButtons({ resolved: true, providers: { apple: false, google: true, discord: true } }, FLAGS),
    { providers: ["google", "discord"], pending: false });
  // A failed call is an answer too: the live-by-default providers, as before 2.2.17.
  assert.deepEqual(authProviderButtons({ resolved: false, providers: null }, FLAGS), { providers: ["google", "discord"], pending: false });
});

test("the remembered answer round-trips and starts the next load with every button in place", () => {
  const remembered = decodeRememberedProviders(encodeRememberedProviders(ready));
  assert.deepEqual(remembered, { resolved: true, providers: { apple: true, google: true, discord: true }, remembered: true });
  assert.deepEqual(authProviderButtons(remembered, FLAGS), { providers: ["apple", "google", "discord"], pending: false });
});

test("only a real answer is remembered, and anything unreadable is a first-ever load", () => {
  assert.equal(encodeRememberedProviders({ resolved: false, providers: null }), null);
  assert.equal(encodeRememberedProviders(null), null);
  for (const raw of [null, "", "{", "[]", JSON.stringify({ v: 2, providers: { apple: true, google: true, discord: true } }),
    JSON.stringify({ v: 1, providers: { apple: "yes", google: true, discord: true } }), JSON.stringify({ v: 1, providers: { google: true } })]) {
    assert.equal(decodeRememberedProviders(raw), null, String(raw));
  }
  // Extra keys never leak into the decision.
  const decoded = decodeRememberedProviders(JSON.stringify({ v: 1, providers: { apple: false, google: true, discord: true, github: true } }));
  assert.deepEqual(Object.keys(decoded.providers), ["apple", "google", "discord"]);
});
