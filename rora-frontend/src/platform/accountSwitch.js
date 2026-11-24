// Release 2.2.19k (owner, 19 Nov: J0–J6): the account switcher's one client seam, on the server's contract
// (rora-coordinator/sweep/2219k-client-contract.md, S3 "Account switch"). Nothing here signs in, ends a session or
// decides legal, age or minor gates: the server rotates the session on a switch, and the switched-to account is adopted
// through Auth's own setAuthedUser, so every gate re-applies exactly as after a sign-in.
//
// Routes (mounted beside the other `/auth/*` routes, under /rora/main):
//   GET    /rora/main/auth/accounts            200 { ok, cap: 5, accounts: [{ accountKey, username, displayName, pfp,
//                                                   active, signInRequired }] }    accountKey is opaque, never a user id
//   POST   /rora/main/auth/accounts/switch     { accountKey } → 200 { ok, user } (the /me user; the session id rotates)
//          404 ACCOUNT_NOT_ON_DEVICE · 409 SIGN_IN_REQUIRED (sign in to it again) · 403 the gate's code · 429 RATE_LIMITED
//   DELETE /rora/main/auth/accounts/:accountKey  removes it from this device (the active one: a logout of it)
//   Adding an account is Rora's own Log in / Create account, without logging out first; a successful sign-in links it
//   and makes it active. An API without these routes (404/501) leaves today's one-account-per-device behaviour.
//
// Switching runs through the registered host (AccountSwitchHost, inside the call provider): a call in progress is
// confirmed with the person and left first, then the switched-to account is adopted, which closes realtime and reloads
// the account's scope (the native document reloads on an account change; the website reloads here).
//
// Release 2.2.19n (owner, 20 Nov: N9–N15; server brief 2219n S1–S3), read here and nowhere else:
//   the list's `unread: { notifications, messages }` per account and its `full` flag; `deviceLink: 'linked' | 'full'
//   | 'failed'` on sign-in and sign-up answers; `POST /rora/main/logout { switchToNext: true }` →
//   `{ ok, switched: true, account: { accountKey, username } }` or `{ ok, switched: false }`. A field the server does
//   not send shows nothing.
import { isInfoPath } from "../pages/legal/infoNavigation.js";

export const ACCOUNTS_PATH = "/rora/main/auth/accounts";
export const DEVICE_ACCOUNT_LIMIT = 5;
export const ADD_ACCOUNT_MODES = Object.freeze(["login", "signup"]);
export const ADD_ACCOUNT_QUERY = "account=add";

const SWITCH_FALLBACK = {
  ACCOUNT_NOT_ON_DEVICE: "That account isn't on this device anymore.",
  SIGN_IN_REQUIRED: "Sign in to that account again to switch to it.",
  RATE_LIMITED: "Too many switches. Try again in a minute.",
};

function handleOf(value) {
  return String(value || "").replace(/^@/, "").trim();
}

function statusOf(error) {
  return Number(error?.response?.status) || 0;
}

/** The device-account row for a signed-in user, before (or without) the server's list. */
export function deviceAccountFromUser(user, { current = true } = {}) {
  const id = String(user?.id ?? "").trim();
  if (!id) return null;
  return {
    id: `self:${id}`,
    accountKey: "",
    username: handleOf(user.username),
    displayName: String(user.name || user.displayName || "").trim(),
    pfp: String(user.pfp || user.profilePicture || "").trim(),
    current,
    signInRequired: false,
  };
}

/** What the sheet shows before the server answers, and while the device can hold only one account. */
export function singleAccountListing(currentUser, { multiAccount = false } = {}) {
  const current = deviceAccountFromUser(currentUser);
  return { accounts: current ? [current] : [], multiAccount, limit: DEVICE_ACCOUNT_LIMIT, full: false };
}

function unreadCount(value) {
  const count = Math.floor(Number(value));
  return Number.isFinite(count) && count > 0 ? count : 0;
}

/**
 * An account's unread counts as the list carries them (S1: `unread: { notifications, messages }`): `notifications`
 * is its unread inbox activity without DMs, `messages` its unread messages. null when the server sent none.
 */
