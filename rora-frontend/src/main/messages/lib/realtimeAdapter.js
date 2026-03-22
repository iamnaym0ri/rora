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

export function subscribeToThreadInserts({
  mode,
  threadId,
  enabled,
  onInsert,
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
          event: "INSERT",
          schema: "public",
          table,
          filter: `thread_id=eq.${threadId}`,
        },
        (payload) => {
          emitDebug("insert", {
            messageId: payload?.new?.id || payload?.new?.message_id || null,
          });
          if (typeof onInsert === "function") onInsert(payload);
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
