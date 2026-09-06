import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import PortalTime from "../components/PortalTime.jsx";
import QueueActionPanel, { QueueBatchPanel } from "../components/QueueActionPanel.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { loadAccountDirectory } from "../lib/accountDirectory.js";
import { api } from "../lib/api.js";
import { MODERATION_SORT_OPTIONS, SUBJECT_TYPES } from "../lib/constants.js";
import {
  formatOrigin,
  formatReasonCode,
  formatScore,
  formatSubjectType,
  getTopConfidence,
  sortModerationItems,
} from "../lib/format.js";
import { usePortal } from "../portal/PortalContext.jsx";

// R2 / F-05 + F-28 — THE QUEUE, MADE SCANNABLE.
//
// Measured before: 11.2 viewport-heights of content, 332 interactive controls
// and 151 badges on one page, three records visible at 1440x900, and a
// confirmation that expanded a 202px row into a 940px form with thirteen
// reason-code checkboxes injected into a `<td>`.
//
// The row now carries what a decision needs — subject, reason, confidence, age,
// assignment — with ONE prominent Review entry. Everything that needs space
// happens in the right-hand panel, which has its own bounded scroller and never
// moves the list underneath it. Long evidence stays one click away on the
// detail screen, with a return path back to this queue.

const ACTION_ENDPOINTS = {
  clear: "/actions/clear",
  "soft-hide": "/actions/soft-hide",
  quarantine: "/actions/quarantine",
  remove: "/actions/remove",
  restore: "/actions/restore",
};

const PAGE_SIZE = 50;

function queueItemKey(item) {
  return `${item.subject_type}:${item.subject_id}`;
}