export function readAccountUnread(row) {
  const unread = row?.unread;
  if (!unread || typeof unread !== "object") return null;
  if (unread.notifications == null && unread.messages == null) return null;
  return { notifications: unreadCount(unread.notifications), messages: unreadCount(unread.messages) };
}

/** The server's list as the sheet reads it. The signed-in account is always listed, and marked current. */
export function readAccountsListing(data, currentUser = null) {
  const rows = Array.isArray(data?.accounts) ? data.accounts : [];
  const accounts = rows
    .map((row) => {
      const accountKey = String(row?.accountKey ?? "").trim();
      if (!accountKey) return null;
      return {
        id: accountKey,
        accountKey,
        username: handleOf(row.username),
        displayName: String(row.displayName || "").trim(),
        pfp: String(row.pfp || "").trim(),
        current: row.active === true,
        signInRequired: row.signInRequired === true,
        unread: readAccountUnread(row),
      };
    })
    .filter(Boolean);
  if (!accounts.some((account) => account.current)) {
    const self = deviceAccountFromUser(currentUser);
    if (self) accounts.unshift(self);
  }
  const cap = Number(data?.cap);
  const limit = Number.isFinite(cap) && cap > 0 ? cap : DEVICE_ACCOUNT_LIMIT;
  // The server's `full` counts live links only: an account that needs signing in again does not hold a place.
  const live = accounts.filter((account) => !account.signInRequired).length;
  return { accounts, multiAccount: true, limit, full: data?.full === true || live >= limit };
}

/**
 * The accounts on this device. `request` is the app's axios instance. An API without the route (404/501) answers
 * with today's single account and `multiAccount: false`; any other failure keeps the signed-in account listed.
 */
export async function listDeviceAccounts({ currentUser = null, request = host?.request } = {}) {
  if (!request?.get) return singleAccountListing(currentUser);
  try {
    const { data } = await request.get(ACCOUNTS_PATH);
    return readAccountsListing(data, currentUser);
  } catch (error) {
    const status = statusOf(error);
    if (status === 404 || status === 501) return singleAccountListing(currentUser);
    return { ...singleAccountListing(currentUser, { multiAccount: true }), loadFailed: true };
  }
}

/** A refused switch in plain words: the server's own `userMessage` first. */
export function switchFailure(error, username = "") {
  const status = statusOf(error);
  const data = error?.response?.data || {};
  const code = String(data.code || "");
  const said = String(data.userMessage || "").trim();
  if ((status === 404 && !code) || status === 501) {
    return { ok: false, reason: "unavailable", code: "", userMessage: "Switching accounts isn't available yet." };
  }
  if (code === "SIGN_IN_REQUIRED" || status === 409) {
    const who = handleOf(username);
    return {
      ok: false, reason: "sign_in_required", code: code || "SIGN_IN_REQUIRED", signInRequired: true,
      userMessage: said || (who ? `Sign in to @${who} again to switch to it.` : SWITCH_FALLBACK.SIGN_IN_REQUIRED),
    };
  }
  if (!status) {
    return { ok: false, reason: "network", code: "", userMessage: "Couldn't switch accounts. Check your connection and try again." };
  }
  return {
    ok: false,
    reason: status === 429 ? "rate_limited" : status === 403 ? "refused" : status === 404 ? "not_on_device" : "failed",
    code,
    userMessage: said || SWITCH_FALLBACK[code] || (status === 429 ? SWITCH_FALLBACK.RATE_LIMITED : "Couldn't switch accounts. Try again."),
  };
}

// ─── The host: the one place a switch runs ──────────────────────────────────────────────────────────────────────
// AccountSwitchHost registers `{ request, adopt(user), inCall(), confirmLeaveCall(username), leaveCall() }`.

let host = null;

export function registerAccountSwitchHost(next) {
  host = next || null;
  return () => { if (host === next) host = null; };
}

/**
 * Switches this device to another of its accounts. Resolves `{ ok: true, switched, user }` or
 * `{ ok: false, reason, code, userMessage, signInRequired? }`; it never throws. Options override the host's parts.
 */
