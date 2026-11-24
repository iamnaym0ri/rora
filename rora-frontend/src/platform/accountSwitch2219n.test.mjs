// Release 2.2.19n (owner, 20 Nov: N9–N15): the account switcher's new client logic. Pure functions, plus the source
// wiring the pages owe them.
// Run: node --test src/platform/accountSwitch2219n.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ADD_ACCOUNT_FLOW_KEY,
  deviceLinkMessage,
  endsAddAccountFlow,
  forgetAddAccountFlow,
  isAddAccountLocation,
  isAddingAccount,
  LOGOUT_SWITCH_BODY,
  readAccountsListing,
  readAccountUnread,
  readAddAccountFlow,
  readLogoutOutcome,
  rememberAddAccountFlow,
  rememberDeviceLinkNotice,
  startAddAccount,
  takeDeviceLinkNotice,
  withAddAccount,
} from "./accountSwitch.js";
import {
  accountRowLabel,
  badgeCount,
  newMessagesLabel,
  newNotificationsLabel,
  newSinceBaseline,
  openingBaselines,
  otherAccountsUnread,
  readSeenCounts,
  rowUnread,
  seenAfterClose,
  sheetRowUnread,
  UNREAD_SEEN_KEY,
  writeSeenCounts,
} from "./accountUnread.js";
import { withNextQuery } from "../main/utils/authNext.js";

const src = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const memoryStorage = () => {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
    has: (key) => values.has(key),
  };
};
const me = { id: 41, username: "nova" };
const nova = (notifications = 0, messages = 0) => ({ accountKey: "k_nova", username: "nova", current: true, unread: { notifications, messages } });
const rhea = (notifications = 0, messages = 0) => ({ accountKey: "k_rhea", username: "rhea", current: false, unread: { notifications, messages } });

// A browser-like window, so withNextQuery keeps `next` as it does in the app.
function withWindow(run) {
  const previous = globalThis.window;
  globalThis.window = { location: { protocol: "https:", hostname: "rora.example", port: "", origin: "https://rora.example" } };
  try { return run(); } finally { globalThis.window = previous; }
}

// ─── N13: "+N New Notification(s)" and its baseline ──────────────────────────────────────────────────────────────

test("N13, the owner's walk-through: 3; close; one arrives: 4 and +1; another while open: 5 and +2; close, reopen: 5", () => {
  const storage = memoryStorage();
  const opts = { storage: () => storage };

  // The first opening ever: rhea has 3, and nothing reads as new.
  let seen = readSeenCounts(opts);
  assert.deepEqual(seen, {});
  let session = openingBaselines({}, [nova(9), rhea(3)], seen);
  assert.equal(newSinceBaseline(3, session.k_rhea), 0);
  writeSeenCounts(seenAfterClose(seen, [nova(9), rhea(3)]), opts); // closed

  // One arrives while the sheet is closed; reopened, it shows 4 and "+1 New Notification".
  seen = readSeenCounts(opts);
  session = openingBaselines({}, [nova(9), rhea(4)], seen);
  let fresh = newSinceBaseline(4, session.k_rhea);
  assert.equal(badgeCount(4), "4");
  assert.equal(newNotificationsLabel(fresh), "+1 New");

  // Another arrives while it is open: the baseline holds, so 5 and "+2 New Notifications".
  const unchanged = openingBaselines(session, [nova(9), rhea(5)], seen);
  assert.equal(unchanged, session, "an account keeps the baseline it got when the sheet opened");
  fresh = newSinceBaseline(5, unchanged.k_rhea);
  assert.equal(badgeCount(5), "5");
  assert.equal(newNotificationsLabel(fresh), "+2 New");

  // Closed and reopened: 5 is the new default, so no "+N".
  writeSeenCounts(seenAfterClose(seen, [nova(9), rhea(5)]), opts);
  seen = readSeenCounts(opts);
  session = openingBaselines({}, [nova(9), rhea(5)], seen);
  assert.equal(newSinceBaseline(5, session.k_rhea), 0);
  assert.equal(newNotificationsLabel(newSinceBaseline(5, session.k_rhea)), "");
});

