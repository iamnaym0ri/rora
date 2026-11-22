// RORA REALTIME GATEWAY — SEMANTIC EMITTERS
// ============================================================================
// The API domain services call after a write. One function per semantic flow,
// named for the product event rather than for the table that changed.
//
// TWO RULES GOVERN EVERY FUNCTION HERE.
//
// 1. NOTHING THROWS. A realtime emission is an optimisation on top of a write
//    that has already succeeded and is already readable over HTTP. If the bus is
//    down, the flag is off, or a caller passes something malformed, the emitter
//    returns 0 and the product is unaffected. A `sendMessage` must never fail
//    because a notification could not be delivered.
//
// 2. DOORBELL BY DEFAULT. Nine of the ten flows emit no payload at all — the
//    client is told which topic changed and rereads from the endpoint that is
//    authoritative anyway. This is not a shortcut: it is what makes the gateway
//    safe to drop events from under backpressure, and it means a realtime bug
//    can never show a viewer data they are not entitled to, because the
//    authoritative read applies the same privacy filters it always did.
//
//    The single exception is an inbound message on an open Main thread, where
//    the round trip is the product's core latency. Even there the payload is a
//    Rora application message — never a Postgres row, never a table's column
//    names, and with its media already projected onto the Media Gateway.

import { logger } from "../shared/logger.js";
import { projectMediaDeep } from "../mediaArch/mediaProjection.js";
import {
  CALL_STATE,
  EVENT,
  HELD_TEXT_STATE,
  POST_PUBLICATION_STATE,
  POST_SURFACE,
  TOPIC,
  TYPING_EXPIRES_IN_MS,
  buildTopic,
  realtimeEnabled,
} from "./realtimeContract.js";
import { emit } from "./realtimeBus.js";
import { verseChatScopeKey } from "./realtimeTopics.js";

function safeEmit(payload) {
  if (!realtimeEnabled()) return 0;
  try {
    return emit(payload);
  } catch (error) {
    logger.debug({ err: error, topic: payload?.topic }, "[realtime] emit failed");
    return 0;
  }
}

// ─── Self-scoped doorbells ───────────────────────────────────────────────────
// These three topics carry no parameter, so `audienceUserId` is the only thing
// that keeps one account's event off another account's stream. It is required,
// and the hub refuses to fan out a self-scoped topic without it.

/** Something landed in this account's inbox. The badge rereads the count. */
export function emitInboxChanged(userId) {
  if (!userId) return 0;
  return safeEmit({ topic: TOPIC.INBOX, event: EVENT.INBOX_CHANGED, audienceUserId: userId });
}

/**
 * This account has an unread message somewhere.
 *
 * Deliberately content-free even though the underlying row carries `source` and
 * `thread_id`: the only consumer discards both and rereads
 * `/messages/unread-summary`, because a signal row can be deduped against an
 * existing idempotency key and write nothing at all. Trusting the event would
 * drift the badge away from the truth.
 */
export function emitMessagesUnreadChanged(userIds) {
  const list = Array.isArray(userIds) ? userIds : [userIds];
  let delivered = 0;
  for (const userId of list) {
    if (!userId) continue;
    delivered += safeEmit({
      topic: TOPIC.MESSAGES_UNREAD,
      event: EVENT.MESSAGES_UNREAD_CHANGED,
      audienceUserId: userId,
    });
  }
  return delivered;
}

/**
 * This account's own activity feed changed.
 *
 * A doorbell, and that is a strengthening rather than a port. The browser
 * currently subscribes to `friend_activity_events`, `connector_activity` and
 * `user_verse_activity_events` with NO server-side filter, scoped only by RLS,
 * and renders the raw rows. The authoritative read applies the real privacy
 * filter — friendship, block lists, per-field visibility — so routing through it
 * means the gateway can never fan out an actor's row to a viewer the HTTP path
 * would have hidden it from.
 */
