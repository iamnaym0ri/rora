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
import { coalesceRings } from "../../platform/coalesceRings.js";

export { suspendRealtime, resumeRealtime, closeRealtime, realtimeDebugSnapshot, realtimeStatus, REALTIME_REASON };

// ─── Topic builders — mirrors of backend-logic/realtimeArch/realtimeContract.js
export const roraTopics = Object.freeze({
  inbox: () => "inbox",
  messagesUnread: () => "messages.unread",
  profileActivity: () => "profile.activity",
  messagesThread: (threadId) => `messages.thread:${threadId}`,
  lookIntoThread: (threadId) => `lookinto.thread:${threadId}`,
  verseConfig: (verseId) => `verse.config:${verseId}`,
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
 *
 * Doorbell rereads are kept THREAD_DOORBELL_SPACING_MS apart. A doorbell
 * carries no content, so rings that come together are one reread
 * (platform/coalesceRings: the first ring is answered at once, later ones fold
 * into one trailing reread, none is dropped). This caps what another client
 * can cost: the website's old read loop rang every subscriber of a thread about
 * once every 0.8 s, and each ring reread the thread and the thread list, about
 * 2.8 requests a second per phone (8B integration test). A new Main message is
 * content, not a doorbell, and is never held.
 */
export const THREAD_DOORBELL_SPACING_MS = 2000;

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
  const reread = coalesceRings((change) => { onUpdate?.(change); }, { spacingMs: THREAD_DOORBELL_SPACING_MS });

  const subscription = bridge(topic, {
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
      // Anything else on a thread — an edit, a delete, a read marker, a Look
      // Into message — is a doorbell, and the consumer's `onUpdate` already
      // refetches.
      reread({ eventType: "UPDATE" });
    },
    onResync: () => { reread({ eventType: "RESYNC" }); },
  });
  // A trailing reread must not run for a thread that is no longer subscribed.
  return {
    ...subscription,
    unsubscribe: () => {
      reread.cancel();
      subscription.unsubscribe();
    },
  };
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
