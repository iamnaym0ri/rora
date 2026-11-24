// #2744 (owner, 24 Nov 2026): "when I keep clicking or swiping back it just alternates between the forgot password page
// and main login". Forgot password's "Back to log in" pushed a new Log in on top of it, so any one step back from that
// Log in (Back, the swipe, the arrow) landed on Forgot password again, whose only way out (no arrow, no swipe, an
// iPhone has no Back key) was that link. Now every link between the sign-in screens steps back to the screen it was
// opened from (stepBackTo), and Forgot password reached from the add-account flow keeps the flow's way back.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { addAccountBackStep, cameFrom, fromScreen, stepBackTo } from "./addAccountGestures.js";
import { inAddAccountFlow, readAddAccountFlow, rememberAddAccountFlow } from "./accountSwitch.js";

const src = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

function memoryStorage() {
  const map = new Map();
  const store = { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
  return () => store;
}

// A router history: entries with their location state, the current index, a push that drops forward entries.
function history(start) {
  const h = { entries: [{ path: start, state: null }], idx: 0 };
  h.at = () => h.entries[h.idx];
  h.push = (path, state = null) => { h.entries = h.entries.slice(0, h.idx + 1); h.entries.push({ path, state }); h.idx += 1; };
  h.navigate = (to, options = {}) => {
    if (to === -1) { if (h.idx > 0) h.idx -= 1; return; }
    if (options.replace) { h.entries[h.idx] = { path: to, state: options.state ?? null }; return; }
    h.push(to, options.state ?? null);
  };
  h.back = () => h.navigate(-1);
  return h;
}

// A link on screen `from` to `target` (path `to`): fixed = stepBackTo, else the link's own push with fromScreen(from).
function follow(h, { from, target, to, fixed }) {
  const event = { prevented: false, preventDefault() { this.prevented = true; } };
  if (fixed && stepBackTo(event, h.at().state, target, h.navigate)) return;
  h.push(to, fixed ? fromScreen(from) : null);
}

test("the owner's loop: before, Back alternated between Log in and Forgot password; now it walks out", () => {
  // Before: profile › Log in › Forgot password, then "Back to log in" pushed another Log in.
  const before = history("/profile/me");
  before.push("/login?account=add");
  before.push("/forgot-password");
  follow(before, { from: "forgot", target: "login", to: "/login", fixed: false });
  before.back();
  assert.equal(before.at().path, "/forgot-password", "Back from that Log in came to Forgot password again");
  follow(before, { from: "forgot", target: "login", to: "/login", fixed: false });
  before.back();
  assert.equal(before.at().path, "/forgot-password", "…and again, as often as the link was the way out");

  // After: the same taps step back, so Back from Log in leaves the flow.
  const after = history("/profile/me");
  after.push("/login?account=add");
  follow(after, { from: "login", target: "forgot", to: "/forgot-password", fixed: true });
  assert.equal(after.at().path, "/forgot-password");
  follow(after, { from: "forgot", target: "login", to: "/login?account=add", fixed: true });
  assert.deepEqual([after.at().path, after.idx], ["/login?account=add", 1], "the same Log in, no new entry");
  after.back();
  assert.equal(after.at().path, "/profile/me", "Back from Log in returns to where the flow began");
});

test("signed out: Log in › Forgot password › Back to log in › Back leaves the history (Android minimizes at 0)", () => {
  const h = history("/login");
  follow(h, { from: "login", target: "forgot", to: "/forgot-password", fixed: true });
  follow(h, { from: "forgot", target: "login", to: "/login", fixed: true });
  assert.deepEqual([h.at().path, h.idx], ["/login", 0], "back at the start: historyBackAction minimizes Rora");
});

test("Forgot password opened first (a link, a deep link): Log in's own 'Forgot password?' steps back to it", () => {
  const h = history("/forgot-password");
  follow(h, { from: "forgot", target: "login", to: "/login", fixed: true });
  assert.deepEqual(h.at(), { path: "/login", state: fromScreen("forgot") });
  follow(h, { from: "login", target: "forgot", to: "/forgot-password", fixed: true });
  assert.deepEqual([h.at().path, h.idx], ["/forgot-password", 0]);
});

test("Create account and Log in, signed out: hopping between them never piles up", () => {
  const h = history("/login");
  for (let i = 0; i < 3; i += 1) {
    follow(h, { from: "login", target: "register", to: "/register", fixed: true });
    follow(h, { from: "register", target: "login", to: "/login", fixed: true });
  }
  assert.deepEqual([h.at().path, h.idx, h.entries.length], ["/login", 0, 2]);
  const appeal = history("/login");
  follow(appeal, { from: "login", target: "appeal", to: "/appeal", fixed: true });
  follow(appeal, { from: "appeal", target: "login", to: "/login", fixed: true });
  assert.deepEqual([appeal.at().path, appeal.idx], ["/login", 0], "the appeal page returns the same way");
});

test("stepBackTo steps back only to the screen this one was opened from", () => {
  const went = [];
  const event = { prevented: false, preventDefault() { this.prevented = true; } };
  assert.equal(stepBackTo(event, fromScreen("login"), "login", (to) => went.push(to)), true);
  assert.deepEqual([went, event.prevented], [[-1], true]);
  const other = { prevented: false, preventDefault() { this.prevented = true; } };
  assert.equal(stepBackTo(other, fromScreen("register"), "login", (to) => went.push(to)), false);
  assert.equal(stepBackTo(other, null, "login", (to) => went.push(to)), false);
  assert.deepEqual([went, other.prevented], [[-1], false], "otherwise the link opens its screen as before");
  assert.equal(cameFrom(fromScreen("forgot"), "forgot"), true);
});

test("Forgot password reached from the add-account flow keeps the flow's way back (arrow, swipe), one step at a time", () => {
  const storage = memoryStorage();
  const now = () => 5_000_000;
  const me = { id: 28 };
  const opts = { storage, now };
  assert.equal(inAddAccountFlow({ pathname: "/forgot-password", search: "" }, me, opts), false, "no flow, no arrow");
  rememberAddAccountFlow({ origin: "/profile/me", account: "28", originIdx: 13 }, opts);
  assert.equal(inAddAccountFlow({ pathname: "/forgot-password", search: "" }, me, opts), true);
  assert.equal(inAddAccountFlow({ pathname: "/login", search: "?account=add" }, me, opts), true);
  assert.equal(inAddAccountFlow({ pathname: "/appeal", search: "" }, me, opts), false, "the appeal page has its own layout");
  assert.equal(inAddAccountFlow({ pathname: "/main/feed", search: "" }, me, opts), false);
  assert.equal(inAddAccountFlow({ pathname: "/forgot-password", search: "" }, null, opts), false, "signed out: Back key only");
  assert.equal(inAddAccountFlow({ pathname: "/forgot-password", search: "" }, { id: 30 }, opts), false, "another account's flow");
  // Profile (13) › Log in (14) › Forgot password (15): the arrow or a swipe there is one step, to Log in.
  const flow = readAddAccountFlow(me, opts);
  assert.deepEqual(addAccountBackStep({ flow, historyIdx: 15 }), { kind: "history", lands: "screen" });
  assert.deepEqual(addAccountBackStep({ flow, historyIdx: 14 }), { kind: "history", lands: "origin" });
});

// ─── The wiring ─────────────────────────────────────────────────────────────────────────────────────────────────────
test("every link between the sign-in screens carries where it came from and steps back to it", () => {
  const forgot = src("../pages/ForgotPassword.jsx");
  assert.match(forgot, /const loginPath = withAddAccount\("\/login", \{ adding: inAddAccountFlow\(location, user\) \}\);/);
  assert.match(forgot, /to=\{loginPath\}\n\s*state=\{fromScreen\("forgot"\)\}\n\s*className="auth-entry-link"\n\s*onClick=\{\(event\) => \{ stepBackTo\(event, location\.state, "login", navigate\); \}\}/);
  assert.doesNotMatch(forgot, /<Link to="\/login"/, "no bare push back to Log in");

  const login = src("../pages/Login.jsx");
  const forgotLinks = login.match(/to="\/forgot-password"\n\s*state=\{fromScreen\("login"\)\}\n\s*className="[^"]+"\n\s*onClick=\{\(event\) => \{ stepBackTo\(event, location\.state, "forgot", navigate\); \}\}/g);
  assert.equal(forgotLinks?.length, 2, "'Forgot password?' and 'Set a password instead'");
  assert.doesNotMatch(login, /<Link to="\/forgot-password"/);
  assert.match(login, /to="\/appeal"\n\s*state=\{fromScreen\("login"\)\}\n\s*className="auth-entry-appeal-link"\n\s*onClick=\{\(event\) => \{ stepBackTo\(event, location\.state, "appeal", navigate\); \}\}/);
  assert.match(login, /if \(cameFrom\(location\.state, "register"\)\) navigate\(-1\);\n\s*else navigate\(flowPath\("\/register"\), \{ state: fromScreen\("login"\) \}\);/);
  assert.match(login, /`\), \{ state: fromScreen\("login"\) \}\)\}/, "Continue signup notes it came from Log in");

  const register = src("../pages/Register.jsx");
  assert.match(register, /const backToLogin = cameFrom\(location\.state, "login"\);/, "signed out too");
  assert.match(register, /else navigate\(loginPath, \{ state: fromScreen\("register"\) \}\);/);
  assert.match(register, /to=\{loginPath\}\n\s*state=\{fromScreen\("register"\)\}/);

  const complete = src("../pages/RegisterComplete.jsx");
  assert.match(complete, /state=\{fromScreen\("registerComplete"\)\}\n\s*onClick=\{\(event\) => \{ stepBackTo\(event, location\.state, "login", navigate\); \}\}/);

  const appeal = src("../pages/Appeal.jsx");
  assert.match(appeal, /const backToLogin = \(event\) => \{ stepBackTo\(event, location\.state, "login", navigate\); \};/);
  assert.equal(appeal.match(/<Link to="\/login" state=\{fromScreen\("appeal"\)\} onClick=\{backToLogin\}>/g)?.length, 2);

  assert.match(src("./AccountSwitchHost.jsx"), /const addingAccount = inAddAccountFlow\(location, user\);/);
});
