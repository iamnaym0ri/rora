/**
 * Inbox rows: everything the client knows about the SHAPE of the server's inbox
 * answer, in one place (8B Main acceptance §2A).
 *
 * Today GET /rora/main/inbox answers one row per `inbox_events` record. A
 * direct message makes one `direct_message_received` record per recipient and
 * message (backend `pushArch/dmNotificationProducer.js`), carrying the
 * sender's id but none of the identity fields the other producers write
 * (`actor_username`, `actor_display_name`, `actor_pfp`), and the read path does
 * not fill them in (`inboxService.getInbox`). That is the "Someone" row, one per
 * message: a server data gap, not something this client can repair.
 *
 * The grouped answer the owner asked for (one row per conversation over the
 * whole result set, with the peer's or the conversation's identity) needs the
 * server, and its shape is not published yet. The names used for it below follow
 * the contract PROPOSAL handed to the coordinator, and this file is the only
 * place that spells them: adopting the published contract changes this file.
 * Until the server says its answer is grouped (`grouping.conversations`), every
 * row is an ordinary event, rendered exactly as before. A client-side collapse
 * of one loaded page is deliberately not done (it would split or hide
 * conversations across "Load more").
 *
 * Pure: no React, no network, no Vite globals (node --test runs it).
 */

// The extra query the client sends for the grouped answer, once the server
// publishes it. Null: today's request, unchanged.
export const GROUPED_REQUEST = null;

const DM_EVENT = "direct_message_received";

/** Whether an inbox answer is the grouped one (proposal: `grouping.conversations`). */
export function isGroupedResponse(data) {
  return data?.grouping?.conversations === true;
}

function identityFrom(value) {
  if (!value || typeof value !== "object") return null;
  const username = String(value.username || "").replace(/^@/, "").trim();
  const displayName = String(value.display_name || value.displayName || "").trim();
  const userId = Number(value.user_id ?? value.userId ?? 0);
  return {
    userId: Number.isFinite(userId) && userId > 0 ? userId : null,
    username: username || null,
    displayName: displayName || null,
    avatar: String(value.pfp || value.avatar || "").trim() || null,
    available: value.available !== false,
  };
}

// A conversation row in the client's own shape. The server's names stop here.
function toConversationRow(row) {
  const threadId = String(row.thread_id ?? row.threadId ?? "").trim();
  const exact = Number(row.message_count);
  const kind = String(row.thread_kind || "").toLowerCase() === "group" ? "group" : "dm";
  const conversation = row.conversation && typeof row.conversation === "object" ? row.conversation : null;
  const senders = Array.isArray(row.senders) ? row.senders.map(identityFrom).filter(Boolean) : [];
  const senderCount = Number(row.sender_count);
  const at = row.activity_at || row.created_at || null;
  return {
    id: String(row.id || `conv:${threadId}`),
    event_type: DM_EVENT,
    bucket: row.bucket || "social",
    status: row.status || "read",
    created_at: at,
    nav_target: row.nav_target || { route: "messages", threadId },
    conversation: {
      threadId,
      kind,
      unreadCount: Number.isFinite(exact) && exact > 0 ? Math.floor(exact) : 0,
      peer: kind === "dm" ? identityFrom(row.peer) : null,
      title: conversation ? String(conversation.title || "").trim() || null : null,
      avatar: conversation ? String(conversation.avatar || "").trim() || null : null,
      memberCount: conversation && Number(conversation.member_count) > 0 ? Number(conversation.member_count) : null,
      senders,
      senderCount: Number.isFinite(senderCount) && senderCount > 0 ? Math.floor(senderCount) : senders.length,
      latestAt: at,
    },
  };
}

/**
 * The rows of one inbox answer, ready to render. Ordinary events pass through
 * untouched; a grouped answer's conversation rows become the client's
 * conversation rows (see `isConversationRow`).
 */
export function normalizeInboxRows(data) {
  const rows = Array.isArray(data?.events) ? data.events.filter((row) => row && row.id != null) : [];
  if (!isGroupedResponse(data)) return rows;
  return rows.map((row) => (row.row_kind === "conversation" ? toConversationRow(row) : row));
}

export function isConversationRow(row) {
  return Boolean(row?.conversation && typeof row.conversation === "object" && row.conversation.threadId);
}

const sortTime = (row) => {
  const time = Date.parse(row?.created_at || "");
  return Number.isFinite(time) ? time : 0;
};

function compareKeys(a, b) {
  const [x, y] = [String(a?.id ?? ""), String(b?.id ?? "")];
  const [nx, ny] = [Number(x), Number(y)];
  if (x !== "" && y !== "" && Number.isFinite(nx) && Number.isFinite(ny)) return ny - nx;
  return y < x ? -1 : y > x ? 1 : 0;
}

