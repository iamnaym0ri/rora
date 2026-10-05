import { useCallback, useEffect, useRef, useState } from "react";
import axios from "../../axios.jsx";
import toast from "react-hot-toast";
import { subscribeToInbox } from "../lib/roraRealtimeAdapter.js";
import {
  getInboxActionResolvedText,
  isActionableStatus,
  isUnreadLikeStatus,
} from "./inboxEventRegistry.js";
import {
  batchDismissRequest,
  dismissRequestFor,
  GROUPED_REQUEST,
  mergeInboxRows,
  normalizeInboxRows,
} from "./inboxRows.js";

const PAGE_LIMIT = 50;
// Floor, not delivery: the Rora gateway pushes the badge doorbell in realtime.
// A dropped channel degrades to "up to a minute late", never to "silent".
const BADGE_POLL_MS = 60000;

function eventById(rows = [], eventId) {
  const id = String(eventId);
  return rows.find((row) => String(row?.id) === id) || null;
}

export default function useMainInbox({ open = false, userId = null } = {}) {
  const [events, setEvents] = useState([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [unreadCount, setUnreadCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [pendingById, setPendingById] = useState({});
  // "off" | "connecting" | "on" | "unavailable". The poll below remains the
  // delivery floor whenever the gateway flag is off or the stream is down.
  const [realtimeState, setRealtimeState] = useState("off");

  const cursorRef = useRef(null);
  // The realtime effect must depend only on `userId`, or every filter change
  // would tear down and rebuild the channel. These refs let it reach the
  // current fetcher and open-state without taking them as dependencies.
  const openRef = useRef(open);
  const fetchInboxRef = useRef(null);
  // Each section's rows as last shown, in memory for this account only, so
  // swiping or tapping back to a section shows it at once (and keeps its
  // scroll place) while it refreshes quietly (8B §2A; owner: returning
  // somewhere just seen never says "Loading"). `rowsFilterRef` is the section
  // the rows on screen belong to; a late answer for a section no longer on
  // screen only refreshes that section's memory.
  const sectionMemoryRef = useRef(new Map());
  const filterRef = useRef(filter);
  const rowsFilterRef = useRef(filter);
  const resetSeqRef = useRef(0);
  filterRef.current = filter;

  const setPending = useCallback((eventId, pending) => {
    const key = String(eventId);
    setPendingById((prev) => {
      if (pending) return { ...prev, [key]: true };
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const fetchUnreadCount = useCallback(async () => {
    try {
      const res = await axios.get("/rora/main/inbox/unread-count");
      const count = Number(res.data?.count || 0);
      setUnreadCount(Number.isFinite(count) ? Math.max(0, count) : 0);
    } catch {
      // keep previous count to avoid badge flicker on transient failures
    }
  }, []);

  const fetchInbox = useCallback(async ({
    reset = false,
    filterOverride = null,
    silent = false,
  } = {}) => {
    const selectedFilter = filterOverride || filter;
    const seq = reset ? ++resetSeqRef.current : resetSeqRef.current;
    const startCursor = reset ? null : cursorRef.current;
    // Still the answer the list is waiting for: the same section, the newest
    // reset, or a page from where the list still ends.
    const lands = () => selectedFilter === filterRef.current
      && (reset ? seq === resetSeqRef.current : cursorRef.current === startCursor);

    if (reset) {
      if (!silent) setLoading(true);
    } else {
      setLoadingMore(true);
    }

    try {
      const params = {
        limit: PAGE_LIMIT,
        filter: selectedFilter,
        ...(GROUPED_REQUEST || {}),
      };
      // Use cursor for pagination (not offset)
      if (!reset && startCursor) {
        params.cursor = startCursor;
      }

      const res = await axios.get("/rora/main/inbox", { params });
      const rows = normalizeInboxRows(res.data);
      const serverHasMore = res.data?.hasMore === true;
      const nextCursor = res.data?.nextCursor || null;

      if (!lands()) {
        // A section swiped past while it loaded: keep its answer for when it
        // is back, never over the section on screen.
        if (reset && selectedFilter !== filterRef.current) {
          sectionMemoryRef.current.set(selectedFilter, { events: rows, hasMore: serverHasMore, cursor: nextCursor });
        }
        return;
      }

      rowsFilterRef.current = selectedFilter;
      setEvents((prev) => (reset ? rows : mergeInboxRows(prev, rows)));
      cursorRef.current = nextCursor;
      setHasMore(serverHasMore);
      setError("");
    } catch (err) {
      // Background reconciliation should never replace a usable open inbox
      // with an error/empty state after a transient network failure.
      if (!silent && lands()) {
        if (reset) setEvents([]);
        setError(err?.response?.data?.message || "Failed to load inbox.");
        setHasMore(false);
      }
    } finally {
      if (reset) {
        // The newest reset ends the loading rows, silent or not: a background
        // re-read that superseded a section's first load is that load now.
        if (seq === resetSeqRef.current) setLoading(false);
      } else {
        setLoadingMore(false);
      }
    }
  }, [filter]);

  useEffect(() => { openRef.current = open; }, [open]);
  useEffect(() => { fetchInboxRef.current = fetchInbox; }, [fetchInbox]);

  const refreshInbox = useCallback(async () => {
    await Promise.all([
      fetchInbox({ reset: true }),
      fetchUnreadCount(),
    ]);
  }, [fetchInbox, fetchUnreadCount]);

  const markEventRead = useCallback(async (eventId) => {
    const target = eventById(events, eventId);
    const key = String(eventId);
    if (!target || pendingById[key]) return false;
    if (!isUnreadLikeStatus(target.status) || isActionableStatus(target.status)) return true;

    const now = new Date().toISOString();
    const shouldDrop = filter === "unread";
    setPending(eventId, true);

    setEvents((prev) => {
      if (shouldDrop) {
        return prev.filter((row) => String(row?.id) !== key);
      }
      return prev.map((row) => (
        String(row?.id) === key
          ? { ...row, status: "read", read_at: now }
          : row
      ));
    });
    setUnreadCount((prev) => Math.max(0, prev - 1));

    try {
      await axios.post("/rora/main/inbox/read", { eventId: target.id });
      return true;
    } catch {
      await refreshInbox();
      return false;
    } finally {
      setPending(eventId, false);
    }
  }, [events, filter, pendingById, refreshInbox, setPending]);

  const markAllRead = useCallback(async () => {
    const unreadRows = events.filter((row) => String(row?.status || "").toLowerCase() === "unread");
    if (unreadRows.length === 0) return true;

    const now = new Date().toISOString();
    if (filter === "unread") {
      setEvents((prev) => prev.filter((row) => String(row?.status || "").toLowerCase() !== "unread"));
    } else {
      setEvents((prev) => prev.map((row) => (
        String(row?.status || "").toLowerCase() === "unread"
          ? { ...row, status: "read", read_at: now }
          : row
      )));
    }
    setUnreadCount((prev) => Math.max(0, prev - unreadRows.length));

    try {
      await axios.post("/rora/main/inbox/read-all");
      return true;
    } catch {
      await refreshInbox();
      return false;
    }
  }, [events, filter, refreshInbox]);

  const dismissEvent = useCallback(async (eventId) => {
    const target = eventById(events, eventId);
    const key = String(eventId);
    if (!target || pendingById[key]) return false;

    const wasUnread = isUnreadLikeStatus(target.status);
    setPending(eventId, true);
    setEvents((prev) => prev.filter((row) => String(row?.id) !== key));
    if (wasUnread) setUnreadCount((prev) => Math.max(0, prev - 1));

    try {
      await axios.post("/rora/main/inbox/dismiss", dismissRequestFor(target));
      return true;
    } catch {
      await refreshInbox();
      return false;
    } finally {
      setPending(eventId, false);
    }
  }, [events, pendingById, refreshInbox, setPending]);

  const actOnEvent = useCallback(async (eventId, action) => {
    const target = eventById(events, eventId);
    const key = String(eventId);
    if (!target || pendingById[key]) return false;
    if (!isActionableStatus(target.status)) return true;

    const actorHandle = target.actor_username ? `@${target.actor_username}` : "this user";
    // Per-event text. This used to hardcode "friend request" for every
    // actionable row, so declining a Verse invite flashed "You rejected
    // @someone's friend request." before the refetch corrected it.
    const fallbackMessage = getInboxActionResolvedText(target.event_type, action, actorHandle);
    const now = new Date().toISOString();
    const shouldDrop = filter === "unread" || filter === "requests";

    setPending(eventId, true);
    if (shouldDrop) {
      setEvents((prev) => prev.filter((row) => String(row?.id) !== key));
    } else {
      setEvents((prev) => prev.map((row) => (
        String(row?.id) === key
          ? {
              ...row,
              status: "resolved",
              resolved_at: now,
              resolved_message: row?.resolved_message || fallbackMessage,
            }
          : row
      )));
    }
    setUnreadCount((prev) => Math.max(0, prev - 1));

    try {
      const response = await axios.post("/rora/main/inbox/action", {
        eventId: target.id,
        action,
      });
      await fetchUnreadCount();
      toast.success(
        response?.data?.invitationSent
          ? `Invitation sent to ${actorHandle}.`
          : fallbackMessage
      );
      return { ok: true, data: response?.data || null };
    } catch (err) {
      toast.error(
        err?.response?.data?.message
        || err?.response?.data?.error
        || "That action could not be completed."
      );
      await refreshInbox();
      return { ok: false, data: null };
    } finally {
      setPending(eventId, false);
    }
  }, [events, fetchUnreadCount, filter, pendingById, refreshInbox, setPending]);

  const dismissBatch = useCallback(async (eventIds) => {
    if (!Array.isArray(eventIds) || !eventIds.length) return false;
    const keys = eventIds.map(String);
    const targets = events.filter((row) => keys.includes(String(row?.id)));
    if (!targets.length) return false;
    const unreadDelta = targets.filter((row) => isUnreadLikeStatus(row?.status)).length;

    setEvents((prev) => prev.filter((row) => !keys.includes(String(row?.id))));
    if (unreadDelta) setUnreadCount((prev) => Math.max(0, prev - unreadDelta));

    try {
      // Today's `{ eventIds }`; conversation rows go by their group id once
      // the server groups (inboxRows.js).
      await axios.post("/rora/main/inbox/dismiss-batch", batchDismissRequest(targets));
      return true;
    } catch {
      await refreshInbox();
      return false;
    }
  }, [events, refreshInbox]);

  const loadMore = useCallback(async () => {
    if (!hasMore || loading || loadingMore) return;
    await fetchInbox({ reset: false });
  }, [fetchInbox, hasMore, loading, loadingMore]);

  // The badge: realtime first, poll as the floor.
  //
  // The poll is deliberately KEPT rather than replaced. A realtime channel can
  // fail to connect, get its token expired, or be dropped by a flaky network,
  // and the failure is silent — so the worst case has to be "the badge is a
  // few seconds late", never "the badge never updates again". Realtime makes
  // it instant; the interval guarantees it is never wrong for long.
  useEffect(() => {
    fetchUnreadCount();
    const interval = setInterval(fetchUnreadCount, BADGE_POLL_MS);
    return () => clearInterval(interval);
  }, [fetchUnreadCount]);

  useEffect(() => {
    if (!userId) return undefined;

    setRealtimeState("connecting");
    const sub = subscribeToInbox({
      onStatus: (status) => {
        const key = String(status || "").trim().toUpperCase();
        if (key === "SUBSCRIBED") setRealtimeState("on");
        else if (key === "CHANNEL_ERROR" || key === "TIMED_OUT" || key === "CLOSED") {
          setRealtimeState("off");
        }
      },
      onInsert: () => {
        // Re-read rather than incrementing from the payload: the count is
        // "unread + actionable", and an emitter may dedupe against an
        // existing idempotency key and write nothing at all. Trusting the
        // insert event would drift the badge away from the truth.
        fetchUnreadCount();
        // Only refresh the list when it is on screen — an invisible overlay
        // does not need the rows, just the number.
        if (openRef.current) {
          cursorRef.current = null;
          fetchInboxRef.current?.({ reset: true, silent: true });
        }
      },
    });

    if (!sub.ok) {
      setRealtimeState(sub.reason === "not_configured" ? "unavailable" : "off");
    }

    return () => {
      sub.unsubscribe();
      setRealtimeState("off");
    };
  }, [fetchUnreadCount, userId]);

  // Another account never sees this one's rows (a switch normally remounts
  // the shell; this holds if it does not).
  const rowsUserRef = useRef(userId);
  useEffect(() => {
    if (rowsUserRef.current === userId) return;
    rowsUserRef.current = userId;
    sectionMemoryRef.current = new Map();
    cursorRef.current = null;
    setEvents([]);
    setHasMore(false);
  }, [userId]);

  // The section on screen, remembered as it changes (rows, more, cursor).
  useEffect(() => {
    if (rowsUserRef.current !== userId) return;
    sectionMemoryRef.current.set(rowsFilterRef.current, { events, hasMore, cursor: cursorRef.current });
  }, [events, hasMore, userId]);

  const shownCountRef = useRef(0);
  shownCountRef.current = events.length;

  useEffect(() => {
    if (!open) return;
    // A section seen before shows at once and refreshes quietly; so does the
    // section already on screen when the inbox opens again. Only a section
    // never loaded shows the loading rows.
    const remembered = rowsFilterRef.current === filter ? null : sectionMemoryRef.current.get(filter);
    if (remembered) {
      rowsFilterRef.current = filter;
      setEvents(remembered.events);
      setHasMore(remembered.hasMore);
      cursorRef.current = remembered.cursor;
      setError("");
      // Shown now, even if another section's first load is still on its way.
      setLoading(false);
    }
    const quiet = Boolean(remembered) || (rowsFilterRef.current === filter && shownCountRef.current > 0);
    if (!quiet) cursorRef.current = null;
    fetchInbox({ reset: true, filterOverride: filter, silent: quiet });
  }, [fetchInbox, filter, open]);

  useEffect(() => {
    if (!open) return;
    const interval = setInterval(() => {
      cursorRef.current = null;
      fetchInbox({ reset: true, filterOverride: filter, silent: true });
      fetchUnreadCount();
    }, 25000);
    return () => clearInterval(interval);
  }, [fetchInbox, fetchUnreadCount, filter, open]);

  return {
    events,
    filter,
    loading,
    loadingMore,
    error,
    unreadCount,
    hasMore,
    pendingById,
    realtimeState,
    setFilter,
    refreshInbox,
    loadMore,
    markEventRead,
    markAllRead,
    dismissEvent,
    dismissBatch,
    actOnEvent,
  };
}
