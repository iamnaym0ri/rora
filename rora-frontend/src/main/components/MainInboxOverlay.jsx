import { useEffect, useRef, useState } from "react";
import { RefreshCw, X } from "lucide-react";
import MainInboxItem from "./MainInboxItem.jsx";
import { INBOX_FILTER_TABS } from "../inbox/inboxEventRegistry.js";
import { getInboxDateGroupLabel } from "../inbox/inboxTime.js";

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
    subtitle: "Friend requests and actionable invites appear here.",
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
  onAction,
  onMarkAllRead,
}) {
  const panelRef = useRef(null);
  const [position, setPosition] = useState({
    top: 84,
    left: 20,
    width: 480,
    maxHeight: 620,
  });

  useEffect(() => {
    if (!open) return undefined;

    const recalc = () => {
      const anchor = anchorRef?.current;
      const rect = anchor?.getBoundingClientRect?.();
      const desiredWidth = Math.min(520, Math.max(360, window.innerWidth - 24));
      const width = window.innerWidth < 640 ? Math.min(window.innerWidth - 18, 520) : desiredWidth;
      const top = rect ? rect.bottom + 10 : 84;
      let left = rect ? rect.right - width : window.innerWidth - width - 20;
      left = Math.max(10, Math.min(left, window.innerWidth - width - 10));
      const maxHeight = Math.max(280, Math.min(680, window.innerHeight - top - 12));
      setPosition({ top, left, width, maxHeight });
    };

    recalc();
    window.addEventListener("resize", recalc);
    window.addEventListener("scroll", recalc, true);
    return () => {
      window.removeEventListener("resize", recalc);
      window.removeEventListener("scroll", recalc, true);
    };
  }, [anchorRef, open]);

  useEffect(() => {
    if (!open) return undefined;

    const onDocClick = (event) => {
      const target = event.target;
      const withinPanel = panelRef.current?.contains(target);
      const withinAnchor = anchorRef?.current?.contains(target);
      if (!withinPanel && !withinAnchor) {
        onClose?.();
      }
    };

    const onDocKey = (event) => {
      if (event.key === "Escape") {
        onClose?.();
      }
    };

    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onDocKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onDocKey);
    };
  }, [anchorRef, onClose, open]);

  if (!open) return null;

  const emptyCopy = EMPTY_COPY[filter] || EMPTY_COPY.all;
  const timelineRows = buildTimelineRows(events);

  return (
    <aside
      id="main-inbox-overlay"
      className="main-inbox-overlay"
      style={{
        top: `${position.top}px`,
        left: `${position.left}px`,
        width: `${position.width}px`,
        maxHeight: `${position.maxHeight}px`,
      }}
      ref={panelRef}
      aria-label="Main inbox"
    >
      <header className="main-inbox-header">
        <div>
          <p className="main-inbox-kicker">Rora Main</p>
          <h3>Inbox</h3>
        </div>
        <div className="main-inbox-head-actions">
          <button
            type="button"
            className="main-icon-btn"
            title="Refresh inbox"
            aria-label="Refresh inbox"
            onClick={onRefresh}
            disabled={loading}
          >
            <RefreshCw size={14} />
          </button>
          <button
            type="button"
            className="main-icon-btn"
            title="Close inbox"
            aria-label="Close inbox"
            onClick={onClose}
          >
            <X size={14} />
          </button>
        </div>
      </header>

      <div className="main-inbox-toolbar">
        <div className="main-inbox-tabs" role="tablist" aria-label="Inbox filters">
          {INBOX_FILTER_TABS.map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                className={`main-inbox-tab${active ? " is-active" : ""}`}
                onClick={() => onFilterChange?.(tab.key)}
                role="tab"
                aria-selected={active}
              >
                {tab.label}
                {tab.key === "unread" ? (
                  <span>{unreadCount > 99 ? "99+" : unreadCount}</span>
                ) : null}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="main-inline-btn"
          onClick={onMarkAllRead}
          disabled={unreadCount <= 0}
        >
          Mark all read
        </button>
      </div>

      <div className="main-inbox-list">
        {loading ? (
          <div className="main-inbox-skeleton-list">
            {buildSkeletonRows().map((row) => (
              <div key={row.key} className="main-inbox-skeleton-row" />
            ))}
          </div>
        ) : error ? (
          <div className="main-empty-state is-error">
            <p>{error}</p>
            <button type="button" onClick={onRefresh}>Retry</button>
          </div>
        ) : events.length === 0 ? (
          <div className="main-inbox-empty">
            <p>{emptyCopy.title}</p>
            <span>{emptyCopy.subtitle}</span>
          </div>
        ) : (
          timelineRows.map((row) => (
            row.kind === "separator" ? (
              <p key={row.key} className="main-inbox-date-separator">{row.label}</p>
            ) : (
              <MainInboxItem
                key={`inbox-${row.event.id}`}
                event={row.event}
                pending={!!pendingById[String(row.event.id)]}
                onOpen={onOpenEvent}
                onMarkRead={onMarkRead}
                onDismiss={onDismiss}
                onAction={onAction}
              />
            )
          ))
        )}
      </div>

      {!loading && !error && events.length > 0 ? (
        <footer className="main-inbox-footer">
          {hasMore ? (
            <button type="button" className="main-inline-btn" onClick={onLoadMore} disabled={loadingMore}>
              {loadingMore ? "Loading..." : "Load more"}
            </button>
          ) : (
            <span className="main-inbox-end">End of inbox</span>
          )}
        </footer>
      ) : null}
    </aside>
  );
}