export function emitProfileActivityChanged(userId) {
  if (!userId) return 0;
  return safeEmit({
    topic: TOPIC.PROFILE_ACTIVITY,
    event: EVENT.PROFILE_ACTIVITY_CHANGED,
    audienceUserId: userId,
  });
}

// ─── Threads ─────────────────────────────────────────────────────────────────

/**
 * The Rora application message contract.
 *
 * Shaped from a `main_messages` row into the vocabulary the client already
 * consumes, with media projected. No column name, no table name and no storage
 * reference survives the boundary.
 */
export function shapeThreadMessage(row) {
  if (!row || typeof row !== "object") return null;
  // A sealed copy (`body_enc`) never leaves the server. The model opens the
  // row before it gets here; the shape is built field by field so an
  // envelope could not ride through anyway — the strip keeps that true even
  // if a future field is added by spreading.
  const { body_enc: _sealed, ...safe } = row;
  const id = safe.id ?? safe.message_id ?? null;
  if (id == null) return null;
  return {
    id: String(id),
    threadId: String(safe.thread_id ?? safe.threadId ?? ""),
    // `main_messages` names it `sender_id`; the other two spellings are the
    // shapes a forwarded/normalized row can arrive in.
    senderId: safe.sender_id ?? safe.sender_user_id ?? safe.senderId ?? null,
    body: safe.body ?? null,
    meta: projectMediaDeep(safe.meta ?? null),
    attachments: projectMediaDeep(safe.attachments ?? null),
    createdAt: safe.created_at ?? safe.createdAt ?? null,
    editedAt: safe.edited_at ?? safe.editedAt ?? null,
  };
}

/**
 * A new message on a Main thread — the one CONTENT flow.
 *
 * The topic is the thread, and every subscriber to it has already been proved a
 * participant, so no per-recipient audience filter is needed. A subscription
 * that stops being valid is dropped by the hub's re-authorization sweep.
 */
export function emitMainThreadMessage({ threadId }) {
  // A subscription proves membership at subscription time, not the current
  // author lifecycle. Use the existing invalidation event so the HTTP read
  // rechecks deletion, moderation and audience before returning any body.
  return emitMainThreadChanged({ threadId });
}

/** A Main thread changed in a way the client must reread (edit, delete, read state). */
export function emitMainThreadChanged({ threadId }) {
  if (!threadId) return 0;
  const topic = buildTopic(TOPIC.MESSAGES_THREAD, threadId);
  return topic ? safeEmit({ topic, event: EVENT.MESSAGES_THREAD_CHANGED }) : 0;
}

/**
 * REFINEMENT List 01 S2: a participant of a Main thread started or stopped typing.
 *
 * Ephemeral and stored nowhere. Its own topic (`messages.typing:<id>`), never
 * `messages.thread:<id>`, whose unknown events installed builds treat as a
 * doorbell. Delivered per recipient (`audienceUserId`), so the caller decides
 * exactly who may see it (participants other than the sender, no block or restriction either
 * way); a subscriber who is not in `recipientUserIds` receives nothing.
 */
export function emitMainThreadTyping({ threadId, userId, displayName = null, typing, recipientUserIds = [] }) {
  if (!threadId || !userId || typeof typing !== "boolean") return 0;
  const topic = buildTopic(TOPIC.MESSAGES_TYPING, threadId);
  if (!topic) return 0;
  const data = {
    threadId: String(threadId),
    userId: String(userId),
    displayName: typeof displayName === "string" && displayName.trim() ? displayName.trim() : null,
    typing,
    expiresInMs: TYPING_EXPIRES_IN_MS,
  };
  let delivered = 0;
  for (const recipient of new Set((recipientUserIds || []).map(Number))) {
    if (!Number.isSafeInteger(recipient) || recipient <= 0 || recipient === Number(userId)) continue;
    delivered += safeEmit({ topic, event: EVENT.MESSAGES_TYPING, data, audienceUserId: recipient });
  }
  return delivered;
}

/**
 * A Look Into / Verse DM thread changed.
 *
 * A doorbell even for a new message, because the client already refetches
 * incrementally from a cursor here and that path is the authoritative one; it
 * also applies the Verse-bound sender projection, which a raw row would not.
 */
