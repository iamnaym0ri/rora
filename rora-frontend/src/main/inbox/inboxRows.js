/**
 * Inbox rows: everything the client knows about the SHAPE of the server's inbox
 * answer, in one place (8B Main acceptance §2A).
 *
 * Contract: docs/mobile/main-inbox-v2-contract-2026-10-05.md (server S-next
 * 6b88d0c3, backend `roraArch/services/inboxConversationService.js`).
 * `GET /rora/main/inbox/v2` answers one row per conversation (`dm:<threadId>`,
 * `itemKind: "conversation"`) and one per other event (`event:<eventId>`,
 * `itemKind: "event"`, numeric `eventId` kept for the request actions), grouped
 * and authorized over the WHOLE result before filters and pages, newest
 * activity first (timestamp with microseconds, then the activity id). Rows
 * carry the authorized identity the server resolved; a conversation carries its
 * exact unread message count and the label to show ("0".."9", then "9+").
 *
 * When the server has no v2 (404: an older or rolled-back API), `inboxApi.js`
 * reads the legacy route instead and `normalizeLegacyPage` gives its event rows
 * the same ids, so nothing above this file knows which one answered.
 *
 * Pure: no React, no network, no Vite globals (node --test runs it).
 */

export const INBOX_V2_BASE = "/rora/main/inbox/v2";

const DM_EVENT = "direct_message_received";

/** A conversation row (one per DM or group), as opposed to an ordinary event row. */
export function isConversationRow(row) {
  return row?.itemKind === "conversation" && Boolean(row?.conversation && row.conversation.id != null);
}

/** The numeric event id the legacy request routes take (`/inbox/action`), or null. */
export function legacyEventId(row) {
  const direct = Number(row?.eventId);
  if (Number.isSafeInteger(direct) && direct > 0) return direct;
  const match = /^event:(\d+)$/.exec(String(row?.id ?? ""));
  if (match) return Number(match[1]);
  const plain = Number(row?.id);
  return Number.isSafeInteger(plain) && plain > 0 ? plain : null;
}

/**
 * The server's ordering key for a timestamp: milliseconds and the remaining
 * microseconds, so two rows a few microseconds apart keep their order (a
 * JavaScript Date would tie them). Unparseable or missing time sorts last.
 */
export function inboxTimeKey(value) {
  const match = /^(.*T\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:?\d{2})?$/.exec(String(value || ""));
  if (!match) return 0;
  const second = Date.parse(`${match[1]}${match[3] || "Z"}`);
  if (!Number.isFinite(second)) return 0;
  return second * 1000 + Number((match[2] || "").padEnd(6, "0"));
}

function compareDigits(a, b) {
  const [x, y] = [String(a ?? "").replace(/^0+/, ""), String(b ?? "").replace(/^0+/, "")];
  if (!/^\d*$/.test(x) || !/^\d*$/.test(y)) return x < y ? -1 : x > y ? 1 : 0;
  if (x.length !== y.length) return x.length - y.length;
  return x < y ? -1 : x > y ? 1 : 0;
}

/** Newest activity first, then the higher activity id, then the row id: the server's order. */
export function compareInboxRows(a, b) {
  const time = inboxTimeKey(b?.created_at) - inboxTimeKey(a?.created_at);
  if (time) return time;
  const activity = compareDigits(b?.activityId ?? legacyEventId(b), a?.activityId ?? legacyEventId(a));
  if (activity) return activity;
  return String(a?.id ?? "").localeCompare(String(b?.id ?? ""));
}

export function sortInboxRows(rows = []) {
  return [...rows].sort(compareInboxRows);
}

/**
 * Merge a later page (or a re-read) into what is shown: one copy per row id,
 * the newer answer wins, then the server's order. A conversation that got a new
 * message while the list was on screen therefore stays one row and moves up.
 */
export function mergeInboxRows(existing = [], incoming = []) {
  const byId = new Map();
  for (const row of existing) if (row?.id != null) byId.set(String(row.id), row);
  for (const row of incoming) if (row?.id != null) byId.set(String(row.id), row);
  return sortInboxRows([...byId.values()]);
}