/** Latest activity first; ties by id, so the order is the same on every load. */
export function sortInboxRows(rows = []) {
  return [...rows].sort((a, b) => (sortTime(b) - sortTime(a)) || compareKeys(a, b));
}

/**
 * Merge a later page (or a re-read) into what is shown: one copy per row id,
 * the newer answer wins, then the stable order. A conversation whose activity
 * moved while the first page was on screen therefore stays one row.
 */
export function mergeInboxRows(existing = [], incoming = []) {
  const byId = new Map();
  for (const row of existing) if (row?.id != null) byId.set(String(row.id), row);
  for (const row of incoming) if (row?.id != null) byId.set(String(row.id), row);
  return sortInboxRows([...byId.values()]);
}

/** A message count as shown: exact up to 9, then "9+" (the owner's notification wording). */
export function messageCountLabel(count) {
  const n = Math.floor(Number(count) || 0);
  if (n <= 0) return "";
  return n > 9 ? "9+" : String(n);
}

function newMessagesText(count) {
  const n = Math.floor(Number(count) || 0);
  if (n <= 0) return "No new messages";
  return `${messageCountLabel(n)} new ${n === 1 ? "message" : "messages"}`;
}

const handleOf = (identity) => (identity?.username ? `@${identity.username}` : identity?.displayName || null);

/**
 * Who a row is from, as the row shows it: `{ name, username, userId, avatar,
 * account, available }`. `name` is null when the answer says nothing about the
 * actor (a DM carrier today): the row then claims no name rather than
 * "Someone". `account` says the row is about a person (default avatar when
 * there is no picture); otherwise it is Rora's own notice.
 */
export function inboxActor(row = {}) {
  if (isConversationRow(row)) {
    const { conversation } = row;
    if (conversation.kind === "dm") {
      const peer = conversation.peer;
      if (!peer || !peer.available) {
        return { name: peer && !peer.available ? "Unavailable account" : null, username: null, userId: null, avatar: null, account: true, available: false };
      }
      return { name: peer.displayName || peer.username, username: peer.username, userId: peer.userId, avatar: peer.avatar, account: true, available: true };
    }
    return { name: conversation.title || "Group conversation", username: null, userId: null, avatar: conversation.avatar, account: false, group: true, available: true };
  }
  const username = String(row?.actor_username || "").replace(/^@/, "").trim();
  const displayName = String(row?.actor_display_name || "").trim();
  const userId = Number(row?.actor_id ?? row?.actor_user_id ?? 0);
  const hasAccount = (Number.isFinite(userId) && userId > 0) || Boolean(username);
  return {
    name: displayName || username || null,
    username: username || null,
    userId: Number.isFinite(userId) && userId > 0 ? userId : null,
    avatar: String(row?.actor_pfp || "").trim() || null,
    account: hasAccount,
    available: true,
  };
}

/**
 * A conversation row's two lines: `{ title, detail }`. A direct message names
 * its peer ("@name · 3 new messages"); a group names itself and who wrote the
 * new messages, never crediting the whole count to the last sender
 * ("@a and @b · 5 new messages", "@a and 2 others · 9+ new messages"). No
 * message text.
 */
export function conversationCopy(row) {
  if (!isConversationRow(row)) return null;
  const { conversation } = row;
  const count = newMessagesText(conversation.unreadCount);
  if (conversation.kind === "dm") {
    const peer = conversation.peer;
    if (!peer || !peer.available) return { title: peer ? "Unavailable account" : "Direct message", detail: count };
    const handle = handleOf(peer);
    return { title: peer.displayName || handle || "Direct message", detail: handle && peer.displayName ? `${handle} · ${count}` : count };
  }
  const title = conversation.title || "Group conversation";
  const handles = conversation.senders.map(handleOf).filter(Boolean);
  if (conversation.unreadCount <= 0 || handles.length === 0) return { title, detail: count };
  const total = Math.max(conversation.senderCount, handles.length);
  const who = total <= 1 ? handles[0]
    : total === 2 && handles.length >= 2 ? `${handles[0]} and ${handles[1]}`
      : `${handles[0]} and ${total - 1} ${total - 1 === 1 ? "other" : "others"}`;
  return { title, detail: `${who} · ${count}` };
}

/** The dismiss request for one row (proposal: a conversation by `groupId`). */
export function dismissRequestFor(row) {
  return isConversationRow(row) ? { groupId: row.id } : { eventId: row?.id };
}

/** A batch dismiss request: today's numeric `eventIds`, plus `groupIds` for conversation rows. */
export function batchDismissRequest(rows = []) {
  const eventIds = [];
  const groupIds = [];
  for (const row of rows) {
    if (!row || row.id == null) continue;
    if (isConversationRow(row)) groupIds.push(row.id);
    else if (Number.isFinite(Number(row.id))) eventIds.push(Number(row.id));
  }
  return groupIds.length ? { eventIds, groupIds } : { eventIds };
}
