// RORA REALTIME — DROP-IN ADAPTER
// ============================================================================
// The Supabase adapters' exact interface, over the Rora gateway.
//
// Every function here returns `{ ok, reason, unsubscribe }` and reports the same
// status vocabulary (`SUBSCRIBED` / `CHANNEL_ERROR` / `CLOSED`) that
// `MessagesSection`, `useMainInbox` and `useMessagesUnread` already parse. That
// is the whole point: migrating a call site is changing which module it imports
// from, not rewriting its state machine.
//
// The topic builders below are the ONLY place a browser constructs a topic. A
// topic names a thread, a Verse, a room — identities the caller already holds.
// There is no `subscribe(table, filter)` here and there is none on the server.

import {
  REALTIME_REASON,
  closeRealtime,
  suspendRealtime,
  resumeRealtime,
  realtimeDebugSnapshot,
  realtimeStatus,
  subscribeRealtime,
} from "./roraRealtimeClient.js";

export { suspendRealtime, resumeRealtime, closeRealtime, realtimeDebugSnapshot, realtimeStatus, REALTIME_REASON };
/** The realtime stream is open (doorbellPoll.js: a doorbell can only ring while it is). */
export const realtimeOpen = () => realtimeStatus().status === "open";

// ─── Topic builders — mirrors of backend-logic/realtimeArch/realtimeContract.js
export const roraTopics = Object.freeze({
  inbox: () => "inbox",
  messagesUnread: () => "messages.unread",
  profileActivity: () => "profile.activity",
  messagesThread: (threadId) => `messages.thread:${threadId}`,
  // Release 2.2.19q (list 01 item 6): who is typing in a Main thread. Its own
  // topic, so a keystroke never rings the thread's doorbell (no rereads).
  messagesTyping: (threadId) => (threadId == null || threadId === "" ? null : `messages.typing:${threadId}`),
  // Refinement list 03 part 2: this account's Main calls changed (self-scoped,
  // no parameter), and one of its held texts was decided.
  callsIncoming: () => "calls.incoming",
  heldText: () => "held.text",
  lookIntoThread: (threadId) => `lookinto.thread:${threadId}`,
  verseConfig: (verseId) => `verse.config:${verseId}`,
  // Release 2.2.19k (contract S5). The contract names the events, not their topics; these follow the stream's own
  // naming, where a topic is the flow and the event its last word (`verse.config:<id>` rings "verse.config.invalidated"):
  // "posts.publication.changed" to the poster, "verse.feed.changed" to a Verse's members.
  postsPublication: () => "posts.publication",
  verseFeed: (verseId) => (verseId == null || verseId === "" ? null : `verse.feed:${verseId}`),
  // Refinement list 02 (owner, 22 Nov 2026: live stats in every recipe): a post's numbers changed in this Verse.
  verseStats: (verseId) => (verseId == null || verseId === "" ? null : `verse.stats:${verseId}`),
  verseChat: (verseId, { roomId = null, channelId = null } = {}) => {
    const scope = channelId != null ? `chan-${channelId}` : (roomId != null ? `room-${roomId}` : null);
    return scope ? `verse.chat:${verseId}:${scope}` : null;
  },
  versePresence: (verseId, { roomId = null, channelId = null } = {}) => {
    const scope = channelId != null ? `chan-${channelId}` : (roomId != null ? `room-${roomId}` : null);
    return scope ? `verse.presence:${verseId}:${scope}` : null;
  },
});

/**
 * Bridge one gateway topic onto the callback shape a Supabase call site expects.
 *
 * `onEvent` fires for a delivered event; `onResync` fires when the client must
 * reread — on connect, on reconnect, and when the server dropped a backlog for
 * a slow client. A consumer that treats both the same way is correct, which is
 * why every doorbell call site can pass the same function to both.
 */
function bridge(topic, { onEvent, onResync, onStatus } = {}) {
  if (!topic) {
    onStatus?.("CHANNEL_ERROR");
    return { ok: false, reason: REALTIME_REASON.INVALID_TOPIC, unsubscribe: () => {} };
  }
  const subscription = subscribeRealtime(topic, (payload) => {
    if (payload.type === "event") {
      onStatus?.("SUBSCRIBED");
      onEvent?.(payload);
      return;
    }
    if (payload.type === "resync") {
      onStatus?.("SUBSCRIBED");
      onResync?.(payload);
      return;
    }
    if (payload.type === "refused") {
      // A refusal is authoritative and permanent for this session's state —
      // membership was revoked, the thread closed, the capability withdrawn.
      // Reported as CHANNEL_ERROR so existing call sites fall back to polling.
      onStatus?.("CHANNEL_ERROR");
    }
  });
  if (!subscription.ok) onStatus?.("CLOSED");
  return subscription;
}

// ─── Signal flows (doorbells) ────────────────────────────────────────────────