test("N13: read ones never make +N negative; an account first listed mid-opening starts at its count", () => {
  assert.equal(newSinceBaseline(2, 5), 0);
  const session = openingBaselines({ k_rhea: 3 }, [rhea(4), { accountKey: "k_mira", unread: { notifications: 6, messages: 0 } }], {});
  assert.deepEqual(session, { k_rhea: 3, k_mira: 6 });
  assert.equal(newSinceBaseline(6, session.k_mira), 0);
  // An account without counts (an API without them) gets no baseline and shows nothing.
  assert.deepEqual(openingBaselines({}, [{ accountKey: "k_old", unread: null }], {}), {});
});

test("N13: closing keeps the shown counts of the accounts still on the device; a list without counts keeps the old ones", () => {
  assert.deepEqual(seenAfterClose({ k_gone: 7 }, [nova(1), rhea(4)]), { k_nova: 1, k_rhea: 4 });
  assert.deepEqual(seenAfterClose({ k_rhea: 2 }, [{ accountKey: "k_rhea", unread: null }]), { k_rhea: 2 });
  assert.deepEqual(seenAfterClose({ k_rhea: 2 }, null), { k_rhea: 2 });
});

test("N13: the kept baselines survive bad storage and odd values", () => {
  const storage = memoryStorage();
  const opts = { storage: () => storage };
  storage.setItem(UNREAD_SEEN_KEY, "not json");
  assert.deepEqual(readSeenCounts(opts), {});
  storage.setItem(UNREAD_SEEN_KEY, JSON.stringify({ v: 1, seen: { k_rhea: "4", "bad key!": 3, k_nova: -2 } }));
  assert.deepEqual(readSeenCounts(opts), { k_rhea: 4, k_nova: 0 });
  storage.setItem(UNREAD_SEEN_KEY, JSON.stringify({ v: 2, seen: { k_rhea: 4 } }));
  assert.deepEqual(readSeenCounts(opts), {});
  const throwing = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
  assert.deepEqual(readSeenCounts({ storage: () => throwing }), {});
  assert.doesNotThrow(() => writeSeenCounts({ k_rhea: 1 }, { storage: () => throwing }));
  assert.deepEqual(readSeenCounts({ storage: () => undefined }), {});
});

// ─── N13/N14: the words ──────────────────────────────────────────────────────────────────────────────────────────

test("N14 and N13: singular and plural", () => {
  assert.equal(newMessagesLabel(1), "New Message");
  assert.equal(newMessagesLabel(3), "3 New Messages");
  assert.equal(newMessagesLabel(0), "");
  assert.equal(newMessagesLabel("x"), "");
  assert.equal(newNotificationsLabel(1), "+1 New"); // 2.2.19n addendum: "+(n) New"
  assert.equal(newNotificationsLabel(2), "+2 New");
  assert.equal(newNotificationsLabel(0), "");
  assert.equal(badgeCount(99), "99");
  assert.equal(badgeCount(120), "99+");
});

test("list 04 item 1: the signed-in account's row shows its own inbox total (99+ cap, nothing at 0, no messages line)", () => {
  assert.deepEqual(sheetRowUnread(nova(4, 2), { ownInbox: 7 }), { notifications: 7, messages: 0 }, "the app's inbox, not the list's counts");
  assert.deepEqual(sheetRowUnread(nova(4, 2)), { notifications: 0, messages: 0 }, "no badge at 0");
  assert.deepEqual(sheetRowUnread(nova(), { ownInbox: "x" }), { notifications: 0, messages: 0 });
  assert.equal(badgeCount(sheetRowUnread(nova(), { ownInbox: 140 }).notifications), "99+", "the other rows' cap");
  assert.deepEqual(sheetRowUnread(rhea(4, 2), { ownInbox: 7 }), { notifications: 4, messages: 2 }, "other rows don't change");
  assert.equal(accountRowLabel(nova(4, 1), { ownInbox: 3, fresh: 2 }), "@nova, current account, 3 unread notifications", "never +N since the last look");
  assert.equal(otherAccountsUnread([nova(), rhea()]), false, "the title's dot still looks at other accounts only");
});

