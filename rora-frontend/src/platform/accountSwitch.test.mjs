// Release 2.2.19k (owner, 19 Nov: J0–J6; contract S3): the account switcher's client seam on the server's routes.
// Run: node --test src/platform/accountSwitch.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  ACCOUNTS_PATH,
  addAccountIdentifier,
  addAccountPath,
  forgetSwitchTap,
  isAddAccountLocation,
  isOtherAccount,
  listDeviceAccounts,
  readAccountsListing,
  readPushAccount,
  registerAccountSwitchHost,
  rememberSwitchTap,
  removeAccount,
  singleAccountListing,
  startAddAccount,
  switchAccount,
  switchFailure,
  takeSwitchTap,
  SWITCH_TAP_KEY,
} from "./accountSwitch.js";

const me = { id: 41, username: "@nova", name: "Nova", pfp: "https://media.example/pfp/41.webp" };
const refused = (status, data = {}) => Object.assign(new Error(String(status)), { response: { status, data } });
const memoryStorage = () => {
  const values = new Map();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), removeItem: (key) => values.delete(key) };
};

test("the server's list is read as the sheet shows it, the active account marked", async () => {
  const request = {
    get: async (path) => {
      assert.equal(path, "/rora/main/auth/accounts");
      return { data: { ok: true, cap: 5, accounts: [
        { accountKey: "k_nova", username: "nova", displayName: "Nova", pfp: "p1", active: true, signInRequired: false },
        { accountKey: "k_rhea", username: "@rhea", displayName: "Rhea", pfp: "", active: false, signInRequired: true },
      ] } };
    },
  };
  const listing = await listDeviceAccounts({ currentUser: me, request });
  assert.equal(listing.multiAccount, true);
  assert.equal(listing.limit, 5);
  assert.deepEqual(listing.accounts.map((a) => [a.id, a.accountKey, a.username, a.current, a.signInRequired]),
    [["k_nova", "k_nova", "nova", true, false], ["k_rhea", "k_rhea", "rhea", false, true]]);
});

test("an API without the route keeps today's single account and its note; another failure keeps the account listed", async () => {
  const missing = await listDeviceAccounts({ currentUser: me, request: { get: async () => { throw refused(404); } } });
  assert.deepEqual(missing, singleAccountListing(me));
  assert.equal(missing.multiAccount, false, "the single-account note shows");
  const notImplemented = await listDeviceAccounts({ currentUser: me, request: { get: async () => { throw refused(501); } } });
  assert.equal(notImplemented.multiAccount, false);
  const down = await listDeviceAccounts({ currentUser: me, request: { get: async () => { throw refused(503); } } });
  assert.equal(down.multiAccount, true, "the feature exists; no single-account note");
  assert.equal(down.loadFailed, true);
  assert.equal(down.accounts[0].username, "nova");
});

test("a list without the signed-in account still shows it, current", () => {
  const listing = readAccountsListing({ cap: 5, accounts: [{ accountKey: "k_rhea", username: "rhea", active: false }] }, me);
  assert.equal(listing.accounts[0].current, true);
  assert.equal(listing.accounts[0].username, "nova");
  assert.equal(listing.accounts[1].accountKey, "k_rhea");
});

test("switching posts the account key, adopts the returned user and reports the change", async () => {
  const posts = [];
  const adopted = [];
  const result = await switchAccount("k_rhea", {
    username: "rhea",
    currentUser: me,
    request: { post: async (path, body) => { posts.push([path, body]); return { data: { ok: true, user: { id: 52, username: "rhea" } } }; } },
    adopt: (user) => adopted.push(user.id),
  });
  assert.deepEqual(posts, [[`${ACCOUNTS_PATH}/switch`, { accountKey: "k_rhea" }]]);
  assert.deepEqual(adopted, [52]);
  assert.equal(result.ok, true);
  assert.equal(result.switched, true);
});

test("a call in progress is left only after the person confirms", async () => {
  const steps = [];
  const parts = {
    username: "rhea",
    currentUser: me,
    request: { post: async () => { steps.push("switch"); return { data: { ok: true, user: { id: 52 } } }; } },
    adopt: () => steps.push("adopt"),
    inCall: () => true,
    leaveCall: async () => { steps.push("leave"); },
  };
  const stayed = await switchAccount("k_rhea", { ...parts, confirmLeaveCall: async (who) => { steps.push(`ask:${who}`); return false; } });
  assert.deepEqual(stayed, { ok: false, reason: "cancelled", code: "", userMessage: "" });
  assert.deepEqual(steps, ["ask:rhea"], "nothing is left or switched when the person stays");
  steps.length = 0;
  const left = await switchAccount("k_rhea", { ...parts, confirmLeaveCall: async () => true });
  assert.equal(left.ok, true);
  assert.deepEqual(steps, ["leave", "switch", "adopt"]);
});

test("refusals say why, in the server's words first", async () => {
  const run = (error) => switchAccount("k_rhea", { username: "rhea", request: { post: async () => { throw error; } }, adopt: () => assert.fail("never adopted") });
  const signIn = await run(refused(409, { code: "SIGN_IN_REQUIRED" }));
  assert.equal(signIn.signInRequired, true);
  assert.equal(signIn.userMessage, "Sign in to @rhea again to switch to it.");
  assert.equal((await run(refused(404, { code: "ACCOUNT_NOT_ON_DEVICE" }))).userMessage, "That account isn't on this device anymore.");
  assert.equal((await run(refused(403, { code: "account_suspended", userMessage: "That account is suspended." }))).userMessage, "That account is suspended.");
  assert.equal((await run(refused(429, { code: "RATE_LIMITED" }))).reason, "rate_limited");
  assert.equal((await run(refused(404))).reason, "unavailable", "a bare 404 is an API without the route");
  assert.equal((await run(new Error("offline"))).reason, "network");
  assert.equal(switchFailure(refused(500)).userMessage, "Couldn't switch accounts. Try again.");
});