export async function switchAccount(accountKey, options = {}) {
  const parts = { ...(host || {}), ...options };
  const target = String(accountKey ?? "").trim();
  if (!target) return { ok: false, reason: "unavailable", code: "", userMessage: "Switching accounts isn't available yet." };
  if (!parts.request?.post) return { ok: false, reason: "unavailable", code: "", userMessage: "Switching accounts isn't available yet." };

  // A call in progress is left before switching, once the person says so (S3: "The client confirms with the person").
  if (parts.inCall?.()) {
    const proceed = await parts.confirmLeaveCall?.(handleOf(options.username));
    if (!proceed) return { ok: false, reason: "cancelled", code: "", userMessage: "" };
    try { await parts.leaveCall?.(); } catch { /* the switch ends the old session's call either way */ }
  }

  let user;
  try {
    const { data } = await parts.request.post(`${ACCOUNTS_PATH}/switch`, { accountKey: target });
    user = data?.user;
  } catch (error) {
    return switchFailure(error, options.username);
  }
  if (!user || typeof user !== "object" || user.id == null) {
    return { ok: false, reason: "failed", code: "", userMessage: "Couldn't switch accounts. Try again." };
  }
  const previousId = String(options.currentUser?.id ?? "");
  parts.adopt?.(user);
  return { ok: true, switched: String(user.id) !== previousId, user };
}

export function addAccountPath(mode, { identifier = "" } = {}) {
  const path = `${mode === "signup" ? "/register" : "/login"}?${ADD_ACCOUNT_QUERY}`;
  const who = handleOf(identifier).slice(0, 64);
  return mode !== "signup" && who ? `${path}&identifier=${encodeURIComponent(who)}` : path;
}

// ─── Adding an account (N9–N11) ─────────────────────────────────────────────────────────────────────────────────
// The flow runs over Log in, Create account and profile setup. Every link between them keeps `account=add`, and this
// tab remembers where the flow began (sessionStorage, for the account that began it), so the back control returns
// there in one step and stays even where a provider round trip or an old link dropped the query.

export const ADD_ACCOUNT_FLOW_KEY = "rora.account-add.v1";
const ADD_ACCOUNT_FLOW_TTL = 60 * 60_000;
const ADD_ACCOUNT_SCREENS = /^\/(?:login|register|register\/complete)\/?$/i;
// Pages the flow passes through without ending: Forgot password and the legal pages its links open (they return).
const ADD_ACCOUNT_DETOURS = /^\/(?:forgot-password|appeal)\/?$/i;
const sessionStore = () => globalThis.sessionStorage;

/** Log in, Create account or profile setup: the screens that show the way back while adding an account. */
export function isAddAccountScreen(pathname) {
  return ADD_ACCOUNT_SCREENS.test(String(pathname || ""));
}

/** Reaching any page but those screens and their detours ends the flow (signed in to the new account, or left). */
export function endsAddAccountFlow(pathname) {
  const path = String(pathname || "");
  return !isAddAccountScreen(path) && !ADD_ACCOUNT_DETOURS.test(path) && !isInfoPath(path);
}