test("a row speaks its handle and its counts; the signed-in account's row shows none from the device list", () => {
  assert.deepEqual(rowUnread(nova(4, 2)), { notifications: 0, messages: 0 }, "the current account's own badges are in the app");
  assert.deepEqual(rowUnread(rhea(4, 2)), { notifications: 4, messages: 2 });
  assert.deepEqual(rowUnread({ ...rhea(), unread: null }), { notifications: 0, messages: 0 });
  assert.equal(accountRowLabel(rhea(4, 1), { fresh: 1 }), "@rhea, 4 unread notifications, 1 new since you last looked, New Message");
  assert.equal(accountRowLabel(nova(4, 1)), "@nova, current account");
  assert.equal(accountRowLabel({ username: "mira", signInRequired: true }), "@mira, sign in again");
});

// ─── N12: the title's red dot ────────────────────────────────────────────────────────────────────────────────────

test("N12: the title's dot means ANOTHER account has unread notifications or messages", () => {
  assert.equal(otherAccountsUnread([nova(5, 5)]), false, "the signed-in account never lights it");
  assert.equal(otherAccountsUnread([nova(), rhea(0, 0)]), false);
  assert.equal(otherAccountsUnread([nova(), rhea(1, 0)]), true);
  assert.equal(otherAccountsUnread([nova(), rhea(0, 2)]), true);
  assert.equal(otherAccountsUnread([nova(), { ...rhea(), unread: null }]), false, "no counts from the server: no dot");
  assert.equal(otherAccountsUnread(null), false);
});

test("the list's counts are read in one place: missing is nothing, odd values are 0", () => {
  assert.equal(readAccountUnread({}), null);
  assert.equal(readAccountUnread({ unread: {} }), null);
  assert.deepEqual(readAccountUnread({ unread: { notifications: 3 } }), { notifications: 3, messages: 0 });
  assert.deepEqual(readAccountUnread({ unread: { notifications: -1, messages: "2" } }), { notifications: 0, messages: 2 });
  const listing = readAccountsListing({ cap: 5, accounts: [
    { accountKey: "k_nova", username: "nova", active: true, unread: { notifications: 1, messages: 0 } },
    { accountKey: "k_rhea", username: "rhea", active: false },
  ] }, me);
  assert.deepEqual(listing.accounts.map((account) => account.unread), [{ notifications: 1, messages: 0 }, null]);
});

test("N9: the device's cap is the server's `full`; an account to sign in again does not hold a place", () => {
  const rows = (count, extra = []) => [
    ...Array.from({ length: count }, (_, index) => ({ accountKey: `k_${index}`, username: `u${index}`, active: index === 0 })),
    ...extra,
  ];
  assert.equal(readAccountsListing({ cap: 5, accounts: rows(4, [{ accountKey: "k_x", username: "x", signInRequired: true }]) }, me).full, false);
  assert.equal(readAccountsListing({ cap: 5, accounts: rows(5) }, me).full, true);
  assert.equal(readAccountsListing({ cap: 5, accounts: rows(2), full: true }, me).full, true, "the server's word wins");
});

// ─── N10: the way back through Log in ↔ Create account ↔ profile setup ───────────────────────────────────────────

