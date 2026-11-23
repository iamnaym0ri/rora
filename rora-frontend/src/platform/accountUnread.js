// Release 2.2.19n (owner, 20 Nov: N12–N14): the other accounts' unread counts, as the phone title and the account
// sheet show them, like Instagram. Pure: the sheet keeps the state; this decides what it says. The counts come from
// the device's account list (accountSwitch.js `unread`); an account without them shows nothing.
//
// - The title's red dot: another account on this device has unread notifications or messages.
// - A row: the inbox icon with its unread notifications in a red circle and, in red beside it, "+N New
//   Notification(s)": what arrived since the sheet was last closed. While the sheet is open the counts update and +N
//   grows; closing it makes the count shown the next opening's baseline. An account seen for the first time starts at
//   its count, so nothing reads as new.
// - Under the username: "• N New Messages" ("• New Message" for one), until they are read.
// - List 04 item 1 (owner, 23 Nov): the signed-in account's row shows its own inbox count in the same red circle
//   (99+ past 99), from the inbox the app already holds; no "+N" and no messages line (sheetRowUnread).

export const UNREAD_SEEN_KEY = "rora.account-switch.seen.v1";
const ACCOUNT_KEY = /^[A-Za-z0-9_-]{1,128}$/;
const MAX_SEEN = 16;
const localStore = () => globalThis.localStorage;

function count(value) {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** The red circle's number: "99+" past 99. */
export function badgeCount(value) {
  const n = count(value);
  return n > 99 ? "99+" : String(n);
}

/**
 * "+1 New", "+3 New"; "" for none. 2.2.19n addendum (owner, 20 Nov: "remove the notifications part and just have it be
 * +(n) New"); the row's spoken name still says what is new (accountRowLabel).
 */
export function newNotificationsLabel(value) {
  const n = count(value);
  if (!n) return "";
  return `+${n} New`;
}

/** "New Message" for one, "3 New Messages" for more; "" for none. */
export function newMessagesLabel(value) {
  const n = count(value);
  if (!n) return "";
  return n === 1 ? "New Message" : `${n} New Messages`;
}

/** What a row shows for an account: nothing for the signed-in one, or one without counts. */
export function rowUnread(account) {
  if (!account || account.current || !account.unread) return { notifications: 0, messages: 0 };
  return { notifications: count(account.unread.notifications), messages: count(account.unread.messages) };
}

/**
 * List 04 item 1 (owner, 23 Nov): what a sheet row shows. Another account: its counts from the device's account list
 * (rowUnread). The signed-in account: its own inbox's unread total, the count the app already holds for its inbox
 * button (`ownInbox`), with no "+N" and no messages line; nothing at 0. The title's dot still looks at other accounts
 * only (otherAccountsUnread).
 */
export function sheetRowUnread(account, { ownInbox = 0 } = {}) {
  if (account?.current) return { notifications: count(ownInbox), messages: 0 };
  return rowUnread(account);
}

/** The title's red dot: an account other than the signed-in one has unread notifications or messages. */
export function otherAccountsUnread(accounts) {
  return (Array.isArray(accounts) ? accounts : []).some((account) => {
    const unread = rowUnread(account);
    return unread.notifications > 0 || unread.messages > 0;
  });
}

/** "+N": what arrived since the baseline; nothing when the count went down (some were read). */
export function newSinceBaseline(current, baseline) {
  return Math.max(0, count(current) - count(baseline));
}

/**
 * This opening's baselines (`{ [accountKey]: notifications }`). An account keeps the baseline it got when the sheet
 * opened or first listed it: the count shown when the sheet was last closed (`seen`), or for an account never seen
 * before, its count now. Answers `session` itself when nothing was added.
 */
export function openingBaselines(session, accounts, seen = {}) {
  let next = session;
  for (const account of Array.isArray(accounts) ? accounts : []) {
    const key = account?.accountKey;
    if (!key || !account.unread || Object.prototype.hasOwnProperty.call(next, key)) continue;
    if (next === session) next = { ...session };
    next[key] = Object.prototype.hasOwnProperty.call(seen, key) ? count(seen[key]) : count(account.unread.notifications);
  }
  return next;
}

/**
 * On close, the counts the sheet showed become the next opening's baselines; accounts no longer on the device are
 * dropped. A list without counts (not loaded, or an API without them) keeps what was there.
 */
export function seenAfterClose(seen, accounts) {
  const listed = (Array.isArray(accounts) ? accounts : []).filter((account) => account?.accountKey && account.unread);
  if (!listed.length) return seen;
  const next = {};
  for (const account of listed.slice(0, MAX_SEEN)) next[account.accountKey] = count(account.unread.notifications);
  return next;
}

/** The baselines kept on this device (`{}` when none, or unreadable). */
export function readSeenCounts({ storage = localStore } = {}) {
  try {
    const row = JSON.parse(storage()?.getItem(UNREAD_SEEN_KEY) || "null");
    if (row?.v !== 1 || !row.seen || typeof row.seen !== "object" || Array.isArray(row.seen)) return {};
    const seen = {};
    for (const [key, value] of Object.entries(row.seen).slice(0, MAX_SEEN)) {
      if (ACCOUNT_KEY.test(key)) seen[key] = count(value);
    }
    return seen;
  } catch { return {}; }
}

export function writeSeenCounts(seen, { storage = localStore } = {}) {
  try {
    const kept = {};
    for (const [key, value] of Object.entries(seen || {}).slice(0, MAX_SEEN)) {
      if (ACCOUNT_KEY.test(key)) kept[key] = count(value);
    }
    storage()?.setItem(UNREAD_SEEN_KEY, JSON.stringify({ v: 1, seen: kept }));
  } catch { /* the next opening starts from its counts */ }
}

/**
 * 2.2.19n addendum (owner, 20 Nov: "change it to {displayName}'s Accounts"): the sheet's title, the signed-in
 * account's display name (its username when it has none). "Your Accounts" when neither is known yet.
 */
export function accountsSheetTitle(user, accounts = []) {
  const current = Array.isArray(accounts) ? accounts.find((account) => account?.current) : null;
  const name = [user?.name, user?.displayName, current?.displayName, user?.username, current?.username]
    .map((value) => String(value ?? "").trim().replace(/^@/, ""))
    .find(Boolean);
  return name ? `${name}'s Accounts` : "Your Accounts";
}

/** A row's spoken name: the handle, then what the badges say. */
export function accountRowLabel(account, { fresh = 0, ownInbox = 0 } = {}) {
  const parts = [`@${String(account?.username || "").replace(/^@/, "")}`];
  if (account?.current) parts.push("current account");
  if (account?.signInRequired) parts.push("sign in again");
  const unread = sheetRowUnread(account, { ownInbox });
  if (unread.notifications) {
    parts.push(`${unread.notifications} unread notification${unread.notifications === 1 ? "" : "s"}`);
  }
  const arrived = account?.current ? 0 : count(fresh);
  if (arrived) parts.push(`${arrived} new since you last looked`);
  if (unread.messages) parts.push(newMessagesLabel(unread.messages));
  return parts.join(", ");
}
