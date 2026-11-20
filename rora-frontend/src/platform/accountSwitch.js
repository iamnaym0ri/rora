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
  return { accounts: current ? [current] : [], multiAccount, limit: DEVICE_ACCOUNT_LIMIT };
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
      };
    })
    .filter(Boolean);
  if (!accounts.some((account) => account.current)) {
    const self = deviceAccountFromUser(currentUser);
    if (self) accounts.unshift(self);
  }
  const cap = Number(data?.cap);
  return { accounts, multiAccount: true, limit: Number.isFinite(cap) && cap > 0 ? cap : DEVICE_ACCOUNT_LIMIT };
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

/**
 * Opens Rora's own Log in (`login`) or Create account (`signup`) screen without signing anyone out. `identifier`
 * starts Log in at that account (an account whose link on this device needs a fresh sign-in).
 */
export function startAddAccount(mode, { navigate = null, identifier = "" } = {}) {
  const resolved = ADD_ACCOUNT_MODES.includes(mode) ? mode : "login";
  const path = addAccountPath(resolved, { identifier });
  navigate?.(path);
  return { mode: resolved, path };
}

/** The username Log in starts from when it was opened to sign an account on this device in again, else "". */
export function addAccountIdentifier(search) {
  const params = new URLSearchParams(search || "");
  if (params.get("account") !== "add") return "";
  return handleOf(params.get("identifier")).slice(0, 64);
}

/** True on Log in / Create account opened to add an account (`?account=add`). */
export function isAddAccountLocation(location) {
  const path = String(location?.pathname || "");
  if (!/^\/(?:login|register)\/?$/i.test(path)) return false;
  return new URLSearchParams(location?.search || "").get("account") === "add";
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