function flowOrigin(value) {
  const path = String(value || "").trim();
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\") || path.length > 512) return "";
  return endsAddAccountFlow(path.split(/[?#]/)[0]) ? path : "";
}

function currentClientPath() {
  const where = globalThis.location;
  return where ? `${where.pathname || ""}${where.search || ""}${where.hash || ""}` : "";
}

/** A router history index (react-router's `history.state.idx`): a whole number, or null. */
export function historyIndex(value) {
  const n = typeof value === "number" ? value : Number.NaN;
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

/**
 * Remembers, for this tab, where the signed-in `account` began adding an account. Without an account, forgets.
 * 2.2.19n addendum (owner, 20 Nov: "swipe back to go back to login page once more then one more swipe back will bring
 * u back to the profile page"): `originIdx` is that page's place in the router history, so going back walks the
 * screens one at a time and the last step lands on the page the flow began on.
 */
export function rememberAddAccountFlow({ origin = "", account = "", originIdx = null } = {}, { storage = sessionStore, now = Date.now } = {}) {
  const who = String(account ?? "").trim();
  try {
    if (!who) { storage()?.removeItem(ADD_ACCOUNT_FLOW_KEY); return; }
    storage()?.setItem(ADD_ACCOUNT_FLOW_KEY, JSON.stringify({
      v: 1, origin: flowOrigin(origin), account: who, at: now(), originIdx: historyIndex(originIdx),
    }));
  } catch { /* the query still carries the flow; the way back falls back to the profile */ }
}

/** The flow this tab began for `user` (`{ origin }`, origin "" when unknown), or null. */
export function readAddAccountFlow(user, { storage = sessionStore, now = Date.now } = {}) {
  const who = String(user?.id ?? "").trim();
  if (!who) return null;
  let row = null;
  try { row = JSON.parse(storage()?.getItem(ADD_ACCOUNT_FLOW_KEY) || "null"); } catch { return null; }
  if (row?.v !== 1 || String(row.account) !== who) return null;
  const at = Number(row.at);
  if (!Number.isFinite(at) || at > now() || now() - at > ADD_ACCOUNT_FLOW_TTL) return null;
  return { origin: flowOrigin(row.origin), originIdx: historyIndex(row.originIdx) };
}

export function forgetAddAccountFlow({ storage = sessionStore } = {}) {
  try { storage()?.removeItem(ADD_ACCOUNT_FLOW_KEY); } catch { /* nothing kept */ }
}

/**
 * Opens Rora's own Log in (`login`) or Create account (`signup`) screen without signing anyone out. `identifier`
 * starts Log in at that account (an account whose link on this device needs a fresh sign-in). `account` (the signed-in
 * user's id) has this tab remember where the flow began (`origin`, by default the current page) for the way back.
 */
export function startAddAccount(mode, { navigate = null, identifier = "", account = "", origin, originIdx, storage, now } = {}) {
  const resolved = ADD_ACCOUNT_MODES.includes(mode) ? mode : "login";
  const path = addAccountPath(resolved, { identifier });
  rememberAddAccountFlow({
    origin: origin ?? currentClientPath(),
    account,
    originIdx: originIdx === undefined ? globalThis.history?.state?.idx : originIdx,
  }, { storage, now });
  navigate?.(path);
  return { mode: resolved, path };
}

/** The username Log in starts from when it was opened to sign an account on this device in again, else "". */
export function addAccountIdentifier(search) {
  const params = new URLSearchParams(search || "");
  if (params.get("account") !== "add") return "";
  return handleOf(params.get("identifier")).slice(0, 64);
}

/** True on Log in / Create account / profile setup opened to add an account (`?account=add`). */
export function isAddAccountLocation(location) {
  if (!isAddAccountScreen(location?.pathname)) return false;
  return new URLSearchParams(location?.search || "").get("account") === "add";
}

/**
 * Whether these screens are adding an account to the signed-in `user`: the query says so, or this tab began the flow
 * for that account (a provider round trip or a sign-in gate's own link can drop the query).
 */
export function isAddingAccount(location, user, options) {
  if (!user?.id || !isAddAccountScreen(location?.pathname)) return false;
  return isAddAccountLocation(location) || Boolean(readAddAccountFlow(user, options));
}

// #2744 (owner, 24 Nov): Forgot password, opened from the flow's Log in, had no way back of its own on an iPhone (no
// Back key; the arrow and the swipe were Log in's), so its "Back to log in" link was the only way out.
const ADD_ACCOUNT_BACK_DETOURS = /^\/forgot-password\/?$/i;

/**
 * Where the flow's way back (the arrow, the swipe to the right, the screens' slide) shows: its screens while adding an
 * account (`isAddingAccount`), and Forgot password while this tab's flow for the signed-in `user` is remembered.
 */
export function inAddAccountFlow(location, user, options) {
  if (isAddingAccount(location, user, options)) return true;
  if (!user?.id || !ADD_ACCOUNT_BACK_DETOURS.test(String(location?.pathname || ""))) return false;
  return Boolean(readAddAccountFlow(user, options));
}

/**
 * A link between Log in, Create account and profile setup that keeps the add-account flow: `account=add`, and on
 * Log in the account being signed in again (`identifier`). `path` keeps its own query (`next`, `error`, `token`…).
 * Any other path, or no flow, is returned as it is.
 */
export function withAddAccount(path, { adding = false, identifier = "" } = {}) {
  const raw = String(path ?? "");
  if (!adding || !raw.startsWith("/") || raw.startsWith("//")) return raw;
  let url;
  try { url = new URL(raw, "https://rora.invalid"); } catch { return raw; }
  if (!isAddAccountScreen(url.pathname)) return raw;
  url.searchParams.set("account", "add");
  const who = handleOf(identifier).slice(0, 64);
  if (who && /^\/login\/?$/i.test(url.pathname)) url.searchParams.set("identifier", who);
  return `${url.pathname}${url.search}${url.hash}`;
}

// ─── What a sign-in or sign-up answer says about this device (N11; S3 `deviceLink`) ──────────────────────────────
// A sign-in that could not add its account to the device still signs in, so the sentence is said once the signed-in
// account shows: the phone app's document reloads for a new account, so it waits in this tab for two minutes.

export const DEVICE_LINK_NOTICE_KEY = "rora.account-add.notice.v1";
const DEVICE_LINK_NOTICE_TTL = 2 * 60_000;
const DEVICE_LINK_STOPS = Object.freeze(["full", "failed"]);

/** The sentence for an answer's `deviceLink` ("" when it linked, or said nothing). */
export function deviceLinkMessage(answer, { native = true } = {}) {
  const link = String(answer?.deviceLink || "");
  const where = native ? "phone" : "device";
  if (link === "full") return `This ${where} already has ${DEVICE_ACCOUNT_LIMIT} accounts`;
  if (link === "failed") return `Couldn't add this account to this ${where}`;
  return "";
}

/** Keeps an answer's device-link stop for the next look at the signed-in account. Answers whether there was one. */
export function rememberDeviceLinkNotice(answer, { storage = sessionStore, now = Date.now } = {}) {
  const link = String(answer?.deviceLink || "");
  if (!DEVICE_LINK_STOPS.includes(link)) return false;
  try {
    storage()?.setItem(DEVICE_LINK_NOTICE_KEY, JSON.stringify({ v: 1, link, until: now() + DEVICE_LINK_NOTICE_TTL }));
  } catch { /* the sign-in stands; only the sentence is lost */ }
  return true;
}

/** The kept sentence, once (it is removed when read), while fresh. */
export function takeDeviceLinkNotice({ storage = sessionStore, now = Date.now, native = true } = {}) {
  let row = null;
  try {
    const raw = storage()?.getItem(DEVICE_LINK_NOTICE_KEY);
    if (!raw) return "";
    storage()?.removeItem(DEVICE_LINK_NOTICE_KEY);
    row = JSON.parse(raw);
  } catch { return ""; }
  if (row?.v !== 1 || !Number.isFinite(row.until) || row.until <= now() || row.until > now() + DEVICE_LINK_NOTICE_TTL) return "";
  return DEVICE_LINK_STOPS.includes(row.link) ? deviceLinkMessage({ deviceLink: row.link }, { native }) : "";
}

// ─── Log out with another account on the device (N15; S2) ────────────────────────────────────────────────────────

export const LOGOUT_SWITCH_BODY = Object.freeze({ switchToNext: true });

/**
 * What `POST /rora/main/logout { switchToNext: true }` did: `{ switched: true, account, user }` when the server
 * signed this device in to its next account (`user` only if the answer carried one), else `{ switched: false }` (no
 * other live account, or an API that ignores the flag).
 */
export function readLogoutOutcome(data) {
  if (data?.switched !== true) return { switched: false, account: null, user: null };
  const accountKey = String(data?.account?.accountKey ?? "").trim();
  const username = handleOf(data?.account?.username);
  const user = data?.user && typeof data.user === "object" && data.user.id != null ? data.user : null;
  return { switched: true, account: accountKey || username ? { accountKey, username } : null, user };
}

/** Signs one account out of this device. `request` is the app's axios instance. */
export async function removeAccount(accountKey, { request = host?.request } = {}) {
  const target = String(accountKey ?? "").trim();
  if (!target || !request?.delete) return { ok: false, reason: "unavailable", accountKey: target };
  try {
    await request.delete(`${ACCOUNTS_PATH}/${encodeURIComponent(target)}`);
    return { ok: true, accountKey: target };
  } catch (error) {
    return { ...switchFailure(error), accountKey: target };
  }
}

// ─── A push for another account (S3 "Push") ──────────────────────────────────────────────────────────────────────
// Payloads carry `acct: { key, username }`. Tapping one for an account that is not active switches to it, then opens
// the item. The native document reloads on an account change, so the tap waits in a one-shot handoff that the next
// document opens once the switched-to account is signed in (NativePlatformBridge). Same opaque fields the tap journal
// keeps (event reference and binding tag), for two minutes.

export const SWITCH_TAP_KEY = "rora.push.switch-tap.v1";
const SWITCH_TAP_TTL = 2 * 60_000;
const ACCOUNT_KEY_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const USERNAME_PATTERN = /^[A-Za-z0-9._]{1,30}$/;

/** The `acct` of a push (object, JSON string, or flat fields), validated, or null. */
export function readPushAccount(fields) {
  if (!fields || typeof fields !== "object") return null;
  let acct = fields.acct;
  if (typeof acct === "string") {
    try { acct = JSON.parse(acct); } catch { acct = null; }
  }
  const key = String(acct?.key ?? fields.acct_key ?? fields.acctKey ?? "").trim();
  const username = handleOf(acct?.username ?? fields.acct_username ?? fields.acctUsername ?? "");
  if (!ACCOUNT_KEY_PATTERN.test(key) || !USERNAME_PATTERN.test(username)) return null;
  return { key, username };
}

/** Whether a push's account is someone other than the signed-in user (unknown → not another account). */
export function isOtherAccount(acct, user) {
  const me = handleOf(user?.username).toLowerCase();
  return Boolean(acct?.username && me) && acct.username.toLowerCase() !== me;
}

export function rememberSwitchTap(tap, { storage = () => globalThis.localStorage, now = Date.now } = {}) {
  try {
    storage()?.setItem(SWITCH_TAP_KEY, JSON.stringify({
      v: 1, e: String(tap.eventRef), a: String(tap.tag), u: String(tap.username), until: now() + SWITCH_TAP_TTL,
    }));
  } catch { /* the switch still happens; the item just isn't opened after it */ }
}

export function forgetSwitchTap({ storage = () => globalThis.localStorage } = {}) {
  try { storage()?.removeItem(SWITCH_TAP_KEY); } catch { /* nothing kept */ }
}

/**
 * The tap waiting for this account, once (it is removed when read). Only for the account it switched to, and only
 * while fresh; it is replayed as an ordinary tap, so the session, binding and destination checks all still run.
 */
export function takeSwitchTap(user, { storage = () => globalThis.localStorage, now = Date.now } = {}) {
  let row = null;
  try {
    const raw = storage()?.getItem(SWITCH_TAP_KEY);
    if (!raw) return null;
    storage()?.removeItem(SWITCH_TAP_KEY);
    row = JSON.parse(raw);
  } catch { return null; }
  const me = handleOf(user?.username).toLowerCase();
  if (row?.v !== 1 || !me || String(row.u || "").toLowerCase() !== me) return null;
  if (!Number.isFinite(row.until) || row.until <= now() || row.until > now() + SWITCH_TAP_TTL) return null;
  if (!/^\d{1,19}$/.test(String(row.e || "")) || !/^[a-f0-9]{16,64}$/.test(String(row.a || ""))) return null;
  return { data: { v: "1", e: String(row.e), a: String(row.a) } };
}
