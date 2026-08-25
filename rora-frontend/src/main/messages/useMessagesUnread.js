import { useCallback, useEffect, useState } from "react";
import axios from "../../axios.jsx";

const POLL_MS = 20000;

/**
 * Unread message counts for the Messages dock badge.
 *
 * DMs and Look Into deliberately stay OUT of the inbox — a conversation
 * belongs in the conversation. The badge is how they announce themselves
 * instead, and nothing served it before: the dock button had no badge, and
 * the backend's `countUnreadThreads` had no route.
 *
 * `direct` and `lookInto` are returned separately so a caller can badge the
 * two rails independently; `total` is what the dock shows.
 */
export default function useMessagesUnread({ enabled = true } = {}) {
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

  useEffect(() => {
    if (!enabled) return undefined;
    refresh();
    const interval = setInterval(refresh, POLL_MS);
    return () => clearInterval(interval);
  }, [enabled, refresh]);

  return { ...counts, refreshMessagesUnread: refresh };
}
