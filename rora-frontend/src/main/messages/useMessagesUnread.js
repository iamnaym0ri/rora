import { useCallback, useEffect, useState } from "react";
import axios from "../../axios.jsx";
import { getRealtimeEnabled, subscribeToMessageSignals } from "./lib/realtimeAdapter.js";

const POLL_MS = 20000;

/**
 * Unread message counts for the Messages dock badge.
 *
 * DMs and Look Into deliberately stay OUT of the inbox — a conversation
 * belongs in the conversation. The badge is how they announce themselves
 * instead, and nothing served it before: the dock button had no badge, and
 * the backend's `countUnreadThreads` had no route.
 *
 * Realtime first, poll as the floor. Messages already had realtime for the
 * thread you have OPEN; this covers the threads you do not, via the
 * recipient-scoped `message_unread_signals` doorbell. The signal only says
 * "something changed" — the number always comes from `/unread-summary`, which
 * is the authority and is proven exact against SQL ground truth. Realtime
 * therefore removes latency without becoming a second, drifting source.
 *
 * `direct` and `lookInto` are returned separately so a caller can badge the
 * two rails independently; `total` is what the dock shows.
 */
export default function useMessagesUnread({ enabled = true, userId = null } = {}) {
  const [counts, setCounts] = useState({ direct: 0, lookInto: 0, total: 0 });

  const refresh = useCallback(async () => {
    try {
      const res = await axios.get("/rora/main/messages/unread-summary");
      const direct = Math.max(0, Number(res.data?.direct || 0));
      const lookInto = Math.max(0, Number(res.data?.lookInto || 0));
      setCounts({ direct, lookInto, total: direct + lookInto });
    } catch {
      // Keep the previous counts. A transient failure must not blank a badge
      // that is telling the truth.
    }
  }, []);

  // The poll is deliberately KEPT rather than replaced. A realtime channel can
  // fail to connect, have its token expire, or be dropped by a flaky network,
  // and every one of those fails silently — so the worst case has to be "the
  // badge is a few seconds late", never "the badge never updates again".
  useEffect(() => {
    if (!enabled) return undefined;
    refresh();
    const interval = setInterval(refresh, POLL_MS);
    return () => clearInterval(interval);
  }, [enabled, refresh]);

  useEffect(() => {
    if (!enabled || !userId || !getRealtimeEnabled()) return undefined;
    const sub = subscribeToMessageSignals({
      userId,
      enabled: true,
      // Re-read rather than incrementing from the payload: a signal fires per
      // recipient per message, but the badge counts unread MESSAGES per seat,
      // and a read elsewhere can lower the number between signals. Counting
      // doorbell rings would drift.
      onSignal: () => { refresh(); },
    });
    return () => sub.unsubscribe();
  }, [enabled, refresh, userId]);

  return { ...counts, refreshMessagesUnread: refresh };
}