test("the host supplies the parts a caller leaves out", async () => {
  const adopted = [];
  const release = registerAccountSwitchHost({
    request: { post: async () => ({ data: { user: { id: 52 } } }), get: async () => ({ data: { cap: 5, accounts: [] } }) },
    adopt: (user) => adopted.push(user.id),
    inCall: () => false,
  });
  try {
    assert.equal((await switchAccount("k_rhea", { currentUser: me })).switched, true);
    assert.deepEqual(adopted, [52]);
    assert.equal((await listDeviceAccounts({ currentUser: me })).multiAccount, true);
  } finally { release(); }
  assert.equal((await switchAccount("k_rhea", { currentUser: me })).reason, "unavailable", "without a host nothing switches");
});

test("Add account opens Log in or Create account without signing anyone out", () => {
  const visits = [];
  assert.equal(startAddAccount("login", { navigate: (path) => visits.push(path) }).path, "/login?account=add");
  assert.equal(startAddAccount("signup", { navigate: (path) => visits.push(path) }).path, "/register?account=add");
  assert.equal(addAccountPath("login", { identifier: "@rhea" }), "/login?account=add&identifier=rhea");
  assert.deepEqual(visits, ["/login?account=add", "/register?account=add"]);
  assert.equal(startAddAccount("something-else").mode, "login");
  assert.equal(addAccountIdentifier("?account=add&identifier=rhea"), "rhea");
  assert.equal(addAccountIdentifier("?identifier=rhea"), "", "only when adding an account");
  assert.equal(isAddAccountLocation({ pathname: "/login", search: "?account=add" }), true);
  assert.equal(isAddAccountLocation({ pathname: "/register/", search: "?account=add" }), true);
  // Release 2.2.19n (N10): profile setup is part of the flow too, so it keeps the way back.
  assert.equal(isAddAccountLocation({ pathname: "/register/complete", search: "?token=t&via=google&account=add" }), true);
  assert.equal(isAddAccountLocation({ pathname: "/login", search: "" }), false);
  assert.equal(isAddAccountLocation({ pathname: "/main/feed", search: "?account=add" }), false);
});

test("removing an account deletes its link on this device", async () => {
  const calls = [];
  assert.deepEqual(await removeAccount("k_rhea", { request: { delete: async (path) => { calls.push(path); return { data: { ok: true } }; } } }), { ok: true, accountKey: "k_rhea" });
  assert.deepEqual(calls, ["/rora/main/auth/accounts/k_rhea"]);
  assert.equal((await removeAccount("k_rhea", { request: null })).ok, false);
});

test("a push names its account as an object, a JSON string or flat fields, validated", () => {
  assert.deepEqual(readPushAccount({ acct: { key: "k_rhea", username: "rhea" } }), { key: "k_rhea", username: "rhea" });
  assert.deepEqual(readPushAccount({ acct: JSON.stringify({ key: "k_rhea", username: "@rhea" }) }), { key: "k_rhea", username: "rhea" });
  assert.deepEqual(readPushAccount({ acct_key: "k_rhea", acct_username: "rhea" }), { key: "k_rhea", username: "rhea" });
  assert.equal(readPushAccount({ acct: { key: "bad key!", username: "rhea" } }), null);
  assert.equal(readPushAccount({ acct: { key: "k_rhea", username: "<script>" } }), null);
  assert.equal(readPushAccount({}), null);
  assert.equal(isOtherAccount({ key: "k", username: "Rhea" }, me), true);
  assert.equal(isOtherAccount({ key: "k", username: "NOVA" }, me), false);
  assert.equal(isOtherAccount({ key: "k", username: "rhea" }, null), false, "unknown is not another account");
});

test("a tap waiting for a switch opens once, only for the account it switched to, while fresh", () => {
  let clock = 1_000_000;
  const storage = memoryStorage();
  const opts = { storage: () => storage, now: () => clock };
  const tap = { eventRef: "123456", tag: "abcdef0123456789", username: "rhea" };
  rememberSwitchTap(tap, opts);
  assert.equal(takeSwitchTap({ username: "nova" }, opts), null, "not for another account");
  assert.equal(storage.getItem(SWITCH_TAP_KEY), null, "and it is gone once read");
  rememberSwitchTap(tap, opts);
  assert.deepEqual(takeSwitchTap({ username: "Rhea" }, opts), { data: { v: "1", e: "123456", a: "abcdef0123456789" } });
  assert.equal(takeSwitchTap({ username: "rhea" }, opts), null, "once");
  rememberSwitchTap(tap, opts);
  clock += 2 * 60_000 + 1;
  assert.equal(takeSwitchTap({ username: "rhea" }, opts), null, "stale after two minutes");
  rememberSwitchTap(tap, opts);
  forgetSwitchTap(opts);
  assert.equal(takeSwitchTap({ username: "rhea" }, opts), null);
});
