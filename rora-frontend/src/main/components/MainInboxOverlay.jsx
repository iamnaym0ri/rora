import useDismissLayer from "../../platform/useDismissLayer.js";
import { Fragment, useEffect, useLayoutEffect, useRef, useState, useCallback } from "react";
import { Check, Loader2, Mail, RefreshCw, Trash2, X } from "lucide-react";
import useSheetHandle from "../mobile/useSheetHandle.js";
import useModalFocus from "../mobile/useModalFocus.js";
import useBodyScrollLock from "../mobile/useBodyScrollLock.js";
import { readLayoutViewport, toLayoutRect } from "../../displayScale/displayScale.js";
import MainInboxItem from "./MainInboxItem.jsx";
import ErrorToast from "../../platform/ErrorToast.jsx";
import { INBOX_FILTER_TABS } from "../inbox/inboxEventRegistry.js";
import { getInboxDateGroupLabel } from "../inbox/inboxTime.js";
import {
  canStartSectionSwipe,
  sectionForKey,
  sectionSwipeDecision,
  sectionSwipeOffset,
} from "../inbox/inboxSectionSwipe.js";
import { clearTranslate, settleTranslate, startsOnSideways, trackSidewaysSwipe } from "../mobile/swipeGestures.js";
import { exitMs, prefersReducedMotion, REDUCED_MOTION_QUERY } from "../../platform/motionPreference.js";

const ROW_EXIT_MS = 220;
const MOBILE_INBOX_MAX_HEIGHT_RATIO = 0.72;

function waitForRowExit() {
  return new Promise((resolve) => window.setTimeout(resolve, ROW_EXIT_MS));
}

function buildSkeletonRows(count = 5) {
  return Array.from({ length: count }, (_, idx) => ({
    key: `skeleton-${idx}`,
  }));
}

const EMPTY_COPY = {
  all: {
    title: "You're caught up.",
    subtitle: "New activity will appear here.",
  },
  unread: {
    title: "No unread items.",
    subtitle: "You've reviewed everything in your inbox.",
  },
  requests: {
    title: "No pending requests.",
    subtitle: "Friend requests and verse invites appear here.",
  },
  social: {
    title: "No social updates.",
    subtitle: "Accepted requests and social activity will appear here.",
  },
  content: {
    title: "No content activity.",
    subtitle: "Likes, comments, and replies will appear here.",
  },
  mentions: {
    title: "No mentions yet.",
    subtitle: "When mention events are available, you'll see them here.",
  },
};

function buildTimelineRows(events = []) {
  const rows = [];
  let currentGroup = "";

  for (const event of events) {
    const group = getInboxDateGroupLabel(event?.created_at);
    if (group !== currentGroup) {
      currentGroup = group;
      rows.push({
        kind: "separator",
        key: `sep-${group}-${event?.id || rows.length}`,
        label: group,
      });
    }
    rows.push({
      kind: "event",
      key: `event-${event?.id || rows.length}`,
      event,
    });
  }

  return rows;
}