export default function QueueScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const { account, can } = usePortal();
  const [searchParams, setSearchParams] = useSearchParams();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [offset, setOffset] = useState(0);
  const [originFilter, setOriginFilter] = useState("all");
  const [reasonFilter, setReasonFilter] = useState("");
  const [sortMode, setSortMode] = useState("time-desc");
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState(new Set());
  const [focusedKey, setFocusedKey] = useState("");
  const [directory, setDirectory] = useState({ accounts: [], byId: new Map() });
  const [busyAction, setBusyAction] = useState("");
  // The armed batch captures its own target list, so a later filter or
  // selection change cannot silently redirect a reviewed confirmation.
  const [armedBatch, setArmedBatch] = useState(null);

  const tab = searchParams.get("tab") === "flagged" ? "flagged" : "pending";
  const subjectTypeFilter = searchParams.get("subjectType") || "all";
  const assignedToFilter = searchParams.get("assignedTo") || "";
  const assignedToMe = assignedToFilter === String(account?.id || "");
  const hasNextPage = items.length === PAGE_SIZE;
  const canBatchActions = can("batch_action");
  const canBatchClear = canBatchActions && can("clear_content");

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const payload = await api.get(tab === "flagged" ? "/queue/flagged" : "/queue/pending", {
        query: {
          limit: PAGE_SIZE,
          offset,
          assignedTo: assignedToFilter || undefined,
          subjectType: tab === "pending" && subjectTypeFilter !== "all" ? subjectTypeFilter : undefined,
        },
      });

      setItems(Array.isArray(payload?.items) ? payload.items : []);
    } catch (loadError) {
      setError(loadError?.status === 503 ? "" : loadError?.message || "Unable to load the moderation queue.");
    } finally {
      setLoading(false);
    }
  }, [assignedToFilter, offset, subjectTypeFilter, tab]);

  useEffect(() => { loadQueue(); }, [loadQueue]);

  useEffect(() => {
    if (!can("assign_queue_items")) return undefined;
    let cancelled = false;
    loadAccountDirectory(["mod"])
      .then((next) => { if (!cancelled) setDirectory(next); })
      .catch(() => { if (!cancelled) setDirectory({ accounts: [], byId: new Map() }); });
    return () => { cancelled = true; };
  }, [can]);

  useEffect(() => {
    setSelectedKeys((current) => {
      const visibleKeys = new Set(items.map(queueItemKey));
      return new Set(Array.from(current).filter((key) => visibleKeys.has(key)));
    });
  }, [items]);

  const visibleItems = useMemo(() => {
    const filtered = items.filter((item) => {
      if (subjectTypeFilter !== "all" && item.subject_type !== subjectTypeFilter) return false;
      if (originFilter !== "all" && item.origin_architecture !== originFilter) return false;
      if (reasonFilter && !item.reason_codes?.includes(reasonFilter)) return false;
      return true;
    });

    return sortModerationItems(filtered, sortMode);
  }, [items, originFilter, reasonFilter, sortMode, subjectTypeFilter]);

  const selectedItems = useMemo(
    () => visibleItems.filter((item) => selectedKeys.has(queueItemKey(item))),
    [selectedKeys, visibleItems],
  );
  const focusedItem = useMemo(
    () => visibleItems.find((item) => queueItemKey(item) === focusedKey) || null,
    [focusedKey, visibleItems],
  );

  function updateSearch(next) {
    const params = new URLSearchParams(searchParams);
    Object.entries(next).forEach(([key, value]) => {
      if (!value || value === "all") params.delete(key);
      else params.set(key, value);
    });
    setOffset(0);
    setSearchParams(params);
  }

  function toggleSelection(item) {
    const key = queueItemKey(item);
    setSelectedKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }

  function toggleSelectAllVisible() {
    setSelectedKeys((current) => {
      const visibleKeys = visibleItems.map(queueItemKey);
      const allSelected = visibleKeys.length > 0 && visibleKeys.every((key) => current.has(key));
      const next = new Set(current);
      for (const key of visibleKeys) { if (allSelected) next.delete(key); else next.add(key); }
      return next;
    });
  }

  const allVisibleSelected = visibleItems.length > 0 && visibleItems.every((item) => selectedKeys.has(queueItemKey(item)));
  const someVisibleSelected = !allVisibleSelected && visibleItems.some((item) => selectedKeys.has(queueItemKey(item)));

  function openDetail(item) {
    navigate(`/queue/item/${item.subject_type}/${item.subject_id}`, {
      state: {
        from: { pathname: location.pathname, search: location.search },
        fromLabel: tab === "flagged" ? "Back to flagged queue" : "Back to pending queue",
      },
    });
  }

  async function handleAction(item, actionKey, payload = {}) {
    setBusyAction(queueItemKey(item));
    setError("");
    setNotice("");
    try {
      await api.post(ACTION_ENDPOINTS[actionKey], {
        subjectType: item.subject_type,
        subjectId: item.subject_id,
        ...payload,
      });
      setNotice(`${formatSubjectType(item.subject_type)} updated.`);
      setFocusedKey("");
      await loadQueue();
    } finally {
      setBusyAction("");
    }
  }

  async function handleAssign(item, assigneeAccountId) {
    if (!assigneeAccountId) return;
    setBusyAction("assign");
    setError("");
    setNotice("");
    try {
      await api.post("/queue/assign", {
        assigneeAccountId,
        items: [{ subjectType: item.subject_type, subjectId: item.subject_id }],
      });
      setNotice("Queue item assigned.");
      await loadQueue();
    } catch (actionError) {
      setError(actionError?.message || "Unable to assign the queue item.");
    } finally {
      setBusyAction("");
    }
  }

  async function handleBatchConfirm({ reasonCodes, note }) {
    if (!armedBatch) return;
    setBusyAction("batch");
    setError("");
    setNotice("");
    try {
      // The ARMED set, not the current selection. The operator reviewed a
      // specific list; a filter change since then must not redirect it.
      const payload = await api.post("/actions/batch", {
        action: armedBatch.action,
        reasonCodes: reasonCodes || [],
        note,
        items: armedBatch.items.map((item) => ({ subjectType: item.subject_type, subjectId: item.subject_id })),
      });
      setNotice(`Batch complete. ${payload?.processed || 0} processed, ${payload?.failed || 0} failed.`);
      setSelectedKeys(new Set());
      setArmedBatch(null);
      await loadQueue();
    } finally {
      setBusyAction("");
    }
  }

  const panelOpen = selectionMode || Boolean(focusedItem);

  return (
    <section className={`screen-panel screen-panel--queue${panelOpen ? " has-panel" : ""}`}>
      <div className="panel-header">
        <div>
          <p className="eyebrow">Moderation</p>
          <h1>Review Queue</h1>
        </div>
        <div className="inline-actions">
          {canBatchActions ? (
            <button
              type="button"
              className={`button ${selectionMode ? "button--accent" : "button--secondary"}`}
              onClick={() => {
                setSelectionMode((current) => !current);
                setSelectedKeys(new Set());
                setArmedBatch(null);
                setFocusedKey("");
              }}
              aria-pressed={selectionMode}
            >
              {selectionMode ? "Exit select" : "Select"}
            </button>
          ) : null}
          <button
            type="button"
            className={`button ${assignedToMe ? "button--accent" : "button--secondary"}`}
            onClick={() => updateSearch({ assignedTo: assignedToMe ? "" : String(account?.id || "") })}
            aria-pressed={assignedToMe}
          >
            Assigned to me
          </button>
          <button type="button" className="button button--ghost" onClick={loadQueue} disabled={loading}>
            {loading ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      </div>

      <div className="tabs">
        <button type="button" className={`tab${tab === "pending" ? " tab--active" : ""}`} onClick={() => updateSearch({ tab: "pending" })}>
          Pending
        </button>
        <button type="button" className={`tab${tab === "flagged" ? " tab--active" : ""}`} onClick={() => updateSearch({ tab: "flagged" })}>
          Flagged
        </button>
      </div>

      <div className="toolbar">
        <label className="field">
          <span>Subject type</span>
          <select value={subjectTypeFilter} onChange={(event) => updateSearch({ subjectType: event.target.value })}>
            <option value="all">All</option>
            {SUBJECT_TYPES.map((subjectType) => (
              <option key={subjectType} value={subjectType}>{formatSubjectType(subjectType)}</option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Origin</span>
          <select value={originFilter} onChange={(event) => setOriginFilter(event.target.value)}>
            <option value="all">All origins</option>
            <option value="main">Main</option>
            <option value="verse">Verse</option>
          </select>
        </label>

        <label className="field">
          <span>Reason code</span>
          <input type="text" placeholder="Exact reason code" value={reasonFilter} onChange={(event) => setReasonFilter(event.target.value.trim())} />
        </label>

        <label className="field">
          <span>Sort</span>
          <select value={sortMode} onChange={(event) => setSortMode(event.target.value)}>
            {MODERATION_SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
      </div>

      {tab === "flagged" && canBatchClear && !selectionMode ? (
        <div className="inline-hint inline-hint--action">
          <span>False positives can be cleared in bulk from the flagged queue.</span>
          <button type="button" className="button button--secondary" onClick={() => { setSelectionMode(true); setFocusedKey(""); }}>
            Bulk clear flagged
          </button>
        </div>
      ) : null}

      {notice ? <div className="inline-success" role="status">{notice}</div> : null}
      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <div className="queue-layout">
        <div className="table-shell">
          <div className="table-meta">
            <span>
              {loading ? "Loading queue…" : `${visibleItems.length} shown`}
              {!loading && visibleItems.length !== items.length ? ` of ${items.length} loaded` : ""}
            </span>
            <div className="inline-actions">
              <button type="button" className="button button--ghost" onClick={() => setOffset((current) => Math.max(0, current - PAGE_SIZE))} disabled={offset === 0 || loading}>
                ← Previous
              </button>
              <button type="button" className="button button--ghost" onClick={() => setOffset((current) => current + PAGE_SIZE)} disabled={loading || !hasNextPage}>
                Next →
              </button>
            </div>
          </div>

          <div className="table-scroll" data-rows style={{ "--table-rows": 12, "--table-row-height": "3.1rem" }}>
            <table className="data-table data-table--compact">
              <thead>
                <tr>
                  {selectionMode ? (
                    <th className="data-table__select">
                      <input
                        type="checkbox"
                        aria-label={allVisibleSelected ? "Deselect all shown" : "Select all shown"}
                        checked={allVisibleSelected}
                        ref={(node) => { if (node) node.indeterminate = someVisibleSelected; }}
                        onChange={toggleSelectAllVisible}
                        disabled={!visibleItems.length}
                      />
                    </th>
                  ) : null}
                  <th>Subject</th>
                  <th>Reason</th>
                  <th>Confidence</th>
                  <th>In queue</th>
                  <th>Assigned</th>
                  <th className="data-table__actions">Review</th>
                </tr>
              </thead>
              <tbody>
                {!loading && !visibleItems.length ? (
                  <tr>
                    <td colSpan={selectionMode ? 7 : 6}><div className="empty-state">No queue items match the current filters.</div></td>
                  </tr>
                ) : null}

                {visibleItems.map((item) => {
                  const key = queueItemKey(item);
                  const top = getTopConfidence(item.confidence_scores);
                  const isFocused = focusedKey === key;

                  return (
                    <tr
                      key={key}
                      className={`data-table__interactive-row${isFocused ? " is-selected" : ""}`}
                      onClick={() => { if (!selectionMode) setFocusedKey(isFocused ? "" : key); }}
                      tabIndex={selectionMode ? -1 : 0}
                      onKeyDown={(event) => {
                        if (selectionMode) return;
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setFocusedKey(isFocused ? "" : key);
                        }
                      }}
                      aria-selected={isFocused}
                    >
                      {selectionMode ? (
                        <td className="data-table__select">
                          <input
                            type="checkbox"
                            checked={selectedKeys.has(key)}
                            onChange={() => toggleSelection(item)}
                            onClick={(event) => event.stopPropagation()}
                            aria-label={`Select ${item.subject_type} ${item.subject_id}`}
                          />
                        </td>
                      ) : null}
                      <td>
                        <div className="queue-row__subject">
                          <StatusBadge tone="neutral">{formatSubjectType(item.subject_type)}</StatusBadge>
                          <span className="mono queue-row__id">{item.subject_id}</span>
                          <span className="muted">{formatOrigin(item.origin_architecture, item.verse_type)}</span>
                        </div>
                      </td>
                      <td>
                        <span>{(item.reason_codes || []).slice(0, 2).map(formatReasonCode).join(", ") || "—"}</span>
                        {(item.reason_codes || []).length > 2 ? (
                          <span className="muted"> +{item.reason_codes.length - 2}</span>
                        ) : null}
                      </td>
                      <td className="mono">{formatScore(top.value)}</td>
                      <td><PortalTime value={item.updated_at || item.created_at} relative /></td>
                      <td>
                        {item.assigned_to
                          ? <span className="mono">{directory.byId.get(item.assigned_to)?.username || "assigned"}</span>
                          : <span className="muted">Unassigned</span>}
                      </td>
                      <td className="data-table__actions">
                        <button
                          type="button"
                          className={`button ${isFocused ? "button--accent" : "button--secondary"}`}
                          onClick={(event) => { event.stopPropagation(); setFocusedKey(isFocused ? "" : key); }}
                          disabled={selectionMode}
                        >
                          {isFocused ? "Open" : "Review"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {selectionMode ? (
          <QueueBatchPanel
            selected={selectedItems}
            armed={armedBatch}
            can={can}
            busy={busyAction === "batch"}
            onArm={(action) => setArmedBatch({
              action,
              items: selectedItems,
              keys: selectedItems.map(queueItemKey),
            })}
            onDisarm={() => setArmedBatch(null)}
            onConfirm={handleBatchConfirm}
            onExit={() => { setSelectionMode(false); setSelectedKeys(new Set()); setArmedBatch(null); }}
          />
        ) : focusedItem ? (
          <QueueActionPanel
            item={focusedItem}
            can={can}
            assigneeOptions={directory}
            busy={Boolean(busyAction)}
            onAction={(actionKey, payload) => handleAction(focusedItem, actionKey, payload)}
            onAssign={(assigneeAccountId) => handleAssign(focusedItem, assigneeAccountId)}
            onOpenDetail={() => openDetail(focusedItem)}
            onClose={() => setFocusedKey("")}
          />
        ) : null}
      </div>
    </section>
  );
}