export function emitLookIntoThreadChanged({ threadId }) {
  if (!threadId) return 0;
  const topic = buildTopic(TOPIC.LOOKINTO_THREAD, threadId);
  return topic ? safeEmit({ topic, event: EVENT.MESSAGES_THREAD_CHANGED }) : 0;
}

// ─── Verse-scoped doorbells ──────────────────────────────────────────────────

/**
 * An owner's Verse configuration was invalidated.
 *
 * Content-free by contract. The existing Supabase broadcast carries only a
 * protocol version, a revision and a freshness token behind a strict allowlist
 * that throws rather than leak, and the client only compares revisions before
 * refetching. The gateway keeps exactly that discipline: a revision is a
 * staleness marker, not configuration.
 */
export function emitVerseConfigInvalidated({ verseId, configRevision = null }) {
  if (!verseId) return 0;
  const topic = buildTopic(TOPIC.VERSE_CONFIG, verseId);
  if (!topic) return 0;
  const revision = Number(configRevision);
  return safeEmit({
    topic,
    event: EVENT.VERSE_CONFIG_INVALIDATED,
    data: { configRevision: Number.isFinite(revision) ? revision : null },
  });
}

/** A Verse chat scope has new or changed messages. */
export function emitVerseChatChanged({ verseId, roomId = null, channelId = null }) {
  const scope = verseChatScopeKey({ roomId, channelId });
  if (!verseId || !scope) return 0;
  const topic = buildTopic(TOPIC.VERSE_CHAT, verseId, scope);
  return topic ? safeEmit({ topic, event: EVENT.VERSE_CHAT_CHANGED }) : 0;
}

/**
 * A Verse chat scope's presence changed.
 *
 * A doorbell, and it must stay one. Presence has no TTL column — a member is
 * "active" because `last_seen_at` falls inside a 60-second read window, and the
 * authoritative endpoint additionally re-filters every identity through current
 * membership because the presence table has no `verse_id` to constrain it. An
 * event that carried a user list would therefore be wrong the moment it was
 * sent, and would never expire anyone.
 */
export function emitVersePresenceChanged({ verseId, roomId = null, channelId = null }) {
  const scope = verseChatScopeKey({ roomId, channelId });
  if (!verseId || !scope) return 0;
  const topic = buildTopic(TOPIC.VERSE_PRESENCE, verseId, scope);
  return topic ? safeEmit({ topic, event: EVENT.VERSE_PRESENCE_CHANGED }) : 0;
}

// ─── Post publication (2.2.19k, client contract S5) ──────────────────────────
// Emitted only by the drainer of migration 63's outbox
// (roraArch/services/postPublicationEvents.js), never from a request path.

const ID_RE = /^[1-9][0-9]{0,17}$/;
const STATES = new Set(Object.values(POST_PUBLICATION_STATE));
const SURFACES = new Set(Object.values(POST_SURFACE));
const idString = (value) => (value != null && ID_RE.test(String(value).trim()) ? String(value).trim() : null);

/**
 * The poster's own post changed publication state: the app refetches it.
 *
 * Self-scoped (`posts.publication`), so `userId` is required and is the only
 * account that can receive it. A doorbell with identifiers: the post, its Verse
 * (null for a Main post), which surface lists it, and its effective state.
 */
export function emitPostPublicationChanged({ userId, postId, verseId = null, surface, state }) {
  const audience = idString(userId);
  const post = idString(postId);
  if (!audience || !post || !SURFACES.has(surface) || !STATES.has(state)) return 0;
  return safeEmit({
    topic: TOPIC.POSTS_PUBLICATION,
    event: EVENT.POSTS_PUBLICATION_CHANGED,
    audienceUserId: Number(audience),
    data: { postId: post, verseId: idString(verseId), surface, state },
  });
}

/**
 * A post the Verse's members may see was published: their open feed refetches.
 *
 * Only ever `published`; a hold or a removal is announced to the poster alone.
 */
