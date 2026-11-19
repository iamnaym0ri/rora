// Release 2.2.19k (owner, 19 Nov: J0–J5): the account switcher's one client seam.
//
// The sheet (main/components/AccountSwitchSheet.jsx) talks only to this module. Rora signs one account in per device
// today, so every answer below is today's behaviour, and nothing here touches sign-in, sessions, legal consent or age:
//   - listDeviceAccounts()  the signed-in account only;
//   - switchAccount(id)     the current account is a no-op; any other account is refused ("unavailable");
//   - startAddAccount(mode) Rora's own Log in or Create account screen, as it is today. Finishing either signs this
//                           device in to that account in place of the current one (the server regenerates the session;
//                           Auth.jsx's account change clears the previous account's working copy, as on any sign-in);
//   - removeAccount(id)     refused ("unavailable"): signing out stays in Settings (owner, 5 Oct).
//
// ASSUMED SERVER CONTRACT (J5 is the server's design; the coordinator wires it here, and only here):
//   GET    /rora/main/auth/accounts
//          200 { accounts: [{ id, username, displayName, pfp, current: boolean, needsSignIn?: boolean }], limit: 5 }
//   POST   /rora/main/auth/accounts/switch   { accountId }
//          200 { user }  the same `user` as GET /rora/main/me. It is adopted through Auth's own setAuthedUser (the
//                        `adopt` option below), so the native session boundary, legal, age, 2FA and minor gates all
//                        run exactly as for a sign-in.
//          401/403 { code: "account_signed_out" }  that account's device session was revoked: sign in to it again.
//   POST   /rora/main/login    { identifier, password, addAccount: true }  (and the same flag on sign-up) keeps the
//          accounts already on the device; the screens are reached with `?account=add`, which they ignore today.
//   DELETE /rora/main/auth/accounts/:id      200 { accounts }
//   Pushes for every signed-in account, labelled with the account they are for (owner, 19 Nov: J6), are server work.

export const DEVICE_ACCOUNT_LIMIT = 5;
export const ADD_ACCOUNT_MODES = Object.freeze(["login", "signup"]);
// An inert marker today (Login and Register read no `account` parameter); the multi-account wiring reads it.
export const ADD_ACCOUNT_QUERY = "account=add";

function handleOf(value) {
  return String(value || "").replace(/^@/, "").trim();
}

/** The device-account row for a signed-in user (the shape GET /rora/main/auth/accounts is assumed to return). */
export function deviceAccountFromUser(user, { current = true } = {}) {
  const id = String(user?.id ?? "").trim();
  if (!id) return null;
  return {
    id,
    username: handleOf(user.username),
    displayName: String(user.name || user.displayName || "").trim(),
    pfp: String(user.pfp || user.profilePicture || "").trim(),
    current,
  };
}

/** What the sheet shows before (and without) any server answer: the signed-in account, nothing else. */
export function singleAccountListing(currentUser) {
  const current = deviceAccountFromUser(currentUser);
  return { accounts: current ? [current] : [], multiAccount: false, limit: DEVICE_ACCOUNT_LIMIT };
}

export async function listDeviceAccounts({ currentUser = null } = {}) {
  return singleAccountListing(currentUser);
}

/**
 * Switches the device to another of its accounts. Resolves `{ ok: true, switched }` or `{ ok: false, reason }`.
 * Options: `currentUser`, and `adopt(user)`, which applies a switched-to account through Auth (setAuthedUser). The
 * server wiring calls `adopt`; today nothing switches, so nothing is adopted.
 */
export async function switchAccount(accountId, { currentUser = null } = {}) {
  const target = String(accountId ?? "").trim();
  if (target && target === String(currentUser?.id ?? "").trim()) return { ok: true, switched: false };
  return { ok: false, reason: "unavailable", accountId: target };
}

export function addAccountPath(mode) {
  return `${mode === "signup" ? "/register" : "/login"}?${ADD_ACCOUNT_QUERY}`;
}

/** Opens Rora's own Log in (`login`) or Create account (`signup`) screen. An unknown mode is Log in. */
export function startAddAccount(mode, { navigate = null } = {}) {
  const resolved = ADD_ACCOUNT_MODES.includes(mode) ? mode : "login";
  const path = addAccountPath(resolved);
  navigate?.(path);
  return { mode: resolved, path };
}

/** Signs one account out of this device. Refused today: signing out stays in Settings. */
export async function removeAccount(accountId) {
  return { ok: false, reason: "unavailable", accountId: String(accountId ?? "").trim() };
}
