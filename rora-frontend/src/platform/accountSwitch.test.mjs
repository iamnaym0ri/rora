// Release 2.2.19k (owner, 19 Nov: J0–J5): the account switcher's client seam answers with today's single-account
// behaviour until the server's multi-account design is wired in.
// Run: node --test src/platform/accountSwitch.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  ADD_ACCOUNT_QUERY,
  DEVICE_ACCOUNT_LIMIT,
  addAccountPath,
  deviceAccountFromUser,
  listDeviceAccounts,
  removeAccount,
  singleAccountListing,
  startAddAccount,
  switchAccount,
} from "./accountSwitch.js";

const signedIn = { id: 41, username: "@nova", name: "Nova", pfp: "https://media.example/pfp/41.webp" };

test("the device lists only the signed-in account, marked current", async () => {
  const listing = await listDeviceAccounts({ currentUser: signedIn });
  assert.equal(listing.multiAccount, false);
  assert.equal(listing.limit, DEVICE_ACCOUNT_LIMIT);
  assert.deepEqual(listing.accounts, [
    { id: "41", username: "nova", displayName: "Nova", pfp: "https://media.example/pfp/41.webp", current: true },
  ]);
  assert.deepEqual(singleAccountListing(signedIn), listing);
});

test("no signed-in account lists nothing, and a picture-less account has an empty pfp", async () => {
  assert.deepEqual((await listDeviceAccounts()).accounts, []);
  assert.equal(deviceAccountFromUser({ id: 7, username: "plain" }).pfp, "");
  assert.equal(deviceAccountFromUser(null), null);
});

test("switching to the current account changes nothing; any other account is refused today", async () => {
  assert.deepEqual(await switchAccount("41", { currentUser: signedIn }), { ok: true, switched: false });
  assert.deepEqual(await switchAccount(52, { currentUser: signedIn }), { ok: false, reason: "unavailable", accountId: "52" });
  let adopted = false;
  await switchAccount(52, { currentUser: signedIn, adopt: () => { adopted = true; } });
  assert.equal(adopted, false, "nothing is adopted until the server switches the session");
});

test("Add account opens Rora's own Log in or Create account screen, marked as an add", () => {
  const visits = [];
  assert.deepEqual(startAddAccount("login", { navigate: (path) => visits.push(path) }), { mode: "login", path: `/login?${ADD_ACCOUNT_QUERY}` });
  assert.deepEqual(startAddAccount("signup", { navigate: (path) => visits.push(path) }), { mode: "signup", path: `/register?${ADD_ACCOUNT_QUERY}` });
  assert.deepEqual(visits, ["/login?account=add", "/register?account=add"]);
  assert.equal(startAddAccount("something-else").path, addAccountPath("login"), "an unknown mode is Log in");
});

test("removing an account from the device is refused today (signing out stays in Settings)", async () => {
  assert.deepEqual(await removeAccount(41), { ok: false, reason: "unavailable", accountId: "41" });
});