test("N10: every hop between the sign-in screens keeps account=add (and next, error, token)", () => withWindow(() => {
  const keep = (path, next = "") => withAddAccount(withNextQuery(path, next), { adding: true });
  // The owner's route: Log in → Create account → Log in → (a provider) → profile setup.
  assert.equal(keep("/register"), "/register?account=add");
  assert.equal(keep("/login"), "/login?account=add");
  assert.equal(keep("/register/complete?token=t1&via=google"), "/register/complete?token=t1&via=google&account=add");
  assert.equal(keep("/register", "/s/post/42"), "/register?next=%2Fs%2Fpost%2F42&account=add");
  assert.equal(keep("/login?error=region_required", "/s/post/42"), "/login?error=region_required&next=%2Fs%2Fpost%2F42&account=add");
  assert.equal(keep("/register?error=country_not_available"), "/register?error=country_not_available&account=add");
  for (const path of ["/register", "/login", "/register/complete?token=t1&via=google"]) {
    const hop = keep(path);
    const [pathname, search] = hop.split("?");
    assert.equal(isAddAccountLocation({ pathname, search: `?${search}` }), true, hop);
  }
  // Signing an account in again: Log in keeps whose account it is.
  assert.equal(withAddAccount("/login", { adding: true, identifier: "@rhea" }), "/login?account=add&identifier=rhea");
  assert.equal(withAddAccount("/register", { adding: true, identifier: "rhea" }), "/register?account=add");
  // Not adding an account, or not a sign-in screen: untouched.
  assert.equal(withAddAccount("/login?next=%2Fapp", { adding: false }), "/login?next=%2Fapp");
  assert.equal(withAddAccount("/forgot-password", { adding: true }), "/forgot-password");
  assert.equal(withAddAccount("https://evil.example/login", { adding: true }), "https://evil.example/login");
  assert.equal(withAddAccount("//evil.example/login", { adding: true }), "//evil.example/login");
}));

test("N10: profile setup shows the way back too; other pages never do", () => {
  assert.equal(isAddAccountLocation({ pathname: "/register/complete", search: "?token=t&account=add" }), true);
  assert.equal(isAddAccountLocation({ pathname: "/register/complete", search: "?token=t" }), false);
  assert.equal(isAddAccountLocation({ pathname: "/app", search: "?account=add" }), false);
  assert.equal(endsAddAccountFlow("/login"), false);
  assert.equal(endsAddAccountFlow("/register/complete"), false);
  assert.equal(endsAddAccountFlow("/forgot-password"), false, "a detour the flow comes back from");
  assert.equal(endsAddAccountFlow("/terms"), false, "a legal page opened from Create account");
  assert.equal(endsAddAccountFlow("/app"), true, "the new account signed in");
  assert.equal(endsAddAccountFlow("/profile/nova"), true);
});

test("N10: the tab remembers where the flow began, for the account that began it", () => {
  let clock = 1_000_000;
  const storage = memoryStorage();
  const opts = { storage: () => storage, now: () => clock };
  const visits = [];
  const started = startAddAccount("login", { navigate: (path) => visits.push(path), account: me.id, origin: "/profile/nova?tab=verses", ...opts });
  assert.equal(started.path, "/login?account=add");
  assert.deepEqual(visits, ["/login?account=add"]);
  // 2.2.19n addendum: the record also keeps the origin's history index (none outside a browser).
  assert.deepEqual(readAddAccountFlow(me, opts), { origin: "/profile/nova?tab=verses", originIdx: null });
  assert.equal(readAddAccountFlow({ id: 52 }, opts), null, "another account's flow is not this one's");
  assert.equal(readAddAccountFlow(null, opts), null);

  // Where a provider round trip or a gate's own link dropped the query, the flow still shows on the sign-in screens.
  assert.equal(isAddingAccount({ pathname: "/login", search: "?error=oauth_cancelled" }, me, opts), true);
  assert.equal(isAddingAccount({ pathname: "/register/complete", search: "?token=t" }, me, opts), true);
  assert.equal(isAddingAccount({ pathname: "/main/feed", search: "" }, me, opts), false);
  assert.equal(isAddingAccount({ pathname: "/login", search: "?account=add" }, null, opts), false, "only while signed in");

  forgetAddAccountFlow(opts);
  assert.equal(readAddAccountFlow(me, opts), null);
  assert.equal(isAddingAccount({ pathname: "/login", search: "" }, me, opts), false);
  assert.equal(isAddingAccount({ pathname: "/login", search: "?account=add" }, me, opts), true, "the query alone still says so");

  // Stale after an hour; an origin that is itself a sign-in screen, or off-site, is no way back.
  rememberAddAccountFlow({ origin: "/main/feed", account: me.id }, opts);
  clock += 60 * 60_000 + 1;
  assert.equal(readAddAccountFlow(me, opts), null);
  rememberAddAccountFlow({ origin: "/login?account=add", account: me.id }, opts);
  assert.deepEqual(readAddAccountFlow(me, opts), { origin: "", originIdx: null });
  rememberAddAccountFlow({ origin: "//evil.example/x", account: me.id }, opts);
  assert.deepEqual(readAddAccountFlow(me, opts), { origin: "", originIdx: null });
  // No account: nothing is kept.
  rememberAddAccountFlow({ origin: "/main/feed", account: "" }, opts);
  assert.equal(storage.has(ADD_ACCOUNT_FLOW_KEY), false);
});

