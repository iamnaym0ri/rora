import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "../../axios.jsx";
import toast from "react-hot-toast";
import { subscribeToInbox, subscribeToMessageSignals } from "../lib/roraRealtimeAdapter.js";
import { getInboxActionResolvedText, isActionableStatus } from "./inboxEventRegistry.js";
import { createInboxApi } from "./inboxApi.js";
import {
  canRetryAfterRefresh,
  compareInboxRows,
  isConversationRow,
  isSnapshotProblem,
  legacyEventId,
  mergeInboxRows,
  rowAfterAcknowledge,
  rowAfterRead,
  rowIsUnread,
  shouldAcknowledgeOnOpen,
} from "./inboxRows.js";

const PAGE_LIMIT = 50;
// The most rows one v2 read returns: a quiet re-read covers what is on screen
// up to this many, so the rows shown are replaced by fresh ones in one go.
const REREAD_LIMIT_MAX = 100;
// Floor, not delivery: the Rora gateway pushes the badge doorbell in realtime.
// A dropped channel degrades to "up to a minute late", never to "silent".
const BADGE_POLL_MS = 60000;
// A burst of messages rings the doorbells many times: one re-read per burst.
const DOORBELL_COALESCE_MS = 300;
// v2 action tokens expire after 15 minutes; one older than this is renewed by a
// re-read before an action instead of being sent to fail.
const TOKEN_FRESH_MS = 14 * 60 * 1000;

const CHANGED_TEXT = "New activity arrived, so nothing was changed.";

/**
 * The snapshot under a section's rows is replaced by a fresh one: rows the
 * fresh answer covers are exactly its rows (gone ones leave, moved ones move);
 * rows shown beyond its window (more than one read returns) stay below it.
 */
