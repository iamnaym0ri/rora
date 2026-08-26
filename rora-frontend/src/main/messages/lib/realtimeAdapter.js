import axios from "../../../axios.jsx";
import { getSupabaseClient, isSupabaseConfigured } from "../../lib/supabaseClient.js";

export const DEFAULT_REALTIME_FLAG = false;

export function getRealtimeEnabled() {
  return String(import.meta.env.VITE_MAIN_MESSAGES_ENABLE_REALTIME || "").trim() === "1";
}

// ─── Token management ───────────────────────────────────────────────

let _realtimeToken = null;
let _tokenExpiresAt = 0;
let _refreshTimer = null;
let _tokenFetching = false;
let _lastTokenFetchAt = 0;
let _lastTokenError = "";
let _lastTokenErrorStatus = null;

async function fetchRealtimeToken() {
  if (_tokenFetching) return _realtimeToken;
  _tokenFetching = true;
  try {
    const res = await axios.get("/rora/main/realtime/token");
    const { token, expiresAt, ttlSeconds } = res.data || {};
    if (!token) return null;

    _realtimeToken = token;
    _tokenExpiresAt = expiresAt ? new Date(expiresAt).getTime() : Date.now() + (ttlSeconds || 600) * 1000;
    _lastTokenFetchAt = Date.now();
    _lastTokenError = "";
    _lastTokenErrorStatus = null;

    // Set token on supabase realtime connection
    const supabase = getSupabaseClient();
    if (supabase) {
      supabase.realtime.setAuth(_realtimeToken);
    }

    // Schedule refresh at ~75% of TTL
    scheduleTokenRefresh(ttlSeconds || 600);

    return _realtimeToken;
  } catch (err) {
    _lastTokenErrorStatus = err?.response?.status ?? null;
    const rawMessage = err?.response?.data?.error || err?.response?.data?.message || err?.message || "unknown_error";
    _lastTokenError = String(rawMessage);
    if (import.meta.env.DEV) {
      console.warn("[realtimeAdapter] token fetch failed:", err?.message || err);
    }
    return null;
  } finally {
    _tokenFetching = false;
  }
}

function scheduleTokenRefresh(ttlSeconds) {
  if (_refreshTimer) clearTimeout(_refreshTimer);
  const refreshMs = Math.max(30_000, Math.floor(ttlSeconds * 0.75 * 1000));
  _refreshTimer = setTimeout(() => {
    fetchRealtimeToken().catch(() => {});
  }, refreshMs);
}

function isTokenValid() {
  return _realtimeToken && _tokenExpiresAt > Date.now() + 30_000; // 30s buffer
}

export function getRealtimeDebugSnapshot() {
  return {
    enabled: getRealtimeEnabled(),
    supabaseConfigured: isSupabaseConfigured(),
    hasToken: Boolean(_realtimeToken),
    tokenValid: Boolean(isTokenValid()),
    tokenExpiresAt: _tokenExpiresAt || null,
    tokenLastFetchAt: _lastTokenFetchAt || null,
    tokenLastError: _lastTokenError || "",
    tokenLastErrorStatus: _lastTokenErrorStatus,
  };
}

/**
 * Ensure we have a valid realtime token. Fetches one if missing/expired.
 * Returns the token string or null on failure.
 */
export async function ensureRealtimeToken() {
  if (isTokenValid()) return _realtimeToken;
  return fetchRealtimeToken();
}

/**
 * Clean up token state (call on logout or unmount).
 */
export function clearRealtimeToken() {
  _realtimeToken = null;
  _tokenExpiresAt = 0;
  _lastTokenFetchAt = 0;
  _lastTokenError = "";
  _lastTokenErrorStatus = null;
  if (_refreshTimer) {
    clearTimeout(_refreshTimer);
    _refreshTimer = null;
  }
}

// ─── Subscription ───────────────────────────────────────────────────