// ─── N11: what a sign-in says about this device ──────────────────────────────────────────────────────────────────

test("N11: a sign-in this device could not add says so once, across the app's reload, while fresh", () => {
  let clock = 5_000_000;
  const storage = memoryStorage();
  const opts = { storage: () => storage, now: () => clock };
  assert.equal(deviceLinkMessage({ deviceLink: "full" }), "This phone already has 5 accounts");
  assert.equal(deviceLinkMessage({ deviceLink: "failed" }), "Couldn't add this account to this phone");
  assert.equal(deviceLinkMessage({ deviceLink: "full" }, { native: false }), "This device already has 5 accounts");
  assert.equal(deviceLinkMessage({ deviceLink: "linked" }), "");
  assert.equal(deviceLinkMessage({}), "");

  assert.equal(rememberDeviceLinkNotice({ user: { id: 9 }, deviceLink: "linked" }, opts), false);
  assert.equal(takeDeviceLinkNotice(opts), "");
  assert.equal(rememberDeviceLinkNotice({ user: { id: 9 }, deviceLink: "full" }, opts), true);
  assert.equal(takeDeviceLinkNotice(opts), "This phone already has 5 accounts");
  assert.equal(takeDeviceLinkNotice(opts), "", "once");
  rememberDeviceLinkNotice({ deviceLink: "failed" }, opts);
  clock += 2 * 60_000 + 1;
  assert.equal(takeDeviceLinkNotice(opts), "", "stale after two minutes");
  storage.setItem("rora.account-add.notice.v1", JSON.stringify({ v: 1, link: "<b>hi</b>", until: clock + 1000 }));
  assert.equal(takeDeviceLinkNotice(opts), "", "only the fixed sentences are ever said");
});

// ─── N15: Log out with another account on the device ─────────────────────────────────────────────────────────────

test("N15: the logout answer is read in one place; an API that ignores the flag reads as no switch", () => {
  assert.deepEqual(LOGOUT_SWITCH_BODY, { switchToNext: true });
  assert.deepEqual(readLogoutOutcome({ ok: true, switched: true, account: { accountKey: "k_rhea", username: "@rhea" } }),
    { switched: true, account: { accountKey: "k_rhea", username: "rhea" }, user: null });
  assert.deepEqual(readLogoutOutcome({ ok: true, switched: true, account: { accountKey: "k_rhea", username: "rhea" }, user: { id: 52, username: "rhea" } }).user,
    { id: 52, username: "rhea" });
  assert.deepEqual(readLogoutOutcome({ ok: true, switched: false }), { switched: false, account: null, user: null });
  assert.deepEqual(readLogoutOutcome({ ok: true }), { switched: false, account: null, user: null }, "an API from before S2");
  assert.deepEqual(readLogoutOutcome(undefined), { switched: false, account: null, user: null });
  assert.equal(readLogoutOutcome({ switched: "true" }).switched, false);
});

test("N15: Settings asks for the switch; a switch is adopted as a switch is, and only no switch goes to Log in", () => {
  const settings = src("../main/settings/SettingsPage.jsx");
  assert.match(settings, /const outcome = await logout\(\{ switchToNext: true \}\);\n\s*if \(outcome\?\.switched\) return;\n\s*navigate\("\/login", \{ replace: true \}\);/);
  const auth = src("../Auth.jsx");
  assert.match(auth, /axios\.post\("\/rora\/main\/logout", switchToNext \? \{ \.\.\.LOGOUT_SWITCH_BODY \} : \{\}, \{ withCredentials: true \}\)/);
  assert.match(auth, /const outcome = switchToNext \? readLogoutOutcome\(result\?\.data\) : null;/);
  assert.match(auth, /setAuthedUser\(next, "account-switch"\);\n\s*if \(!isNativeTrial\(\)\) window\.location\.replace\("\/app"\);/);
  // Every other caller (the legal and recovery exits, a restricted account's Sign out) signs out as before.
  assert.match(auth, /const switchToNext = options\?\.switchToNext === true;/);
  // The owner's rule stands: no Log out in the phone menu or the account sheet.
  assert.doesNotMatch(src("../main/components/AccountSwitchSheet.jsx"), /logout|Log out|signOut/i);
});