/** Inbox badge. `onInsert` keeps its name so `useMainInbox` needs no edit. */
export function subscribeToInbox({ onInsert, onStatus } = {}) {
  return bridge(roraTopics.inbox(), { onEvent: onInsert, onResync: onInsert, onStatus });
}

/**
 * Messages unread badge.
 *
 * `onSignal` was called with `{ source, threadId }` under Supabase and the sole
 * consumer discarded both, so it is called with nothing here. The badge rereads
 * `/messages/unread-summary`, which is the authority for the number.
 */
export function subscribeToMessageSignals({ onSignal, onStatus } = {}) {
  return bridge(roraTopics.messagesUnread(), { onEvent: onSignal, onResync: onSignal, onStatus });
}

/** This account's own activity feed. A doorbell; the read applies the privacy filter. */
export function subscribeToProfileActivity({ onChanged, onStatus } = {}) {
  return bridge(roraTopics.profileActivity(), { onEvent: onChanged, onResync: onChanged, onStatus });
}

// ─── Threads ─────────────────────────────────────────────────────────────────

/**
 * A message thread.
 *
 * Main threads deliver CONTENT: `onInsert` receives `{ new: <message> }`, shaped
 * so that `toMainMessage(payload.new)` — which already accepts this vocabulary —
 * works unchanged. Look Into threads are doorbells and call `onUpdate`, which is
 * what that call site already does with its cursor refetch.
 */
export function subscribeToThreadInserts({ threadId, mode = "main", onInsert, onUpdate, onDelete, onStatus } = {}) {
  // The legacy call-site shape includes onDelete. Gateway thread-change
  // doorbells intentionally converge edits/deletes/read markers through the
  // authoritative onUpdate reread, so retain the accepted option without using
  // it as a second transport semantic.
  void onDelete;
  if (!threadId) {
    onStatus?.("CHANNEL_ERROR");
    return { ok: false, reason: "missing_thread_id", unsubscribe: () => {} };
  }
  const isMain = mode === "main";
  const topic = isMain ? roraTopics.messagesThread(threadId) : roraTopics.lookIntoThread(threadId);

  return bridge(topic, {
    onStatus,
    onEvent: (payload) => {
      const message = payload?.data?.message || null;
      if (isMain && message) {
        // The Rora application message, in the shape the consumer's normalizer
        // already reads. `payload.new` keeps the Supabase-era field name so the
        // call site body does not change.
        onInsert?.({ new: message, eventType: "INSERT" });
        return;
      }
      // Anything else on a thread — an edit, a delete, a Look Into message — is
      // a doorbell, and the consumer's `onUpdate` already refetches.
      onUpdate?.({ eventType: "UPDATE" });
    },
    // The reason says which: "connected" (the stream opened or reopened) or
    // "subscribed" (this thread joined a stream already open).
    onResync: (payload) => { onUpdate?.({ eventType: "RESYNC", reason: payload?.reason ?? null }); },
  });
}

/**
 * Typing in a Main thread (release 2.2.19q, list 01 item 6).
 *
 * Event `messages.typing` on `messages.typing:<threadId>` carries
 * `{ threadId, userId, displayName, typing, expiresInMs }`; `onTyping` gets that
 * data. Deliberately NOT the thread topic: a typing signal is not a change to
 * the thread, and must never make the conversation reread. A resync is not
 * passed on (typing is momentary: a missed signal expires on its own), and a
 * server without the topic refuses it, which is silent here.
 */
export function subscribeToThreadTyping({ threadId, onTyping, onResync, onStatus } = {}) {
  return bridge(roraTopics.messagesTyping(threadId), {
    onStatus,
    // Refinement list 03 A1: a reconnect, a resume or a dropped backlog may have
    // lost a "stopped typing"; who is typing is unknown until their next ping
    // (every 3 s while they type), so the caller clears it.
    onResync: () => onResync?.(),
    onEvent: (payload) => {
      if (payload?.event && payload.event !== "messages.typing") return;
      const data = payload?.data;
      if (!data || typeof data !== "object") return;
      if (String(data.threadId ?? threadId) !== String(threadId)) return;
      onTyping?.(data);
    },
  });
}

/**
 * Refinement list 03 part 2: a doorbell for this account's Main calls.
 * `calls.incoming.changed` `{ callId, threadId, state }` (state: ringing |
 * waiting | answered | ended): a new ring to the callees, every other change to
 * every member. `onChanged(data)` rereads `GET /calls/incoming` (and
 * `/calls/active` for that thread); it never renders from the payload. A resync
 * (connect, reconnect, a dropped backlog) is passed on as `onResync`. A server
 * without the topic refuses it: `onStatus("CHANNEL_ERROR")`, and the caller
 * keeps polling at its old rate (doorbellPoll.js).
 */
export function subscribeToIncomingCalls({ onChanged, onResync, onStatus } = {}) {
  return bridge(roraTopics.callsIncoming(), {
    onStatus,
    onEvent: (payload) => {
      if (payload?.event && payload.event !== "calls.incoming.changed") return;
      onChanged?.(payload?.data && typeof payload.data === "object" ? payload.data : {});
    },
    onResync: (payload) => onResync?.(payload),
  });
}

