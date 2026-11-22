import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "../../axios.jsx";
import toast from "react-hot-toast";
import { confirmRora, failRora } from '../../platform/confirmRora.js';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import { parentLinkChanges } from '../settings/parentLinkRuntime.js';
import { realtimeOpen, subscribeToInbox, subscribeToMessageSignals } from "../lib/roraRealtimeAdapter.js";
import { getInboxActionResolvedText, isActionableStatus } from "./inboxEventRegistry.js";
import { createInboxApi } from "./inboxApi.js";
import {
  actionGroups,
  compareInboxRows,
  inboxError,
  isConversationRow,
  isSnapshotProblem,
  legacyEventId,
  mergeInboxRows,
  rowAfterAcknowledge,
  rowAfterRead,
  rowIsUnread,
  shouldAcknowledgeOnOpen,
  withSnapshot,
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

// An action whose snapshot no longer holds (expired after 15 minutes, or
// changed): the inbox is shown as it is now and the user decides again.
const OUT_OF_DATE_TEXT = {
  read: "Your inbox was out of date, so nothing was marked read. It's up to date now.",
  "read-all": "Your inbox was out of date, so nothing was marked read. It's up to date now.",
  dismiss: "Your inbox was out of date, so nothing was dismissed. It's up to date now.",
};
const TOO_MANY_TEXT = "Too many changes at once. Wait a moment and try again.";
const PARTIAL_DISMISS_TEXT = "Some selected items were dismissed. We couldn't confirm the rest. Review your inbox and try again.";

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
  const joinActionsRef = useRef(new Set());
  // "off" | "connecting" | "on" | "unavailable". The poll below remains the
  // delivery floor whenever the gateway flag is off or the stream is down.
  const [realtimeState, setRealtimeState] = useState("off");

  // One request client per signed-in account. Its answers name their account
  // and a late one for another account is dropped (inboxRows.normalizeInboxPage).
  const api = useMemo(() => createInboxApi(axios, { account: userId }), [userId]);
  const apiRef = useRef(api);
  apiRef.current = api;

  const cursorRef = useRef(null);
  const readAllRef = useRef(null);
  // The action token of the answer the section on screen came from (v2). Mark
  // all read is sent under it: the snapshot the user is looking at, which
  // covers every authorized item, every section and page. A row action goes
  // under its own row's token (inboxRows.actionGroups), never a newer one.
  const sectionTokenRef = useRef(null);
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
    const generation = nativeSessionBoundary.capture();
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
      const answer = await client.list({ filter: selectedFilter, cursor: startCursor, limit });
      // Another account's answer (a late reply across a switch) is never shown.
      if (answer.stale || client !== apiRef.current) return null;
      // Every row keeps the snapshot it is shown from, for its actions.
      const page = { ...answer, rows: withSnapshot(answer.rows, answer.snapshotToken) };
      parentLinkChanges.observe(client.account, generation, page.rows);
      if (page.counts) applyCounts(page.counts);

      if (!lands()) {
        // A section swiped past while it loaded: keep its answer for when it
        // is back, never over the section on screen.
        if (reset && selectedFilter !== filterRef.current) {
          sectionMemoryRef.current.set(selectedFilter, { events: page.rows, hasMore: page.hasMore, cursor: page.nextCursor, token: page.snapshotToken });
        }
        return page;
      }

      const sameSection = rowsFilterRef.current === selectedFilter && modeRef.current === page.mode;
      rowsFilterRef.current = selectedFilter;
      modeRef.current = page.mode;
      // A later page shares its first page's observed snapshot (the cursor pins it).
      if (reset) sectionTokenRef.current = page.snapshotToken;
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
   * Send one explicit action, under the snapshot the user saw (contract r2):
   * a row action under its rows' own tokens, Mark all read under the token of
   * the section on screen. An expired or rejected snapshot is never replaced
   * by a fresh one behind the user's back (it could reach newer messages or
   * rows they have not seen): the inbox is read again and shown as it is now,
   * and the action waits for the user to ask again.
   */
  const runAction = useCallback(async (action, targetRows) => {
    const client = apiRef.current;
    if (!client.account) return { ok: false, stale: true };
    const groups = action === "read-all"
      ? [{ snapshotToken: sectionTokenRef.current, rows: targetRows }]
      : actionGroups(targetRows);
    let completedGroups = 0;
    try {
      for (const group of groups) {
        if (client !== apiRef.current) return { ok: false, stale: true };
        await client.act(action, group);
        completedGroups += 1;
      }
      if (client !== apiRef.current) return { ok: false, stale: true };
      return { ok: true };
    } catch (err) {
      if (client !== apiRef.current) return { ok: false, stale: true };
      const partial = completedGroups > 0;
      if (client.mode === "v2" && isSnapshotProblem(err)) return { ok: false, outOfDate: true, partial };
      return { ok: false, tooMany: inboxError(err).status === 429, partial };
    }
  }, []);

  // After an action: the rows and counts as the server now has them (a grouped
  // row's count is never decremented by hand). A failure puts back what the
  // optimistic change took away and says why, in place.
  const settleAfter = useCallback((action, result, failureText) => {
    if (result.stale) return false;
    void fetchUnreadCount();
    if (result.ok) {
      if (openRef.current) void rereadSection();
      return true;
    }
    void rereadSection();
    if (failureText) {
      toast.error(result.partial && action === "dismiss"
        ? PARTIAL_DISMISS_TEXT
        : result.outOfDate ? OUT_OF_DATE_TEXT[action] || failureText : result.tooMany ? TOO_MANY_TEXT : failureText);
    }
    return false;
  }, [fetchUnreadCount, rereadSection]);

  const rowById = useCallback((itemId) => {
    // UI callbacks pass the row they displayed. In particular, a dismissal's
    // exit animation must not replace its observed token with a later row.
    if (itemId && typeof itemId === "object") return itemId;
    const key = String(itemId);
    return eventsRef.current.find((row) => String(row?.id) === key) || null;
  }, []);

  /** A tap on a row: acknowledged (an event is read; a conversation's messages are not). */
  const acknowledgeEvent = useCallback(async (itemId) => {
    if (apiRef.current.account !== Number(userId)) return false;
    const target = rowById(itemId);
    if (!target || !shouldAcknowledgeOnOpen(target)) return true;
    const key = String(target.id);
    setEvents((prev) => prev.map((row) => (String(row?.id) === key ? rowAfterAcknowledge(row) : row)));
    const result = await runAction("ack", [target]);
    // The tap already went where the row points: a failed acknowledgement only
    // leaves the row as it was, silently.
    return settleAfter("ack", result, null);
  }, [rowById, runAction, settleAfter, userId]);

  /** The user's explicit Mark read: an event is read; a conversation is read up to the message seen. */
  const markEventRead = useCallback(async (itemId) => {
    if (apiRef.current.account !== Number(userId)) return false;
    const target = rowById(itemId);
    const key = String(target?.id || itemId);
    if (!target || pendingById[key]) return false;
    if (!rowIsUnread(target) || isActionableStatus(target.status)) return true;

    const dropFromList = filterRef.current === "unread";
    setPending(key, true);
    setEvents((prev) => (dropFromList
      ? prev.filter((row) => String(row?.id) !== key)
      : prev.map((row) => (String(row?.id) === key ? rowAfterRead(row) : row))));
    try {
      const result = await runAction("read", [target]);
      return settleAfter("read", result, isConversationRow(target)
        ? "Couldn't mark the conversation read. Try again."
        : "Couldn't mark it read. Try again.");
    } finally {
      setPending(key, false);
    }
  }, [pendingById, rowById, runAction, setPending, settleAfter, userId]);

  /** Explicit Mark all read: every item of the snapshot, loaded or not; requests stay actionable. */
  const markAllRead = useCallback(async () => {
    const client = apiRef.current;
    if (client.account !== Number(userId) || readAllRef.current === client) return false;
    const rows = eventsRef.current;
    if ((countsRef.current?.count || 0) <= 0 && !rows.some(rowIsUnread)) return true;
    readAllRef.current = client;
    if (filterRef.current === "unread") {
      setEvents((prev) => prev.filter((row) => isActionableStatus(row?.status)));
    } else {
      setEvents((prev) => prev.map((row) => rowAfterRead(row)));
    }
    try {
      const result = await runAction("read-all", rows);
      return settleAfter("read-all", result, "Couldn't mark everything read. Try again.");
    } finally {
      if (readAllRef.current === client) readAllRef.current = null;
    }
  }, [runAction, settleAfter, userId]);

  /** Dismiss: hidden from the inbox, never read; later activity brings a conversation back. */
  const dismissEvent = useCallback(async (itemId) => {
    if (apiRef.current.account !== Number(userId)) return false;
    const target = rowById(itemId);
    const key = String(target?.id || itemId);
    if (!target || pendingById[key]) return false;

    setPending(key, true);
    setEvents((prev) => prev.filter((row) => String(row?.id) !== key));
    try {
      const result = await runAction("dismiss", [target]);
      return settleAfter("dismiss", result, "Couldn't dismiss it. Try again.");
    } finally {
      setPending(key, false);
    }
  }, [pendingById, rowById, runAction, setPending, settleAfter, userId]);

  const actOnEvent = useCallback(async (itemId, action) => {
    const target = rowById(itemId);
    const key = String(itemId);
    const eventId = legacyEventId(target);
    if (!target || !eventId || pendingById[key]) return false;
    if (!isActionableStatus(target.status)) return true;

    if (target.event_type === 'verse_join_requested') {
      const client = apiRef.current;
      const generation = nativeSessionBoundary.capture();
      const owns = () => apiRef.current === client && nativeSessionBoundary.current(generation);
      const operation = `${generation}:${client.account}:${eventId}`;
      if (client.account !== Number(userId) || joinActionsRef.current.has(operation)) return false;
      joinActionsRef.current.add(operation);
      setPending(key, true);
      // Keep the request on screen until the server confirms its outcome.
      // Duplicate/taken-over attempts are not success; the same card can retry.
      try {
        const response = await axios.post('/rora/main/inbox/action', { eventId, action });
        if (!owns()) return false;
        await refreshInbox();
        await fetchUnreadCount();
        if (!owns()) return false;
        if (action === 'approve' && (!response?.data?.alreadyDecided || response.data.alreadyDecided === 'approved')) confirmRora('Accepted');
        return { ok: true, data: response?.data || null };
      } catch (err) {
        if (!owns()) return false;
        const code = String(err?.response?.data?.code || '');
        await refreshInbox(); // status only; never automatically resend
        if (!owns()) return false;
        failRora(code === 'join_request_accept_in_progress'
          ? 'This request is being accepted. Try again to check.'
          : code === 'join_request_superseded'
            ? 'This request changed. Its status has been refreshed.'
            : code === 'join_request_accept_failed'
              ? 'Could not accept this request. Try again.'
              : err?.response?.data?.error || 'Could not confirm this action. Try again to check.');
        return { ok: false, data: null };
      } finally {
        joinActionsRef.current.delete(operation);
        if (owns()) setPending(key, false);
      }
    }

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
  }, [fetchUnreadCount, pendingById, refreshInbox, rowById, setPending, userId]);

  const dismissBatch = useCallback(async (itemIds) => {
    if (apiRef.current.account !== Number(userId)) return false;
    if (!Array.isArray(itemIds) || !itemIds.length) return false;
    const targets = itemIds.map(rowById).filter(Boolean);
    if (!targets.length) return false;
    const keys = targets.map((row) => String(row.id));

    setEvents((prev) => prev.filter((row) => !keys.includes(String(row?.id))));
    const result = await runAction("dismiss", targets);
    return settleAfter("dismiss", result, targets.length === 1 ? "Couldn't dismiss it. Try again." : "Couldn't dismiss them. Try again.");
  }, [rowById, runAction, settleAfter, userId]);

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
    const generation = nativeSessionBoundary.capture();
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
      onInsert: () => { parentLinkChanges.publish(userId, generation); ring(); },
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
    sectionTokenRef.current = null;
    countsRef.current = null;
    setEvents([]);
    setHasMore(false);
    setUnreadCount(0);
  }, [userId]);

  // The section on screen, remembered as it changes (rows, more, cursor, and
  // the snapshot its rows were shown from).
  useEffect(() => {
    if (rowsUserRef.current !== userId) return;
    sectionMemoryRef.current.set(rowsFilterRef.current, { events, hasMore, cursor: cursorRef.current, token: sectionTokenRef.current });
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
      sectionTokenRef.current = remembered.token || null;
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
    // Refinement list 03 part 2: `inbox.changed` rings the open inbox (above);
    // while the stream is open this reread is a 60 s fallback, else every 25 s.
    let last = Date.now();
    const interval = setInterval(() => {
      if (realtimeOpen() && Date.now() - last < 60000) return;
      last = Date.now();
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
