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

async function fetchRealtimeToken() {
  if (_tokenFetching) return _realtimeToken;
  _tokenFetching = true;
  try {
    const res = await axios.get("/rora/main/realtime/token");
    const { token, expiresAt, ttlSeconds } = res.data || {};
    if (!token) return null;

    _realtimeToken = token;
    _tokenExpiresAt = expiresAt ? new Date(expiresAt).getTime() : Date.now() + (ttlSeconds || 600) * 1000;

    // Set token on supabase realtime connection
    const supabase = getSupabaseClient();
    if (supabase) {
      supabase.realtime.setAuth(_realtimeToken);
    }

    // Schedule refresh at ~75% of TTL
    scheduleTokenRefresh(ttlSeconds || 600);

    return _realtimeToken;
  } catch (err) {
    console.warn("[realtimeAdapter] token fetch failed:", err?.message || err);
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
}) {
  const canTry = Boolean(enabled) && isSupabaseConfigured();
  if (!canTry || !threadId) {
    return {
      ok: false,
      reason: !enabled ? "disabled" : (!threadId ? "missing_thread_id" : "not_configured"),
      unsubscribe: () => {},
    };
  }

  const supabase = getSupabaseClient();
  if (!supabase) {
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
    const token = await ensureRealtimeToken();
    if (cancelled) return;

    if (!token) {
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
          if (typeof onInsert === "function") onInsert(payload);
        }
      )
      .subscribe((status) => {
        if (typeof onStatus === "function") onStatus(status);
      });
  };

  setup();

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