/**
 * Subscribe to the viewer's own inbox events.
 *
 * The badge polled every 15s, so a friend request, join request, Verse-post
 * like, comment or mention could sit invisible for that long. This makes all
 * of them land immediately; the poll stays as the fallback, because a dropped
 * channel must degrade to "slightly late", never to "silent".
 *
 * Scoping is belt-and-braces. `inbox_events` RLS
 * (`owner_select USING (user_id = get_app_user_id())`) already scopes the
 * stream on the server — the realtime JWT carries `app_user_id`, which is the
 * exact claim `get_app_user_id()` reads — so a subscriber is only ever sent
 * its own rows. The `filter` is passed anyway so the client does not pay to
 * receive and discard anything.
 *
 * Unlike the message tables, this needs no join: `user_id` IS the recipient.
 * `main_messages` and `dm_messages` carry only `thread_id` and a sender, which
 * is why the Messages badge cannot use this same shape.
 *
 * @returns {{ ok: boolean, reason: string, unsubscribe: () => void }}
 */
export function subscribeToInboxEvents({ userId, enabled = true, onInsert, onStatus }) {
  const noop = { ok: false, reason: "disabled", unsubscribe: () => {} };
  if (!enabled || !userId) return noop;
  if (!isSupabaseConfigured()) return { ...noop, reason: "not_configured" };

  const supabase = getSupabaseClient();
  if (!supabase) return { ...noop, reason: "no_client" };

  let channel = null;
  let cancelled = false;

  (async () => {
    const token = await ensureRealtimeToken();
    if (cancelled) return;
    if (!token) {
      if (typeof onStatus === "function") onStatus("TOKEN_UNAVAILABLE");
      return;
    }

    channel = supabase
      .channel(`main-inbox-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "inbox_events",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          if (typeof onInsert === "function") onInsert(payload);
        }
      )
      .subscribe((status) => {
        // A dropped channel re-mints the token the same way thread channels
        // do; without this an expired JWT silently ends the subscription and
        // the badge quietly falls back to polling forever.
        if (status === "CHANNEL_ERROR") void ensureRealtimeToken();
        if (typeof onStatus === "function") onStatus(status);
      });
  })();

  return {
    ok: true,
    reason: "subscribed",
    unsubscribe: () => {
      cancelled = true;
      try {
        if (channel) supabase.removeChannel(channel);
      } catch {
        // no-op
      }
    },
  };
}

/**
 * Recipient-scoped realtime for the Messages badge.
 *
 * Messages ALREADY have realtime — but only for the thread you have open
 * (`subscribeToThreadInserts` filters `thread_id=eq.<id>`). A badge has to
 * know about threads you are NOT looking at, and neither `main_messages` nor
 * `dm_messages` has a recipient column to filter on. `message_unread_signals`
 * exists to supply that missing coordinate.
 *
 * The payload is a doorbell, never content: the caller re-reads
 * `/messages/unread-summary` for the number. See the migration header for why
 * a table-wide subscription on the message tables was rejected.
 *
 * @returns {{ ok: boolean, reason: string, unsubscribe: () => void }}
 */
export function subscribeToMessageSignals({ userId, enabled = true, onSignal, onStatus }) {
  const noop = { ok: false, reason: "disabled", unsubscribe: () => {} };
  if (!enabled || !userId) return noop;
  if (!isSupabaseConfigured()) return { ...noop, reason: "not_configured" };

  const supabase = getSupabaseClient();
  if (!supabase) return { ...noop, reason: "no_client" };

  let channel = null;
  let cancelled = false;

  (async () => {
    const token = await ensureRealtimeToken();
    if (cancelled) return;
    if (!token) {
      if (typeof onStatus === "function") onStatus("TOKEN_UNAVAILABLE");
      return;
    }

    channel = supabase
      .channel(`main-message-signals-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "message_unread_signals",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          if (typeof onSignal === "function") {
            onSignal({ source: payload?.new?.source || null, threadId: payload?.new?.thread_id || null });
          }
        }
      )
      .subscribe((status) => {
        // Re-mint on a dropped channel, same as the thread and inbox channels.
        // Without this an expired JWT ends the subscription silently and the
        // badge falls back to polling forever with no signal that it did.
        if (status === "CHANNEL_ERROR") void ensureRealtimeToken();
        if (typeof onStatus === "function") onStatus(status);
      });
  })();

  return {
    ok: true,
    reason: "subscribed",
    unsubscribe: () => {
      cancelled = true;
      try {
        if (channel) supabase.removeChannel(channel);
      } catch {
        // no-op
      }
    },
  };
}