function replaceWindow(shown, fresh, freshHasMore) {
  if (!freshHasMore || fresh.length === 0) return fresh;
  const last = fresh[fresh.length - 1];
  const freshIds = new Set(fresh.map((row) => String(row.id)));
  const older = shown.filter((row) => !freshIds.has(String(row.id)) && compareInboxRows(row, last) > 0);
  return mergeInboxRows(fresh, older);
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

  // One request client per signed-in account. Its answers name their account
  // and a late one for another account is dropped (inboxRows.normalizeInboxPage).
  const api = useMemo(() => createInboxApi(axios, { account: userId }), [userId]);
  const apiRef = useRef(api);
  apiRef.current = api;

  const cursorRef = useRef(null);
  // The newest list answer's action token (v2): it covers every authorized item
  // of that snapshot, every section and page, so any shown row can be acted on.
  const tokenRef = useRef(null);
  const countsRef = useRef(null);
  const modeRef = useRef("v2");
  const eventsRef = useRef(events);
  eventsRef.current = events;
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

  const setPending = useCallback((itemIds, pending) => {
    const keys = (Array.isArray(itemIds) ? itemIds : [itemIds]).map(String);
    setPendingById((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const key of keys) {
        if (pending && !next[key]) { next[key] = true; changed = true; }
        if (!pending && next[key]) { delete next[key]; changed = true; }
      }
      return changed ? next : prev;
    });
  }, []);

  const applyCounts = useCallback((counts) => {
    if (!counts) return;
    countsRef.current = counts;
    setUnreadCount(counts.count);
  }, []);

  const fetchUnreadCount = useCallback(async () => {
    const client = apiRef.current;
    if (!client.account) return;
    try {
      const result = await client.counts();
      if (result.stale || client !== apiRef.current) return;
      applyCounts(result.counts);
    } catch {
      // keep previous count to avoid badge flicker on transient failures
    }
  }, [applyCounts]);

  // How many rows a quiet re-read asks for: what is on screen, at least a page.
  const rereadLimit = useCallback(
    () => Math.min(REREAD_LIMIT_MAX, Math.max(PAGE_LIMIT, eventsRef.current.length)),
    []
  );

  const fetchInbox = useCallback(async ({
    reset = false,
    filterOverride = null,
    silent = false,
    limit = PAGE_LIMIT,
  } = {}) => {
    const client = apiRef.current;
    if (!client.account) return null;
    const selectedFilter = filterOverride || filterRef.current;
    const seq = reset ? ++resetSeqRef.current : resetSeqRef.current;
    const startCursor = reset ? null : cursorRef.current;
    // Still the answer the list is waiting for: the same account and section,
    // the newest reset, or a page from where the list still ends.
    const lands = () => client === apiRef.current && selectedFilter === filterRef.current
      && (reset ? seq === resetSeqRef.current : cursorRef.current === startCursor);

    if (reset) {
      if (!silent) setLoading(true);
    } else {
      setLoadingMore(true);
    }

    try {
      const page = await client.list({ filter: selectedFilter, cursor: startCursor, limit });
      // Another account's answer (a late reply across a switch) is never shown.
      if (page.stale || client !== apiRef.current) return null;
      if (page.snapshotToken) tokenRef.current = { token: page.snapshotToken, at: Date.now() };
      if (page.counts) applyCounts(page.counts);

      if (!lands()) {
        // A section swiped past while it loaded: keep its answer for when it
        // is back, never over the section on screen.
        if (reset && selectedFilter !== filterRef.current) {
          sectionMemoryRef.current.set(selectedFilter, { events: page.rows, hasMore: page.hasMore, cursor: page.nextCursor });
        }
        return page;
      }

      const sameSection = rowsFilterRef.current === selectedFilter && modeRef.current === page.mode;
      rowsFilterRef.current = selectedFilter;
      modeRef.current = page.mode;
      setEvents((prev) => {
        if (!sameSection) return page.rows;
        return reset ? replaceWindow(prev, page.rows, page.hasMore) : mergeInboxRows(prev, page.rows);
      });
      cursorRef.current = page.nextCursor;
      setHasMore(page.hasMore);
      setError("");
      return page;
    } catch (err) {
      if (client !== apiRef.current) return null;
      if (!reset && isSnapshotProblem(err)) {
        // The cursor's snapshot no longer holds (expired, or another section):
        // read again from the top, as many rows as are shown plus a page.
        cursorRef.current = null;
        return fetchInboxRef.current?.({
          reset: true,
          filterOverride: selectedFilter,
          silent: true,
          limit: Math.min(REREAD_LIMIT_MAX, eventsRef.current.length + PAGE_LIMIT),
        }) ?? null;
      }
      // Background reconciliation should never replace a usable open inbox
      // with an error/empty state after a transient network failure.
      if (!silent && lands()) {
        if (reset) setEvents([]);
        setError(err?.response?.data?.message || "Failed to load inbox.");
        setHasMore(false);
      }
      return null;
    } finally {
      if (reset) {
        // The newest reset ends the loading rows, silent or not: a background
        // re-read that superseded a section's first load is that load now.
        if (seq === resetSeqRef.current) setLoading(false);
      } else {
        setLoadingMore(false);
      }
    }
  }, [applyCounts]);

  useEffect(() => { openRef.current = open; }, [open]);
  useEffect(() => { fetchInboxRef.current = fetchInbox; }, [fetchInbox]);

  /** The section on screen, read again quietly (its rows stay while it loads). */
  const rereadSection = useCallback(
    () => fetchInbox({ reset: true, filterOverride: filterRef.current, silent: true, limit: rereadLimit() }),
    [fetchInbox, rereadLimit]
  );

  const refreshInbox = useCallback(async () => {
    const shown = eventsRef.current.length > 0 && rowsFilterRef.current === filterRef.current;
    await Promise.all([
      fetchInbox({ reset: true, silent: shown, limit: shown ? rereadLimit() : PAGE_LIMIT }),
      fetchUnreadCount(),
    ]);
  }, [fetchInbox, fetchUnreadCount, rereadLimit]);

  /**
   * Send one explicit action. An expired or rejected snapshot is renewed by a
   * re-read, and the action is sent again only if it would still act on
   * exactly what the user saw (inboxRows.canRetryAfterRefresh): never on newer
   * messages they have not seen.
   */
  const runAction = useCallback(async (action, targetRows) => {
    const client = apiRef.current;
    if (!client.account) return { ok: false, stale: true };
    const intended = targetRows.map((row) => ({ id: String(row.id), activityId: row.activityId }));
    const seenRows = eventsRef.current;
    const seenCounts = countsRef.current;
    const send = () => client.act(action, { snapshotToken: tokenRef.current?.token || null, rows: targetRows });
    const tokenUsable = () => client.mode !== "v2"
      || (tokenRef.current && Date.now() - tokenRef.current.at < TOKEN_FRESH_MS);
    try {
      if (tokenUsable()) {
        await send();
        return { ok: true };
      }
    } catch (err) {
      if (client !== apiRef.current) return { ok: false, stale: true };
      if (client.mode !== "v2" || !isSnapshotProblem(err)) return { ok: false };
    }
    const page = await rereadSection();
    if (client !== apiRef.current) return { ok: false, stale: true };
    if (!page || page.stale || !page.snapshotToken) return { ok: false };
    if (!canRetryAfterRefresh({ action, intended, seenRows, seenCounts, freshRows: page.rows, freshCounts: page.counts })) {
      return { ok: false, changed: true };
    }
    try {
      await send();
      return { ok: true, retried: true };
    } catch {
      return { ok: false };
    }
  }, [rereadSection]);

  // After an action: the rows and counts as the server now has them (a grouped
  // row's count is never decremented by hand).
  const settleAfter = useCallback((result, failureText) => {
    void fetchUnreadCount();
    if (result.ok) {
      if (openRef.current) void rereadSection();
      return true;
    }
    if (result.stale) return false;
    // Put back what the optimistic change took away (unless the re-read that
    // found the change already did).
    if (!result.changed) void rereadSection();
    if (failureText) toast.error(result.changed ? CHANGED_TEXT : failureText);
    return false;
  }, [fetchUnreadCount, rereadSection]);

  const rowById = useCallback((itemId) => {
    const key = String(itemId);
    return eventsRef.current.find((row) => String(row?.id) === key) || null;
  }, []);

  /** A tap on a row: acknowledged (an event is read; a conversation's messages are not). */
  const acknowledgeEvent = useCallback(async (itemId) => {
    const target = rowById(itemId);
    if (!target || !shouldAcknowledgeOnOpen(target)) return true;
    const key = String(target.id);
    setEvents((prev) => prev.map((row) => (String(row?.id) === key ? rowAfterAcknowledge(row) : row)));
    const result = await runAction("ack", [target]);
    // The tap already went where the row points: a failed acknowledgement only
    // leaves the row as it was, silently.
    return settleAfter(result, null);
  }, [rowById, runAction, settleAfter]);

  /** The user's explicit Mark read: an event is read; a conversation is read up to the message seen. */
  const markEventRead = useCallback(async (itemId) => {
    const target = rowById(itemId);
    const key = String(itemId);
    if (!target || pendingById[key]) return false;
    if (!rowIsUnread(target) || isActionableStatus(target.status)) return true;

    const dropFromList = filterRef.current === "unread";
    setPending(key, true);
    setEvents((prev) => (dropFromList
      ? prev.filter((row) => String(row?.id) !== key)
      : prev.map((row) => (String(row?.id) === key ? rowAfterRead(row) : row))));
    try {
      const result = await runAction("read", [target]);
      return settleAfter(result, isConversationRow(target)
        ? "Couldn't mark the conversation read. Try again."
        : "Couldn't mark it read. Try again.");
    } finally {
      setPending(key, false);
    }
  }, [pendingById, rowById, runAction, setPending, settleAfter]);

  /** Explicit Mark all read: every item of the snapshot, loaded or not; requests stay actionable. */
  const markAllRead = useCallback(async () => {
    const rows = eventsRef.current;
    if ((countsRef.current?.count || 0) <= 0 && !rows.some(rowIsUnread)) return true;
    if (filterRef.current === "unread") {
      setEvents((prev) => prev.filter((row) => isActionableStatus(row?.status)));
    } else {
      setEvents((prev) => prev.map((row) => rowAfterRead(row)));
    }
    const result = await runAction("read-all", rows);
    return settleAfter(result, "Couldn't mark everything read. Try again.");
  }, [runAction, settleAfter]);

  /** Dismiss: hidden from the inbox, never read; later activity brings a conversation back. */
  const dismissEvent = useCallback(async (itemId) => {
    const target = rowById(itemId);
    const key = String(itemId);
    if (!target || pendingById[key]) return false;

    setPending(key, true);
    setEvents((prev) => prev.filter((row) => String(row?.id) !== key));
    try {
      const result = await runAction("dismiss", [target]);
      return settleAfter(result, "Couldn't dismiss it. Try again.");
    } finally {
      setPending(key, false);
    }
  }, [pendingById, rowById, runAction, setPending, settleAfter]);

  const actOnEvent = useCallback(async (itemId, action) => {
    const target = rowById(itemId);
    const key = String(itemId);
    const eventId = legacyEventId(target);
    if (!target || !eventId || pendingById[key]) return false;
    if (!isActionableStatus(target.status)) return true;

    const actorHandle = target.actor_username ? `@${target.actor_username}` : "this user";
    // Per-event text. This used to hardcode "friend request" for every
    // actionable row, so declining a Verse invite flashed "You rejected
    // @someone's friend request." before the refetch corrected it.
    const fallbackMessage = getInboxActionResolvedText(target.event_type, action, actorHandle);
    const now = new Date().toISOString();
    const shouldDrop = filterRef.current === "unread" || filterRef.current === "requests";

    setPending(key, true);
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

    try {
      // Requests keep their own route: v2 rows carry the numeric `eventId` for it.
      const response = await axios.post("/rora/main/inbox/action", { eventId, action });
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
      setPending(key, false);
    }
  }, [fetchUnreadCount, pendingById, refreshInbox, rowById, setPending]);

  const dismissBatch = useCallback(async (itemIds) => {
    if (!Array.isArray(itemIds) || !itemIds.length) return false;
    const keys = itemIds.map(String);
    const targets = eventsRef.current.filter((row) => keys.includes(String(row?.id)));
    if (!targets.length) return false;

    setEvents((prev) => prev.filter((row) => !keys.includes(String(row?.id))));
    const result = await runAction("dismiss", targets);
    return settleAfter(result, targets.length === 1 ? "Couldn't dismiss it. Try again." : "Couldn't dismiss them. Try again.");
  }, [runAction, settleAfter]);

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

  // Doorbells (content-free): inbox activity, message activity (a conversation's
  // unread count changes when it is read elsewhere or a message arrives), the
  // app coming back to the foreground. Each re-reads the counts, and the rows
  // when the inbox is on screen; a burst is coalesced into one re-read.
  useEffect(() => {
    if (!userId) return undefined;
    let timer = 0;
    const ring = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        fetchUnreadCount();
        if (openRef.current) {
          fetchInboxRef.current?.({
            reset: true,
            silent: true,
            limit: Math.min(REREAD_LIMIT_MAX, Math.max(PAGE_LIMIT, eventsRef.current.length)),
          });
        }
      }, DOORBELL_COALESCE_MS);
    };

    setRealtimeState("connecting");
    const inboxSub = subscribeToInbox({
      onStatus: (status) => {
        const key = String(status || "").trim().toUpperCase();
        if (key === "SUBSCRIBED") setRealtimeState("on");
        else if (key === "CHANNEL_ERROR" || key === "TIMED_OUT" || key === "CLOSED") {
          setRealtimeState("off");
        }
      },
      // Re-read rather than incrementing from the payload: the count is exact
      // on the server, and an emitter may dedupe and write nothing at all.
      onInsert: ring,
    });
    const messagesSub = subscribeToMessageSignals({ onSignal: ring });
    const onVisible = () => { if (document.visibilityState === "visible") ring(); };
    document.addEventListener("visibilitychange", onVisible);

    if (!inboxSub.ok) {
      setRealtimeState(inboxSub.reason === "not_configured" ? "unavailable" : "off");
    }

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      inboxSub.unsubscribe();
      messagesSub.unsubscribe();
      setRealtimeState("off");
    };
  }, [fetchUnreadCount, userId]);

  // Another account never sees this one's rows, counts or tokens (a switch
  // normally remounts the shell; this holds if it does not).
  const rowsUserRef = useRef(userId);
  useEffect(() => {
    if (rowsUserRef.current === userId) return;
    rowsUserRef.current = userId;
    sectionMemoryRef.current = new Map();
    cursorRef.current = null;
    tokenRef.current = null;
    countsRef.current = null;
    setEvents([]);
    setHasMore(false);
    setUnreadCount(0);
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
    fetchInbox({
      reset: true,
      filterOverride: filter,
      silent: quiet,
      limit: quiet ? Math.min(REREAD_LIMIT_MAX, Math.max(PAGE_LIMIT, remembered?.events?.length || shownCountRef.current)) : PAGE_LIMIT,
    });
  }, [fetchInbox, filter, open]);

  useEffect(() => {
    if (!open) return undefined;
    const interval = setInterval(() => {
      fetchInbox({ reset: true, filterOverride: filter, silent: true, limit: rereadLimit() });
      fetchUnreadCount();
    }, 25000);
    return () => clearInterval(interval);
  }, [fetchInbox, fetchUnreadCount, filter, open, rereadLimit]);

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
    acknowledgeEvent,
    markEventRead,
    markAllRead,
    dismissEvent,
    dismissBatch,
    actOnEvent,
  };
}