export default function MainInboxOverlay({
  open,
  anchorRef,
  onClose,
  filter,
  onFilterChange,
  unreadCount = 0,
  events = [],
  loading = false,
  loadingMore = false,
  hasMore = false,
  error = "",
  pendingById = {},
  onRefresh,
  onLoadMore,
  onOpenEvent,
  onMarkRead,
  onDismiss,
  onDismissBatch,
  onAction,
  onOpenActor,
  onMarkAllRead,
  mobileMode = false,
}) {
  const panelRef = useRef(null);
  const contentRef = useRef(null);
  // The phone sheet is a layer a hardware back press closes first.
  const [position, setPosition] = useState(() => (
    mobileMode && typeof window !== "undefined"
      ? {
          top: 0,
          left: 0,
          width: readLayoutViewport().width,
          maxHeight: Math.floor(readLayoutViewport().height * MOBILE_INBOX_MAX_HEIGHT_RATIO),
        }
      : {
          top: 84,
          left: 20,
          width: 608,
          maxHeight: 620,
        }
  ));
  const [rendered, setRendered] = useState(open);
  const [visible, setVisible] = useState(false);
  const [panelHeight, setPanelHeight] = useState(null);
  const [readState, setReadState] = useState("idle");
  const [refreshing, setRefreshing] = useState(false);
  const [actionError, setActionError] = useState("");
  const actionRef = useRef({ read: false, refresh: false, generation: 0 });
  const successTimer = useRef(null);
  useBodyScrollLock(mobileMode && rendered);
  useDismissLayer(mobileMode && rendered, () => { if (open) onClose?.(); });
  useModalFocus({ active: mobileMode && rendered, containerRef: panelRef, returnFocus: () => anchorRef?.current, onEscape: () => { if (open) onClose?.(); } });
  const mobileSwipeHandlers = useSheetHandle({ surfaceRef: panelRef, enabled: mobileMode && open, direction: "up", onDismiss: onClose });

  useEffect(() => {
    const actions = actionRef.current;
    actions.generation += 1;
    setReadState("idle");
    return () => { actions.generation += 1; window.clearTimeout(successTimer.current); };
  }, [open]);

  const markAllRead = async () => {
    const actions = actionRef.current;
    if (actions.read || unreadCount <= 0) return;
    actions.read = true;
    const generation = actions.generation;
    window.clearTimeout(successTimer.current);
    setActionError("");
    setReadState("pending");
    try {
      const ok = await onMarkAllRead?.();
      if (actions.generation !== generation) return;
      setReadState(ok === true ? "success" : "idle");
      if (ok !== true) setActionError("Could not mark everything read. Try again.");
      if (ok === true) successTimer.current = window.setTimeout(() => setReadState("idle"), 1200);
    } catch {
      if (actions.generation === generation) setActionError("Could not mark everything read. Try again.");
    } finally {
      actions.read = false;
      if (actions.generation === generation) setReadState((state) => state === "pending" ? "idle" : state);
    }
  };

  const refresh = async () => {
    const actions = actionRef.current;
    if (actions.refresh) return;
    actions.refresh = true;
    setActionError("");
    setRefreshing(true);
    try { await onRefresh?.(); }
    catch { setActionError("Could not refresh the inbox. Try again."); }
    finally { actions.refresh = false; setRefreshing(false); }
  };

  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [dismissingIds, setDismissingIds] = useState(new Set());
  const dismissingIdsRef = useRef(new Set());

  // Sections (the filter tabs, in their order): tap a tab, use its arrow
  // keys, or swipe the list sideways (inboxSectionSwipe.js). Each section's
  // scroll place is kept while the inbox stays open, and the list arriving
  // slides in from the side it came from unless Reduce Motion is on.
  const sectionIndex = Math.max(0, INBOX_FILTER_TABS.findIndex((tab) => tab.key === filter));
  const [enterFrom, setEnterFrom] = useState(null);
  const [reducedMotion, setReducedMotion] = useState(prefersReducedMotion);
  const tabRefs = useRef([]);
  const scrollMemoryRef = useRef(new Map());
  const restoreSectionRef = useRef(null);
  // The rows on screen when a section was chosen: the section just left.
  const switchRowsRef = useRef(null);
  const sectionRef = useRef({ index: sectionIndex, filter, selectMode: false, reducedMotion: false, select: null });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const query = window.matchMedia(REDUCED_MOTION_QUERY);
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, []);

  const currentList = useCallback(() => contentRef.current?.querySelector(".main-inbox-list") || null, []);

  const selectSection = useCallback((index, { from = null } = {}) => {
    const tab = INBOX_FILTER_TABS[index];
    if (!tab || tab.key === filter) return;
    const list = currentList();
    if (list) scrollMemoryRef.current.set(filter, list.scrollTop);
    restoreSectionRef.current = tab.key;
    switchRowsRef.current = events;
    setEnterFrom(reducedMotion ? null : (from || (index > sectionIndex ? "next" : "previous")));
    onFilterChange?.(tab.key);
  }, [currentList, events, filter, onFilterChange, reducedMotion, sectionIndex]);

  sectionRef.current = { index: sectionIndex, filter, selectMode, reducedMotion, select: selectSection };

  const onTabKeyDown = useCallback((event, index) => {
    const next = sectionForKey(event.key, index, INBOX_FILTER_TABS.length);
    if (next == null) return;
    event.preventDefault();
    selectSection(next);
    tabRefs.current[next]?.focus();
  }, [selectSection]);

  const setRowsDismissing = useCallback((eventIds, dismissing) => {
    const next = new Set(dismissingIdsRef.current);
    for (const eventId of eventIds) {
      const key = String(eventId);
      if (dismissing) next.add(key);
      else next.delete(key);
    }
    dismissingIdsRef.current = next;
    setDismissingIds(next);
  }, []);

  useEffect(() => {
    let firstFrame = 0;
    let secondFrame = 0;
    let closeTimer = 0;

    if (open) {
      setRendered(true);
      if (panelRef.current) { panelRef.current.style.transform = ""; panelRef.current.style.transition = ""; }
      firstFrame = window.requestAnimationFrame(() => {
        secondFrame = window.requestAnimationFrame(() => setVisible(true));
      });
    } else {
      setVisible(false);
      closeTimer = window.setTimeout(() => setRendered(false), exitMs(340));
    }

    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
      window.clearTimeout(closeTimer);
    };
  }, [open]);

  // Entry starts visibility:hidden and becomes visible after two frames.
  // Keep isolation from mount, then focus once the panel can accept it.
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (mobileMode && visible && panel && !panel.contains(document.activeElement)) {
      panel.focus({ preventScroll: true });
    }
  }, [mobileMode, visible]);

  // Exit select mode when overlay closes or events change drastically
  useEffect(() => {
    if (!open) {
      setSelectMode(false);
      setSelectedIds(new Set());
      // A new visit starts each section at its top.
      scrollMemoryRef.current = new Map();
      restoreSectionRef.current = null;
      switchRowsRef.current = null;
      setEnterFrom(null);
    }
  }, [open]);

  const toggleSelectMode = useCallback(() => {
    setSelectMode((prev) => {
      if (prev) setSelectedIds(new Set());
      return !prev;
    });
  }, []);

  const toggleSelected = useCallback((eventId) => {
    const key = String(eventId);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const selectAll = useCallback(() => {
    setSelectedIds(new Set(events.map((e) => String(e.id))));
  }, [events]);

  const deselectAll = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const deleteSelected = useCallback(async () => {
    if (!selectedIds.size) return;
    // Row ids as shown (an event's number, or a conversation's group id once
    // the server groups): the inbox hook builds the request (inboxRows.js).
    // Capture the rows and their action tokens when the user clicks, before
    // the exit animation lets a realtime refresh replace the displayed rows.
    const rows = events.filter((event) => selectedIds.has(String(event.id)));
    const keys = rows.map((event) => String(event.id));
    if (!rows.length) return;
    if (keys.some((key) => dismissingIdsRef.current.has(key))) return;

    setRowsDismissing(keys, true);
    await waitForRowExit();
    let done = false;
    try {
      done = Boolean(await onDismissBatch?.(rows));
    } finally {
      setRowsDismissing(keys, false);
    }
    // Only a dismissal the server took ends the selection. If it did not (the
    // inbox was out of date, or no connection), the rows come back as they are
    // now and stay selected, for the user to ask again (inbox contract r2).
    if (done) {
      setSelectedIds(new Set());
      setSelectMode(false);
    }
  }, [events, onDismissBatch, selectedIds, setRowsDismissing]);

  const dismissWithMotion = useCallback(async (event) => {
    const key = String(event?.id || "");
    if (!key || dismissingIdsRef.current.has(key)) return false;

    setRowsDismissing([key], true);
    await waitForRowExit();
    try {
      return await onDismiss?.(event);
    } finally {
      setRowsDismissing([key], false);
    }
  }, [onDismiss, setRowsDismissing]);

  useEffect(() => {
    if (!open) return undefined;

    const recalc = () => {
      // Measured in viewport pixels, written as fixed offsets in layout pixels:
      // convert once so the placement survives large-display root zoom.
      const viewport = readLayoutViewport();
      if (mobileMode) {
        setPosition({
          top: 0,
          left: 0,
          width: viewport.width,
          maxHeight: Math.floor(viewport.height * MOBILE_INBOX_MAX_HEIGHT_RATIO),
        });
        return;
      }

      const anchor = anchorRef?.current;
      const rect = toLayoutRect(anchor?.getBoundingClientRect?.());
      const desiredWidth = Math.min(608, Math.max(360, viewport.width - 24));
      const width = viewport.width < 640 ? Math.min(viewport.width - 18, 608) : desiredWidth;
      const top = rect ? rect.bottom + 10 : 84;
      let left = rect ? rect.right - width : viewport.width - width - 20;
      left = Math.max(10, Math.min(left, viewport.width - width - 10));
      const maxHeight = Math.max(280, Math.min(680, viewport.height - top - 12));
      setPosition({ top, left, width, maxHeight });
    };

    recalc();
    window.addEventListener("resize", recalc);
    window.addEventListener("scroll", recalc, true);
    return () => {
      window.removeEventListener("resize", recalc);
      window.removeEventListener("scroll", recalc, true);
    };
  }, [anchorRef, mobileMode, open]);

  useEffect(() => {
    if (!open || mobileMode) return undefined;

    const onDocClick = (event) => {
      if (panelRef.current?.closest("[inert]")) return;
      const target = event.target;
      const withinPanel = panelRef.current?.contains(target);
      const withinAnchor = anchorRef?.current?.contains(target);
      if (!withinPanel && !withinAnchor) {
        onClose?.();
      }
    };

    const onDocKey = (event) => {
      if (event.key === "Escape" && !event.defaultPrevented && !panelRef.current?.closest("[inert]")) {
        onClose?.();
      }
    };

    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onDocKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onDocKey);
    };
  }, [anchorRef, mobileMode, onClose, open]);

  useLayoutEffect(() => {
    if (!rendered) return undefined;

    const content = contentRef.current;
    if (!content) return undefined;

    let measurementFrame = 0;
    const measure = () => {
      window.cancelAnimationFrame(measurementFrame);
      measurementFrame = window.requestAnimationFrame(() => {
        const naturalHeight = Math.ceil(content.scrollHeight);
        const nextHeight = Math.min(position.maxHeight, naturalHeight);
        setPanelHeight((current) => (
          current == null || Math.abs(current - nextHeight) > 1 ? nextHeight : current
        ));
      });
    };

    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(content);
    window.addEventListener("resize", measure);

    return () => {
      window.cancelAnimationFrame(measurementFrame);
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [position.maxHeight, rendered]);

  // Sideways swipes on the list move between sections. trackSidewaysSwipe
  // (shared with swipe-back) lets a vertical start go, so the list scrolls as
  // before; a start near either screen edge is left to the back gestures, and
  // rows in select mode keep their taps. The list follows the finger
  // (`translate`, so its entry animation cannot hold it), then either leaves
  // toward the section it brings or settles back.
  useEffect(() => {
    const surface = contentRef.current;
    if (!rendered || !surface) return undefined;
    let drag = null;
    const count = INBOX_FILTER_TABS.length;
    return trackSidewaysSwipe(surface, {
      canStart(target, touch) {
        drag = null;
        const state = sectionRef.current;
        const list = surface.querySelector(".main-inbox-list");
        if (state.selectMode || !list || !(target instanceof Node) || !list.contains(target)) return false;
        if (!canStartSectionSwipe({ clientX: touch.clientX, viewportWidth: window.innerWidth, count })) return false;
        if (startsOnSideways(target, list)) return false;
        drag = { list, index: state.index };
        return true;
      },
      onDrag(dx) {
        if (!drag) return;
        const offset = sectionSwipeOffset({
          dx, index: drag.index, count, width: drag.list.clientWidth, reducedMotion: sectionRef.current.reducedMotion,
        });
        drag.list.style.transition = "none";
        drag.list.style.translate = `${offset}px 0`;
      },
      onRelease(dx, speed) {
        if (!drag) return;
        const { list, index } = drag;
        drag = null;
        const state = sectionRef.current;
        const decision = sectionSwipeDecision({ dx, speed, index, count, width: list.clientWidth });
        if (decision.action === "cancel") {
          if (state.reducedMotion) clearTranslate(list);
          else settleTranslate(list, 0, () => clearTranslate(list), 180);
          return;
        }
        const go = () => {
          state.select?.(decision.index, { from: decision.action });
          // The old list leaves with its section; if it is somehow still
          // here, it must not stay off to the side.
          window.requestAnimationFrame(() => { if (list.isConnected) clearTranslate(list); });
        };
        if (state.reducedMotion) {
          clearTranslate(list);
          go();
          return;
        }
        settleTranslate(list, (decision.action === "next" ? -1 : 1) * list.clientWidth, go, 140);
      },
    });
  }, [rendered]);

  // Back on a section seen during this visit: its scroll place, once its rows
  // are on screen (at once from memory, or after its first load). On the render
  // that switches, the list still holds the section just left (its rows and its
  // `loading`), and a place deeper than that list was clamped and then lost when
  // the section's own rows arrived (inbox swipe helper, 6 Oct): wait for them.
  useLayoutEffect(() => {
    if (!rendered || loading || restoreSectionRef.current !== filter) return;
    if (switchRowsRef.current === events) return;
    const list = currentList();
    if (!list) return;
    restoreSectionRef.current = null;
    switchRowsRef.current = null;
    list.scrollTop = scrollMemoryRef.current.get(filter) || 0;
  }, [currentList, events, filter, loading, rendered]);

  if (!rendered) return null;

  const emptyCopy = EMPTY_COPY[filter] || EMPTY_COPY.all;
  const timelineRows = buildTimelineRows(events);
  const allSelected = events.length > 0 && selectedIds.size === events.length;
  const Layer = mobileMode ? "div" : Fragment;

  return (
    <Layer {...(mobileMode ? { className: "main-inbox-modal-layer", role: "presentation" } : {})}>
      {mobileMode ? (
        <button
          type="button"
          className={`main-inbox-mobile-scrim${visible ? " is-visible" : ""}`}
          aria-label="Close inbox"
          tabIndex={-1}
          onMouseDown={(event) => event.stopPropagation()}
          onClick={onClose}
        />
      ) : null}
      <aside
        id="main-inbox-overlay"
        className={`main-inbox-overlay${mobileMode ? " is-mobile-sheet" : ""}${visible ? " is-visible" : ""}`}
        style={{
          "--main-inbox-max-height": `${position.maxHeight}px`,
          ...(panelHeight != null ? { height: `${panelHeight}px` } : {}),
          ...(mobileMode ? {} : {
            top: `${position.top}px`,
            left: `${position.left}px`,
            width: `${position.width}px`,
            maxHeight: `${position.maxHeight}px`,
          }),
        }}
        ref={panelRef}
        role={mobileMode ? "dialog" : undefined}
        aria-modal={mobileMode ? "true" : undefined}
        tabIndex={mobileMode ? -1 : undefined}
        aria-label="Main inbox"
        aria-hidden={mobileMode ? undefined : !open}
      >
      <div className="main-inbox-surface" ref={contentRef}>
        <header className="main-inbox-header">
          <div className="main-inbox-title">
            <Mail size={19} aria-hidden="true" /><h3>Inbox</h3>
          </div>
          <div className="main-inbox-head-actions">
            {mobileMode ? (
              <button
                type="button"
                className={`main-inline-btn main-inbox-mark-read is-${readState}`}
                aria-label="Mark all read"
                aria-busy={readState === "pending"}
                onClick={markAllRead}
                disabled={unreadCount <= 0 || readState === "pending"}
              >
                {readState === "pending" ? <Loader2 size={14} className="main-action-spin" aria-hidden="true" /> : readState === "success" ? <Check size={15} strokeWidth={1.6} aria-hidden="true" /> : null}
                <span role="status">{readState === "success" ? "All read" : "Mark all read"}</span>
              </button>
            ) : null}
            {events.length > 0 ? (
              <button
                type="button"
                className={`main-icon-btn is-delete-toggle${selectMode ? " is-active" : ""}`}
                title={selectMode ? "Cancel selection" : "Select items"}
                aria-label={selectMode ? "Cancel selection" : "Select items"}
                onClick={toggleSelectMode}
              >
                <Trash2 size={14} />
              </button>
            ) : null}
            <button
              type="button"
              className="main-icon-btn"
              title="Refresh inbox"
              aria-label="Refresh inbox"
              onClick={refresh}
              disabled={loading || refreshing}
            >
              <RefreshCw size={14} className={refreshing ? "main-action-spin" : undefined} />
            </button>
            <button
              type="button"
              className="main-icon-btn is-close main-subtle-close"
              title="Close inbox"
              aria-label="Close inbox"
              onClick={onClose}
            >
              <X size={14} />
            </button>
          </div>
        </header>

        {selectMode ? (
          <div className="main-inbox-select-bar">
            <span className="main-inbox-select-count">
              {selectedIds.size} selected
            </span>
            <div className="main-inbox-select-actions">
              <button
                type="button"
                className="main-inline-btn"
                onClick={allSelected ? deselectAll : selectAll}
              >
                {allSelected ? "Deselect all" : "Select all"}
              </button>
              <button
                type="button"
                className="main-inline-btn is-danger"
                disabled={!selectedIds.size}
                onClick={deleteSelected}
              >
                Delete selected
              </button>
            </div>
          </div>
        ) : (
          <div className="main-inbox-toolbar">
            <div className="main-inbox-tabs" role="tablist" aria-label="Inbox filters">
              {INBOX_FILTER_TABS.map((tab, index) => {
                const active = index === sectionIndex;
                return (
                  <button
                    key={tab.key}
                    ref={(node) => { tabRefs.current[index] = node; }}
                    id={`main-inbox-tab-${tab.key}`}
                    type="button"
                    className={`main-inbox-tab${active ? " is-active" : ""}`}
                    onClick={() => selectSection(index)}
                    onKeyDown={(event) => onTabKeyDown(event, index)}
                    role="tab"
                    aria-selected={active}
                    aria-controls="main-inbox-panel"
                    tabIndex={active ? 0 : -1}
                  >
                    {tab.label}
                    {tab.key === "unread" ? (
                      <span>{unreadCount > 99 ? "99+" : unreadCount}</span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {!mobileMode ? (
              <button
                type="button"
                className={`main-inline-btn main-inbox-mark-read is-${readState}`}
                aria-label="Mark all read"
                aria-busy={readState === "pending"}
                onClick={markAllRead}
                disabled={unreadCount <= 0 || readState === "pending"}
              >
                {readState === "pending" ? <Loader2 size={14} className="main-action-spin" aria-hidden="true" /> : readState === "success" ? <Check size={15} strokeWidth={1.6} aria-hidden="true" /> : null}
                <span role="status">{readState === "success" ? "All read" : "Mark all read"}</span>
              </button>
            ) : null}
          </div>
        )}

        <ErrorToast message={actionError} id="inbox-action-error" />
        <div
          key={filter}
          id="main-inbox-panel"
          role="tabpanel"
          aria-labelledby={`main-inbox-tab-${INBOX_FILTER_TABS[sectionIndex]?.key || filter}`}
          className="main-inbox-list"
          data-enter={enterFrom || undefined}
          data-swipe-ignore=""
        >
          {loading ? (
            <div className="main-inbox-skeleton-list">
              {buildSkeletonRows().map((row) => (
                <div key={row.key} className="main-inbox-skeleton-row" />
              ))}
            </div>
          ) : error ? (
            <div className="main-empty-state is-error">
              <p>{error}</p>
              <button type="button" onClick={refresh}>Retry</button>
            </div>
          ) : events.length === 0 ? (
            <div className="main-inbox-empty">
              <p>{hasMore ? 'More activity is available.' : emptyCopy.title}</p>
              <span>{hasMore ? 'Load more to continue.' : emptyCopy.subtitle}</span>
            </div>
          ) : (
            timelineRows.map((row) => (
              row.kind === "separator" ? (
                <p key={row.key} className="main-inbox-date-separator">{row.label}</p>
              ) : (
                <div
                  key={`inbox-${row.event.id}`}
                  className={`main-inbox-row-slot${dismissingIds.has(String(row.event.id)) ? " is-dismissing" : ""}`}
                >
                  <div className="main-inbox-row-motion-inner">
                    <MainInboxItem
                      event={row.event}
                      pending={!!pendingById[String(row.event.id)]}
                      dismissing={dismissingIds.has(String(row.event.id))}
                      selectMode={selectMode}
                      selected={selectedIds.has(String(row.event.id))}
                      onToggleSelect={toggleSelected}
                      onOpen={onOpenEvent}
                      onMarkRead={onMarkRead}
                      onDismiss={dismissWithMotion}
                      onAction={onAction}
                      onOpenActor={onOpenActor}
                    />
                  </div>
                </div>
              )
            ))
          )}
        </div>

        {!loading && !error && hasMore ? (
          <footer className="main-inbox-footer">
            <button type="button" className="main-inline-btn" onClick={onLoadMore} disabled={loadingMore}>
              {loadingMore ? "Loading..." : "Load more"}
            </button>
          </footer>
        ) : null}
      </div>
        {mobileMode ? (
          <button type="button"
            className="main-inbox-mobile-swipe-handle"
            aria-label="Close inbox"
            {...mobileSwipeHandlers}
          ><span aria-hidden="true" /></button>
        ) : null}
      </aside>
    </Layer>
  );
}