// ─── The wiring the pages owe these helpers ──────────────────────────────────────────────────────────────────────

test("N10/N11: Log in keeps the flow on every link and adds the account through a provider", () => {
  const login = src("../pages/Login.jsx");
  assert.match(login, /const addingAccount = isAddingAccount\(location, user\);/);
  assert.match(login, /const cleanIntent = addingAccount && askedIntent === "login" \? "add_account" : askedIntent;/);
  // No link to another sign-in screen bypasses the flow: the only bare withNextQuery is inside flowPath itself.
  assert.deepEqual(login.match(/withNextQuery\(/g).length, 1);
  assert.match(login, /const flowPath = \(path\) => withAddAccount\(withNextQuery\(path, nextPath\), \{/);
  for (const page of ["../pages/Register.jsx", "../pages/RegisterComplete.jsx"]) {
    const text = src(page);
    assert.match(text, /const addingAccount = isAddingAccount\(location, user\);/, page);
    assert.doesNotMatch(text, /(?:to|navigate)\(?=?\{?withNextQuery\("\/(?:login|register)", nextPath\)/, page);
    assert.match(text, /rememberDeviceLinkNotice\(response\.data\);\n\s*setAuthedUser\(/, page);
    assert.match(text, /loginTo=\{loginPath\}/, page);
  }
  assert.match(src("../pages/auth/SignupGate.jsx"), /<Link to=\{loginTo \|\| withNextQuery\('\/login', nextPath\)\}/);
});

// The add-account Log in keeps the current account signed in, so a sign-in that must confirm its state used to be
// abandoned at once: "an account is signed in" read as "the sign-in finished" (verified in a browser harness).
test("N11: a state step in an add-account sign-in waits for the new account, not the one already signed in", () => {
  const login = src("../pages/Login.jsx");
  assert.match(login, /regionStartAccount\.current = regionStep === 'region_required' \? signedInAccount\.current : "";/);
  assert.match(login, /if \(regionStep === 'region_required' && user\?\.id && String\(user\.id\) !== regionStartAccount\.current\) navigate\(nextPath \|\| '\/app', \{ replace: true \}\);/);
});

// 2.2.19n addendum (owner, 20 Nov): the way back is now one screen at a time (Create account › Log in › the origin),
// by the arrow, a swipe to the right or Back; without a usable history index it still lands on the origin directly.
test("N10: the way back steps through the flow to where it began, and leaving the screens ends the flow", () => {
  const host = src("./AccountSwitchHost.jsx");
  // #2744: the host's way back also covers Forgot password reached from the flow (authBackLoop2744.test.mjs).
  assert.match(host, /const addingAccount = inAddAccountFlow\(location, user\);/);
  assert.match(host, /const step = addAccountBackStep\(\{ flow: readAddAccountFlow\(userRef\.current\), historyIdx: currentHistoryIdx\(\) \}\);/);
  assert.match(host, /if \(step\.kind === "history"\) \{ navigate\(-1\); return; \}\n\s*forgetAddAccountFlow\(\);\n\s*navigate\(step\.path, \{ replace: true \}\);/);
  assert.match(host, /onClick=\{\(\) => stepBack\(\)\}/, "the arrow takes the same step as the swipe");
  assert.match(host, /if \(endsAddAccountFlow\(location\.pathname\)\) forgetAddAccountFlow\(\);/);
  const sheet = src("../main/components/AccountSwitchSheet.jsx");
  assert.match(sheet, /startAddAccount\("login", \{ navigate, account: user\?\.id \}\);/);
  assert.match(sheet, /startAddAccount\("login", \{ navigate, identifier: account\.username, account: user\?\.id \}\);/);
});
