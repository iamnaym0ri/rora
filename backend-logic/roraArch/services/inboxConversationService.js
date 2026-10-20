import { readInboxConversationSnapshot, mutateInboxPresentation } from "../models/inboxConversationModel.js";
import { getUsersByIds } from "../models/verseHubModel.js";
import { filterPostReferences } from "./mainPostAccess.js";
import { projectFriendRequestAvailability, FRIEND_REQUEST_UNAVAILABLE_MESSAGE } from "./inboxFriendRequestAvailability.js";
import { projectVerseNotifications } from "./inboxVerseAccess.js";
import { accountEligible, relationAllows } from "../../pushArch/pushEligibility.js";
import { avatarObjectFor } from "../../pushArch/pushConversation.js";
import { projectMediaUrl, projectStorageObject } from "../../mediaArch/mediaProjection.js";
import { supabase } from "../../shared/db.js";
import { InboxV2Error, issueInboxToken, readInboxToken, inboxFilterKey, inboxCountLabel,
  compareInboxRows, matchesInboxFilter, packInboxEventIds, unpackInboxEventIds, presentableInboxEvent } from "../contracts/inboxV2.js";

const postIdOf = event => event.nav_target?.postId || event.nav_target?.params?.postId
  || (["post", "tweet", "main_post", "main_tweet"].includes(event.target_type) ? event.target_id : null);
export const inboxConversationDeps = {
  snapshot: readInboxConversationSnapshot, mutate: mutateInboxPresentation,
  // MAIN-B5 C5-2.08.3 / C5-2.09: Verse-post notifications follow the reader's
  // CURRENT comment access and the Verse's anonymity (iMac review #417).
  filterEvents: async (events, userId) => projectVerseNotifications(await projectFriendRequestAvailability(
    await filterPostReferences(events, userId, postIdOf), userId), userId),
  users: getUsersByIds,
  identityAllowed: async (viewerId, actorId) => await relationAllows(viewerId, actorId, supabase)
    && await accountEligible(actorId),
  avatar: async (picture, viewerId) => {
    const object = await avatarObjectFor({ picture, viewerId });
    return object ? projectStorageObject(object) : null;
  },
  now: () => Date.now(),
};

async function snapshotRows(userId, eventMax, deps, observedIds = null) {
  const snapshot = await deps.snapshot(userId, eventMax, observedIds);
  const events = await deps.filterEvents(snapshot.events || [], userId);
  const rows = events.map(e => ({ ...e, id: `event:${e.id}`, eventId: e.id,
    itemKind: "event", activityId: String(e.id) }));
  for (const c of snapshot.conversations || []) {
    rows.push({ id: `dm:${c.thread_id}`, itemKind: "conversation", event_type: "direct_message_received",
      activityId: String(c.activity_id), created_at: c.activity_at,
      status: Number(c.unread_count) > 0 ? "unread" : "read", bucket: "social", source_domain: "main",
      unreadCount: Number(c.unread_count), countLabel: inboxCountLabel(c.unread_count),
      acknowledged: c.acknowledged === true, body_preview: null,
      nav_target: { route: "messages", threadId: String(c.thread_id) }, _conversation: c });
  }
  rows.sort(compareInboxRows);
  const activity = rows.filter(r => r.itemKind === "event" && ["unread", "actionable"].includes(r.status)).length;
  const messages = rows.reduce((n, r) => n + (r.itemKind === "conversation" ? r.unreadCount : 0), 0);
  return { snapshot, rows, counts: { activity, messages, count: activity + messages } };
}

/** Actor-less by design: a join request's outcome names the Verse, never the decider. */
const VERSE_OUTCOME_EVENTS = new Set(["verse_join_accepted", "verse_join_declined"]);