function countOf(value) {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** The inbox counts from a v2 answer (`counts` on a list, top level on unread-count). */
export function inboxCounts(source = {}) {
  const activity = countOf(source?.activity);
  const messages = countOf(source?.messages);
  const count = source?.count != null ? countOf(source.count) : activity + messages;
  return { activity, messages, count };
}

/**
 * One v2 list answer, checked and ready to render. `stale` when the answer
 * names another account than the one asking (a late reply across an account
 * switch): it must be dropped, never shown.
 */
export function normalizeInboxPage(data, { account } = {}) {
  if (Number(data?.version) !== 2 || account == null || Number(data?.account) !== Number(account)) {
    return { stale: true, mode: "v2", rows: [], counts: inboxCounts(), hasMore: false, nextCursor: null, snapshotToken: null };
  }
  const rows = (Array.isArray(data.events) ? data.events : [])
    .filter((row) => row && typeof row.id === "string" && (row.itemKind === "conversation" || row.itemKind === "event"));
  return {
    stale: false,
    mode: "v2",
    rows,
    counts: inboxCounts(data.counts),
    hasMore: data.hasMore === true && Boolean(data.nextCursor),
    nextCursor: data.hasMore === true ? data.nextCursor || null : null,
    snapshotToken: typeof data.snapshotToken === "string" && data.snapshotToken ? data.snapshotToken : null,
  };
}

/**
 * A legacy `GET /rora/main/inbox` answer (no v2 on the server), in the same
 * row ids as v2. Its events are ungrouped and its actions are event-only.
 */
export function normalizeLegacyPage(data) {
  const rows = (Array.isArray(data?.events) ? data.events : [])
    .filter((row) => row && row.id != null)
    .map((row) => ({ ...row, id: `event:${row.id}`, eventId: row.id, itemKind: "event", activityId: String(row.id) }));
  return {
    stale: false,
    mode: "legacy",
    rows,
    counts: null,
    hasMore: data?.hasMore === true,
    nextCursor: data?.hasMore === true ? data?.nextCursor || null : null,
    snapshotToken: null,
  };
}

/** A message count as shown: exact up to 9, then "9+" (the owner's notification wording). */
export function messageCountLabel(count) {
  const n = countOf(count);
  if (n <= 0) return "";
  return n > 9 ? "9+" : String(n);
}

function newMessagesText(row) {
  const n = countOf(row?.unreadCount);
  if (n <= 0) return "No new messages";
  const label = typeof row?.countLabel === "string" && row.countLabel ? row.countLabel : messageCountLabel(n);
  return `${label} new ${n === 1 ? "message" : "messages"}`;
}

const cleanHandle = (value) => String(value || "").replace(/^@/, "").trim();
const handleOf = (identity) => {
  const username = cleanHandle(identity?.username);
  if (username) return `@${username}`;
  return String(identity?.name || "").trim() || null;
};

/**
 * Who a row is from, as the row shows it: `{ name, username, userId, avatar,
 * account, available, group }`. `account` says the row is about a person
 * (black default avatar when there is no picture); otherwise it is Rora's own
 * notice and keeps its letter. An identity the server could not show is
 * "Unavailable account", never a guessed name.
 */
export function inboxActor(row = {}) {
  if (isConversationRow(row)) {
    const { conversation } = row;
    if (conversation.kind === "group") {
      return { name: String(conversation.title || "").trim() || "Group conversation", username: null, userId: null,
        avatar: conversation.avatar || null, account: false, group: true, available: true };
    }
    const available = row.identityState !== "unavailable" && (Boolean(cleanHandle(row.actor_username)) || Number(row.actor_id) > 0);
    if (!available) {
      return { name: "Unavailable account", username: null, userId: null, avatar: null, account: true, group: false, available: false };
    }
    const username = cleanHandle(row.actor_username);
    const userId = Number(row.actor_id);
    return {
      name: String(row.actor_display_name || "").trim() || (username ? `@${username}` : "Direct message"),
      username: username || null,
      userId: Number.isSafeInteger(userId) && userId > 0 ? userId : null,
      avatar: conversation.avatar || row.actor_pfp || null,
      account: true,
      group: false,
      available: true,
    };
  }
  if (row?.identityState === 'verse' || row?.event_type === 'verse_join_accepted') return {
    name: row.verse_identity?.name || row.actor_display_name || 'Verse', username: null, userId: null,
    avatar: null, account: false, group: false, available: true, verse: true,
  };
  if (row?.identityState === 'anonymous') return {
    name: String(row.actor_display_name || row.actor_username || 'username'), username: null, userId: null,
    avatar: row.actor_pfp || null, account: false, group: false, available: true, anonymous: true,
  };
  const username = cleanHandle(row?.actor_username);
  const displayName = String(row?.actor_display_name || "").trim();
  const userId = Number(row?.actor_id ?? row?.actor_user_id ?? 0);
  const unavailable = row?.identityState === "unavailable";
  const hasAccount = (Number.isFinite(userId) && userId > 0) || Boolean(username) || unavailable;
  return {
    name: displayName || username || null,
    username: username || null,
    userId: Number.isFinite(userId) && userId > 0 ? userId : null,
    avatar: unavailable ? null : String(row?.actor_pfp || "").trim() || null,
    account: hasAccount && row?.identityState !== "system",
    group: false,
    available: !unavailable,
  };
}

/**
 * A conversation row's two lines: `{ title, detail }`. A direct message names
 * its peer ("Peer One" / "@peer.one · 3 new messages"); a group names itself and
 * who wrote the new messages, never crediting the whole count to the last
 * sender ("@a and @b · 5 new messages", "@a and 2 others · 9+ new messages").
 * Senders the server could not authorize are left out of the names, not
 * guessed. No message text.
 */
export function conversationCopy(row) {
  if (!isConversationRow(row)) return null;
  const count = newMessagesText(row);
  const actor = inboxActor(row);
  if (!actor.group) {
    if (!actor.available) return { title: "Unavailable account", detail: count };
    const handle = actor.username ? `@${actor.username}` : null;
    const title = actor.name || handle || "Direct message";
    return { title, detail: handle && title !== handle ? `${handle} · ${count}` : count };
  }
  const senders = Array.isArray(row.senderSummary?.senders) ? row.senderSummary.senders : [];
  const handles = senders.map(handleOf).filter(Boolean);
  if (countOf(row.unreadCount) <= 0 || handles.length === 0) return { title: actor.name, detail: count };
  const total = Math.max(countOf(row.senderSummary?.senderCount), handles.length);
  const who = total <= 1 ? handles[0]
    : total === 2 && handles.length >= 2 ? `${handles[0]} and ${handles[1]}`
      : `${handles[0]} and ${total - 1} ${total - 1 === 1 ? "other" : "others"}`;
  return { title: actor.name, detail: `${who} · ${count}` };
}

/** Whether a row counts as unread on screen: a conversation by its messages, an event by its status. */
export function rowIsUnread(row) {
  if (isConversationRow(row)) return countOf(row.unreadCount) > 0;
  const status = String(row?.status || "").toLowerCase();
  return status === "unread";
}

/** A row after the user's explicit Mark read (or Mark all read): requests stay actionable. */
export function rowAfterRead(row, at = new Date().toISOString()) {
  if (isConversationRow(row)) return { ...row, unreadCount: 0, countLabel: "0", status: "read", acknowledged: true };
  if (String(row?.status || "").toLowerCase() === "unread") return { ...row, status: "read", read_at: row.read_at || at };
  return row;
}

/** A row after it was tapped (acknowledged): an event is read; a conversation keeps its unread messages. */
export function rowAfterAcknowledge(row, at = new Date().toISOString()) {
  if (isConversationRow(row)) return { ...row, acknowledged: true };
  return rowAfterRead(row, at);
}

/** Whether tapping a row should acknowledge it (it carries something not yet seen). */
export function shouldAcknowledgeOnOpen(row) {
  if (isConversationRow(row)) return row.acknowledged !== true;
  return String(row?.status || "").toLowerCase() === "unread";
}

/** An inbox error's `{ status, code }` (`{ code }` is the v2 error body). */
export function inboxError(err) {
  return { status: Number(err?.response?.status) || 0, code: String(err?.response?.data?.code || "") };
}

/**
 * The answer means the snapshot behind an action or a cursor no longer holds:
 * expired (409), not this account's or tampered (400 invalid token), the
 * filter changed under a cursor, or an item the snapshot does not contain.
 * The list is re-read and shown; an action is never resent by itself under the
 * fresh snapshot (r2: even the same dm:<id> can now cover newer messages, and a
 * fresh read-all can cover new rows), so it waits for the user's own retry.
 */
export function isSnapshotProblem(err) {
  const { status, code } = inboxError(err);
  if (status === 409) return true;
  return status === 400 && ["invalid_inbox_token", "inbox_cursor_filter_changed", "invalid_inbox_items"].includes(code);
}

// Each row remembers the snapshot it was shown from (the list answer's action
// token): an action on it is sent under that snapshot, never a newer one, so it
// can only reach the messages and events the user saw (contract r2).
export const SNAPSHOT_KEY = "_snapshotToken";

/** The rows of one answer, each tagged with that answer's action token. */
export function withSnapshot(rows = [], snapshotToken = null) {
  if (!snapshotToken) return rows;
  return rows.map((row) => ({ ...row, [SNAPSHOT_KEY]: snapshotToken }));
}

/**
 * The requests one action on these rows becomes: one per snapshot the rows were
 * shown from, in the order first seen. Rows from two answers (a page kept below
 * a fresher window) are never sent under one token.
 */
export function actionGroups(rows = []) {
  const groups = new Map();
  for (const row of rows) {
    const token = row?.[SNAPSHOT_KEY] || null;
    if (!groups.has(token)) groups.set(token, []);
    groups.get(token).push(row);
  }
  return [...groups.entries()].map(([snapshotToken, groupRows]) => ({ snapshotToken, rows: groupRows }));
}

/** The event type a conversation row stands for (used for its icon and label). */
export const CONVERSATION_EVENT_TYPE = DM_EVENT;