export function emitVerseFeedChanged({ verseId, postId }) {
  const verse = idString(verseId);
  const post = idString(postId);
  if (!verse || !post) return 0;
  const topic = buildTopic(TOPIC.VERSE_FEED, verse);
  return topic ? safeEmit({
    topic,
    event: EVENT.VERSE_FEED_CHANGED,
    data: { verseId: verse, postId: post, state: POST_PUBLICATION_STATE.PUBLISHED },
  }) : 0;
}

// ─── Verse post stats (REFINEMENT List 02 S1) ────────────────────────────────
// Emitted only by roraArch/services/verseStatsEvents.js, after its per-post
// coalescing. Never on `verse.feed:<id>` (installed builds reload the whole
// list on any event there).

const STATS_SURFACES = new Set([POST_SURFACE.SHOWCASE_WORK, POST_SURFACE.READER_WORK, POST_SURFACE.VERSE_POST]);
export const VERSE_STATS_COUNT_KEYS = Object.freeze(["stars", "likes", "comments", "views", "saves", "shares"]);

/**
 * A post's stats changed inside a Verse: open Verses update it in place.
 * `counts` keeps only the known keys with non-negative integer values; it is
 * left out entirely when none is given (the client re-reads that post).
 */
export function emitVerseStatsChanged({ verseId, postId, surface, counts = null }) {
  const verse = idString(verseId);
  const post = idString(postId);
  if (!verse || !post || !STATS_SURFACES.has(surface)) return 0;
  const topic = buildTopic(TOPIC.VERSE_STATS, verse);
  if (!topic) return 0;
  const kept = {};
  for (const key of VERSE_STATS_COUNT_KEYS) {
    const value = counts?.[key];
    if (Number.isSafeInteger(value) && value >= 0) kept[key] = value;
  }
  const data = { verseId: verse, postId: post, surface };
  if (Object.keys(kept).length) data.counts = kept;
  return safeEmit({ topic, event: EVENT.VERSE_STATS_CHANGED, data });
}

// ─── Calls (REFINEMENT List 03 part 2) ───────────────────────────────────────
// Emitted only by roraArch/services/callService.js (announceCallChange), which
// decides the audience. Self-scoped: one frame per account, each addressed.

const CALL_STATES = new Set(Object.values(CALL_STATE));
const callIdString = (value) => (value != null && /^[1-9][0-9]{0,17}$/.test(String(value).trim()) ? String(value).trim() : null);
const threadIdString = (value) => {
  const text = value == null ? "" : String(value).trim();
  return /^[A-Za-z0-9_.:-]{1,128}$/.test(text) ? text : null;
};

/** A Main call's ring changed for these accounts: their incoming/active call reads reread. */
export function emitCallsIncomingChanged({ userIds, callId = null, threadId = null, state }) {
  if (!CALL_STATES.has(state)) return 0;
  const data = { callId: callIdString(callId), threadId: threadIdString(threadId), state };
  let sent = 0;
  for (const userId of new Set((userIds || []).map((id) => callIdString(id)).filter(Boolean))) {
    sent += safeEmit({ topic: TOPIC.CALLS_INCOMING, event: EVENT.CALLS_INCOMING_CHANGED, audienceUserId: Number(userId), data });
  }
  return sent;
}

// ─── Held texts (REFINEMENT List 03 part 2) ──────────────────────────────────
// Emitted only by moderationArch/textSafety/heldTextService.js notifySender.

const HELD_STATES = new Set(Object.values(HELD_TEXT_STATE));

/** One of this account's held texts was decided: its held-text list rereads. */
export function emitHeldTextChanged({ userId, heldId, state }) {
  const audience = callIdString(userId);
  const held = threadIdString(heldId);
  if (!audience || !held || !HELD_STATES.has(state)) return 0;
  return safeEmit({ topic: TOPIC.HELD_TEXT, event: EVENT.HELD_TEXT_CHANGED, audienceUserId: Number(audience), data: { heldId: held, state } });
}