export function subscribeToThreadInserts({
  mode,
  threadId,
  enabled,
  onInsert,
  onUpdate,
  onDelete,
  onStatus,
  onDebug,
}) {
  const pushWindowDebug = (entry) => {
    if (typeof window === "undefined") return;
    try {
      const key = "__roraRealtimeDebug";
      const bag = window[key] || { events: [] };
      const nextEvents = Array.isArray(bag.events) ? [...bag.events, entry] : [entry];
      while (nextEvents.length > 200) nextEvents.shift();
      window[key] = {
        ...bag,
        events: nextEvents,
        last: entry,
      };
    } catch {
      // no-op
    }
  };

  const emitDebug = (event, extra = {}) => {
    const payload = {
      event,
      mode: String(mode || "main"),
      threadId: threadId ? String(threadId) : "",
      at: new Date().toISOString(),
      ...extra,
    };
    pushWindowDebug(payload);
    if (typeof onDebug !== "function") return;
    onDebug(payload);
  };

  const supabaseConfigured = isSupabaseConfigured();
  emitDebug("preflight", {
    enabled: Boolean(enabled),
    supabaseConfigured,
  });

  const canTry = Boolean(enabled) && isSupabaseConfigured();
  if (!canTry || !threadId) {
    const reason = !enabled ? "disabled" : (!threadId ? "missing_thread_id" : "not_configured");
    emitDebug("preflight_failed", { reason });
    return {
      ok: false,
      reason,
      unsubscribe: () => {},
    };
  }

  const supabase = getSupabaseClient();
  if (!supabase) {
    emitDebug("preflight_failed", { reason: "client_unavailable" });
    return {
      ok: false,
      reason: "client_unavailable",
      unsubscribe: () => {},
    };
  }

  // Start subscription asynchronously (token fetch may be needed)
  let channel = null;
  let cancelled = false;

  const setup = async () => {
    emitDebug("setup_start");
    const token = await ensureRealtimeToken();
    if (cancelled) return;

    if (!token) {
      const tokenDiag = getRealtimeDebugSnapshot();
      emitDebug("token_unavailable", {
        tokenLastError: tokenDiag.tokenLastError || "",
        tokenLastErrorStatus: tokenDiag.tokenLastErrorStatus,
      });
      if (typeof onStatus === "function") onStatus("TOKEN_UNAVAILABLE");
      return;
    }

    const isMain = String(mode || "main") === "main";
    const table = isMain ? "main_messages" : "dm_messages";
    const channelName = isMain ? `main-messages-${threadId}` : `lookinto-dm-${threadId}`;

    channel = supabase
      .channel(channelName)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table,
          filter: `thread_id=eq.${threadId}`,
        },
        (payload) => {
          const eventType = String(payload?.eventType || "INSERT").toUpperCase();
          emitDebug(eventType.toLowerCase(), {
            messageId: payload?.new?.id || payload?.new?.message_id || payload?.old?.id || payload?.old?.message_id || null,
          });
          if (eventType === "UPDATE" && typeof onUpdate === "function") onUpdate(payload);
          else if (eventType === "DELETE" && typeof onDelete === "function") onDelete(payload);
          else if (eventType === "INSERT" && typeof onInsert === "function") onInsert(payload);
        }
      )
      .subscribe((status) => {
        emitDebug("channel_status", { status: String(status || "") });
        if (typeof onStatus === "function") onStatus(status);
      });
  };

  setup();

  return {
    ok: true,
    reason: "subscribed",
    unsubscribe: () => {
      cancelled = true;
      emitDebug("unsubscribe");
      try {
        if (channel) supabase.removeChannel(channel);
      } catch {
        // no-op
      }
    },
  };
}
