import { getSupabaseClient, isSupabaseConfigured } from "../../lib/supabaseClient.js";
import { ensureRealtimeToken, getRealtimeDebugSnapshot } from "../../messages/lib/realtimeAdapter.js";

export function getProfileRealtimeEnabled() {
  return String(import.meta.env.VITE_PROFILE_ACTIVITY_ENABLE_REALTIME || "").trim() === "1";
}

export function getProfileRealtimeDebugSnapshot() {
  const base = getRealtimeDebugSnapshot();
  return {
    enabled: getProfileRealtimeEnabled(),
    supabaseConfigured: isSupabaseConfigured(),
    bridge: base,
  };
}

function pushWindowDebug(entry) {
  if (typeof window === "undefined") return;
  try {
    const key = "__roraProfileRealtimeDebug";
    const current = window[key] || { events: [] };
    const nextEvents = Array.isArray(current.events) ? [...current.events, entry] : [entry];
    while (nextEvents.length > 200) nextEvents.shift();
    window[key] = {
      ...current,
      events: nextEvents,
      last: entry,
      snapshot: getProfileRealtimeDebugSnapshot(),
    };
  } catch {
    // no-op
  }
}

export function subscribeToProfileActivityInserts({
  enabled,
  onFriendInsert,
  onConnectorInsert,
  onVerseInsert,
  onStatus,
  onDebug,
}) {
  const emitDebug = (event, extra = {}) => {
    const payload = {
      event,
      at: new Date().toISOString(),
      ...extra,
    };
    pushWindowDebug(payload);
    if (typeof onDebug === "function") onDebug(payload);
  };

  emitDebug("preflight", {
    enabled: Boolean(enabled),
    supabaseConfigured: isSupabaseConfigured(),
  });

  if (!enabled) {
    emitDebug("preflight_failed", { reason: "disabled" });
    return { ok: false, reason: "disabled", unsubscribe: () => {} };
  }

  if (!isSupabaseConfigured()) {
    emitDebug("preflight_failed", { reason: "not_configured" });
    return { ok: false, reason: "not_configured", unsubscribe: () => {} };
  }

  const supabase = getSupabaseClient();
  if (!supabase) {
    emitDebug("preflight_failed", { reason: "client_unavailable" });
    return { ok: false, reason: "client_unavailable", unsubscribe: () => {} };
  }

  let cancelled = false;
  let friendChannel = null;
  let connectorChannel = null;
  let verseChannel = null;

  const setup = async () => {
    emitDebug("setup_start");

    const token = await ensureRealtimeToken();
    if (cancelled) return;

    if (!token) {
      emitDebug("token_unavailable");
      if (typeof onStatus === "function") onStatus({ kind: "token", status: "TOKEN_UNAVAILABLE" });
      return;
    }

    const stamp = Date.now();

    friendChannel = supabase
      .channel(`profile-friends-activity-${stamp}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "friend_activity_events",
        },
        (payload) => {
          emitDebug("friend_insert", { id: payload?.new?.id || null });
          if (typeof onFriendInsert === "function") onFriendInsert(payload);
        }
      )
      .subscribe((status) => {
        emitDebug("friend_channel_status", { status: String(status || "") });
        if (status === "CHANNEL_ERROR") {
          void ensureRealtimeToken();
        }
        if (typeof onStatus === "function") onStatus({ kind: "friend", status });
      });

    connectorChannel = supabase
      .channel(`profile-connector-activity-${stamp}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "connector_activity",
        },
        (payload) => {
          emitDebug("connector_insert", { id: payload?.new?.id || null });
          if (typeof onConnectorInsert === "function") onConnectorInsert(payload);
        }
      )
      .subscribe((status) => {
        emitDebug("connector_channel_status", { status: String(status || "") });
        if (status === "CHANNEL_ERROR") {
          void ensureRealtimeToken();
        }
        if (typeof onStatus === "function") onStatus({ kind: "connector", status });
      });

    verseChannel = supabase
      .channel(`profile-verse-activity-${stamp}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "user_verse_activity_events",
        },
        (payload) => {
          emitDebug("verse_insert", { id: payload?.new?.id || null });
          if (typeof onVerseInsert === "function") onVerseInsert(payload);
        }
      )
      .subscribe((status) => {
        emitDebug("verse_channel_status", { status: String(status || "") });
        if (status === "CHANNEL_ERROR") {
          void ensureRealtimeToken();
        }
        if (typeof onStatus === "function") onStatus({ kind: "verse", status });
      });
  };

  void setup();

  return {
    ok: true,
    reason: "subscribed",
    unsubscribe: () => {
      cancelled = true;
      emitDebug("unsubscribe");
      try {
        if (friendChannel) supabase.removeChannel(friendChannel);
      } catch {
        // no-op
      }
      try {
        if (connectorChannel) supabase.removeChannel(connectorChannel);
      } catch {
        // no-op
      }
      try {
        if (verseChannel) supabase.removeChannel(verseChannel);
      } catch {
        // no-op
      }
    },
  };
}