async function presentRows(storedRows, userId, deps) {
  // #428 R1: server-only stored fields never reach the response, for every event, old or new.
  const rows = storedRows.map(row => (row.itemKind === "event" ? presentableInboxEvent(row) : row));
  const ids = new Set();
  for (const row of rows) {
    if (row.itemKind === "event") { if (row.actor_id && !row._anonymousActor) ids.add(Number(row.actor_id)); }
    else for (const id of [...(row._conversation.member_ids || []), ...(row._conversation.sender_ids || [])]) ids.add(Number(id));
  }
  const users = new Map((await deps.users([...ids])).map(u => [Number(u.id), u]));
  const identities = new Map();
  // Resolve each distinct identity once per response, including legacy events
  // whose producer intentionally wrote no snapshot names/picture.
  await Promise.all([...ids].map(async id => {
    const user = users.get(id);
    if (!user || !(await deps.identityAllowed(userId, id))) return;
    identities.set(id, { id, username: user.username || null, name: user.name || null,
      avatar: await deps.avatar(user.pfp, userId), state: "available" });
  }));
  return Promise.all(rows.map(async row => {
    if (row.itemKind === "event" && row._anonymousActor) {
      // C5-2.09: an anonymous Verse's owner, as the anonymous author; never rehydrated.
      const { _anonymousActor: anonymous, ...out } = row;
      return { ...out, actor_id: null, actor_username: anonymous.username, actor_display_name: anonymous.displayName,
        actor_pfp: anonymous.profilePicture ? projectMediaUrl(anonymous.profilePicture) : null, identityState: "anonymous" };
    }
    if (row.itemKind === "event") {
      if (!row.actor_id && ["platform_notice", "moderation_notice", "verse_archived", "verse_restored", "verse_removed"].includes(row.event_type)) {
        const name = row.event_type === "moderation_notice" ? "Rora Moderation" : "Rora";
        return { ...row, actor_username: name, actor_display_name: name, actor_pfp: null, identityState: "system" };
      }
      if (!row.actor_id && VERSE_OUTCOME_EVENTS.has(row.event_type)) {
        // MAIN-B5 C5-3.04 (iMac review #496 R2): the outcome of a join request
        // is written actor-less ON PURPOSE, so it never names the person who
        // decided (an anonymous Verse stays anonymous). It speaks as the Verse:
        // its stored message stands, and the name comes from `verse_identity`
        // (native font, U11) or the stored Verse label.
        const name = row.verse_identity?.name || row.actor_display_name || "A Verse";
        return { ...row, actor_id: null, actor_username: null, actor_display_name: name, actor_pfp: null, identityState: "verse" };
      }
      const actor = identities.get(Number(row.actor_id));
      return { ...row, actor_id: actor?.id || null, actor_username: actor?.username || null,
        actor_display_name: actor?.name || actor?.username || "Unavailable account",
        actor_pfp: actor?.avatar || null, identityState: actor ? "available" : "unavailable",
        ...(!actor ? { message: row.actionAvailability === "unavailable"
          ? FRIEND_REQUEST_UNAVAILABLE_MESSAGE : "Activity from an unavailable account", body_preview: null,
          resolved_message: row.resolved_message ? "Activity from an unavailable account" : null } : {}) };
    }
    const { _conversation: c, ...out } = row;
    const peer = c.kind === "dm" ? identities.get(Number(c.member_ids?.[0])) : null;
    const title = c.kind === "group" ? String(c.title || "").trim() || "Group conversation"
      : peer?.username ? `@${peer.username}` : peer?.name || "Unavailable account";
    const avatar = c.kind === "group" ? await deps.avatar(c.avatar, userId) : peer?.avatar || null;
    const senderIds = c.sender_ids || [];
    const authorizedSenders = senderIds.map(id => identities.get(Number(id))).filter(Boolean);
    const senders = authorizedSenders.slice(0, 3);
    return { ...out, conversation: { id: String(c.thread_id), kind: c.kind, title, avatar },
      actor_id: peer?.id || null, actor_username: peer?.username || null,
      actor_display_name: c.kind === "group" ? title : peer?.name || peer?.username || "Unavailable account",
      actor_pfp: avatar, identityState: c.kind === "group" || peer ? "available" : "unavailable",
      senderSummary: { senders, senderCount: authorizedSenders.length },
      message: row.unreadCount > 0 ? `${title} · ${row.countLabel} new message${row.unreadCount === 1 ? "" : "s"}` : `${title} · Conversation activity` };
  }));
}

export async function listInboxV2(userId, query = {}, deps = inboxConversationDeps) {
  const account = Number(userId), filter = query.filter || "all", bucket = query.bucket || "all";
  const filterKey = inboxFilterKey(filter, bucket);
  const options = { account, now: deps.now() };
  const cursor = query.cursor ? readInboxToken(query.cursor, { ...options, kind: "cursor" }) : null;
  if (cursor && cursor.filter !== filterKey) throw new InboxV2Error("inbox_cursor_filter_changed");
  const { snapshot, rows, counts } = await snapshotRows(account, cursor?.eventMax || null, deps,
    cursor ? unpackInboxEventIds(cursor.observed) : null);
  const observed = packInboxEventIds(snapshot.observedEventIds || []);
  const limit = Math.max(1, Math.min(Math.floor(Number(query.limit)) || 50, 100));
  const filtered = rows.filter(row => matchesInboxFilter(row, filter, bucket));
  const seen = new Set(cursor?.seen || []);
  const after = cursor ? filtered.filter(row => !seen.has(row.id) && compareInboxRows(row, cursor.after) > 0) : filtered;
  const page = after.slice(0, limit), hasMore = after.length > limit;
  const last = page.at(-1);
  const nextCursor = hasMore && last ? issueInboxToken({ kind: "cursor", account, eventMax: snapshot.maxEventId,
    filter: filterKey, observed, seen: [...seen, ...page.map(row => row.id)],
    after: { id: last.id, created_at: last.created_at, activityId: last.activityId } }, options) : null;
  // The action snapshot covers ALL authorized items, including unloaded pages.
  // Per-conversation read watermarks are intentionally independent of event ids.
  const threads = Object.fromEntries(rows.filter(r => r._conversation?.read_through_id)
    .map(r => [r._conversation.thread_id, r._conversation.read_through_id]));
  const snapshotToken = issueInboxToken({ kind: "action", account, eventMax: snapshot.maxEventId,
    items: rows.map(r => r.id), threads, observed }, options);
  return { version: 2, account, events: await presentRows(page, account, deps), counts, hasMore, nextCursor, snapshotToken };
}
export async function unreadInboxV2(userId, deps = inboxConversationDeps) {
  const { counts } = await snapshotRows(Number(userId), null, deps);
  return { version: 2, account: Number(userId), ...counts };
}
export async function actInboxV2(userId, action, body = {}, deps = inboxConversationDeps) {
  const account = Number(userId);
  if (!["ack", "read", "read-all", "dismiss"].includes(action)) throw new InboxV2Error("invalid_inbox_action");
  const token = readInboxToken(body.snapshotToken, { account, kind: "action", now: deps.now() });
  const items = action === "read-all" ? token.items : body.itemIds;
  if (!Array.isArray(items) || (action !== "read-all" && !items.length) || items.some(id => typeof id !== "string" || !token.items.includes(id))) {
    throw new InboxV2Error("invalid_inbox_items");
  }
  if (items.length) await deps.mutate({ userId: account, action: action === "read-all" ? "read" : action,
    eventMax: token.eventMax, itemIds: [...new Set(items)], threads: token.threads,
    observedIds: unpackInboxEventIds(token.observed) });
  return { version: 2, account, updated: true };
}