/** Refinement list 03 part 2: `held.text.changed` `{ heldId, state }`, to the sender only. Reread `GET /held-text`. */
export function subscribeToHeldText({ onChanged, onResync, onStatus } = {}) {
  return bridge(roraTopics.heldText(), {
    onStatus,
    onEvent: (payload) => {
      if (payload?.event && payload.event !== "held.text.changed") return;
      onChanged?.(payload?.data && typeof payload.data === "object" ? payload.data : {});
    },
    onResync: (payload) => onResync?.(payload),
  });
}

// ─── Verse-scoped flows ──────────────────────────────────────────────────────

/**
 * Verse chat.
 *
 * A doorbell, matching the call site exactly: `chatBlock` already ignores the
 * payload and debounces a full refetch. It also stands its 2.5s poll down on the
 * first DELIVERED event, so this subscription is what finally lets that happen —
 * today the Supabase subscription reports SUBSCRIBED and delivers nothing,
 * because `verse_chat_messages` RLS joins a membership table that is empty.
 */
export function subscribeToVerseChat({ verseId, roomId = null, channelId = null, onChange, onStatus } = {}) {
  return bridge(roraTopics.verseChat(verseId, { roomId, channelId }), {
    onEvent: onChange, onResync: onChange, onStatus,
  });
}

/**
 * Verse chat presence.
 *
 * A doorbell by necessity, not convenience: presence has no TTL column — a
 * member is "active" because `last_seen_at` falls inside a 60-second read
 * window — and the authoritative endpoint additionally re-filters every identity
 * through current membership. A pushed user list would be stale on arrival and
 * would never expire anyone.
 */
export function subscribeToVersePresence({ verseId, roomId = null, channelId = null, onChange, onStatus } = {}) {
  return bridge(roraTopics.versePresence(verseId, { roomId, channelId }), {
    onEvent: onChange, onResync: onChange, onStatus,
  });
}

/**
 * Release 2.2.19k (contract S5): a work finished screening.
 *
 * `posts.publication.changed` reaches the poster with `{ postId, verseId|null, surface, state }` (state: published,
 * held or removed); `verse.feed.changed` rings a Verse's members with `{ verseId, postId, state: "published" }`.
 * Both are doorbells: `onChanged(data)` rereads. A resync is not passed on: an open Verse has just read its list,
 * and its pull to refresh and its watch over works still being checked cover a missed ring.
 */
export function subscribeToPostPublication({ onChanged, onStatus } = {}) {
  return bridge(roraTopics.postsPublication(), { onStatus, onEvent: (payload) => onChanged?.(payload?.data || {}) });
}

export function subscribeToVerseFeed({ verseId, onChanged, onStatus } = {}) {
  return bridge(roraTopics.verseFeed(verseId), { onStatus, onEvent: (payload) => onChanged?.(payload?.data || {}) });
}

/**
 * Refinement list 02 (owner, 22 Nov 2026): "u have to reload the whole verse for one post … all verse recipes".
 *
 * `verse.stats.changed` on `verse.stats:<verseId>` carries `{ verseId, postId, surface, counts? }`; the counts are
 * absolute, and the server coalesces them to one event a second per post. `onChanged(data)` gets that data (a
 * consumer applies `counts` in place, or re-reads that one post when they are absent). `onResync({ reason })` is
 * the stream's own resync (connected, reconnected, subscribed): the consumer decides which of those warrant a quiet
 * re-read of what it shows. A server without the topic refuses it, which is silent here.
 */
export function subscribeToVerseStats({ verseId, onChanged, onResync, onStatus } = {}) {
  return bridge(roraTopics.verseStats(verseId), {
    onStatus,
    onEvent: (payload) => {
      if (payload?.event && payload.event !== "verse.stats.changed") return;
      const data = payload?.data;
      if (!data || typeof data !== "object") return;
      if (data.verseId != null && String(data.verseId) !== String(verseId)) return;
      onChanged?.(data);
    },
    onResync: (payload) => onResync?.({ reason: payload?.reason ?? null }),
  });
}

/**
 * Owner config invalidation.
 *
 * The Supabase version subscribed to an opaque HMAC capability topic obtained
 * from a server endpoint. The gateway needs no capability token because the
 * subscription itself is owner-authorized server-side — but the payload keeps
 * exactly the same discipline: a revision number, never configuration.
 */
export function subscribeToVerseConfig({ verseId, onInvalidated, onStatus } = {}) {
  return bridge(roraTopics.verseConfig(verseId), {
    onStatus,
    onEvent: (payload) => onInvalidated?.(payload?.data || {}),
    // A reconnect must refetch: the existing controller already treats
    // SUBSCRIBED as "refetch with reason initial_subscribe/reconnect", and this
    // is that same recovery.
    onResync: () => onInvalidated?.({ reason: "reconnect" }),
  });
}
