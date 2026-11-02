import PageHeading from "../components/PageHeading.jsx";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import PortalTime from "../components/PortalTime.jsx";
import { NewDataBanner } from "../components/LiveStatus.jsx";
import Paginator from "../components/Paginator.jsx";
import QueueActionPanel, { QueueBatchPanel } from "../components/QueueActionPanel.jsx";
import HeldMediaList from "../components/HeldMediaList.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { loadAccountDirectory } from "../lib/accountDirectory.js";
import { api } from "../lib/api.js";
import { MODERATION_SORT_OPTIONS, REASON_CODES, SUBJECT_TYPES } from "../lib/constants.js";
import {
  formatOrigin,
  formatReasonCode,
  formatScore,
  formatSubjectType,
  getTopConfidence,
  sortModerationItems,
} from "../lib/format.js";
import { usePortal } from "../portal/PortalContext.jsx";
import { ADMISSION_STAGE_LABEL, admissionStageOf, isChildSafetyRestricted } from "../lib/mediaSafety.js";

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

// Which sorts the SERVER can honour across the whole dataset, and which the
// browser can only apply to the page it holds. `privQueryContract.js` holds the
// authoritative list; this mirror exists so the screen can label the difference
// rather than presenting both as the same promise.
const SERVER_SORTS = new Set(["time-desc", "time-asc"]);
const PAGE_SORTS = new Set(["confidence-desc", "confidence-asc"]);

function queueItemKey(item) {
  return `${item.subject_type}:${item.subject_id}`;
}

/**
 * Why an item is in the queue when nobody reported it.
 *
 * The publication gate soft-hides a submission at insert and the DB trigger
 * copies its block onto `moderation_subject_state.metadata.publicationGate`.
 * That was reaching the screen already — but only inside the raw JSON dump on
 * the detail view, which meant the queue could not tell an operator the one
 * thing they need to triage: whether this is a suspected violation, or
 * something nothing could screen at all.
 */
const HOLD_REASON_LABEL = {
  provider_unavailable: "Not screened — screening unavailable",
  unsupported_format: "Not screened — no classifier for this format",
  uncertain_result: "Awaiting scan result",
  awaiting_human_review: "Sent for human review",
  awaiting_attached_file: "Waiting for its attached file check",
};

function holdReasonOf(item) {
  // Media admission (messages, profile slots): checking vs a person's queue.
  const admission = item?.metadata?.admission;
  if (admission && typeof admission === "object" && !item?.metadata?.publicationGate) {
    const stage = admissionStageOf(item);
    return stage ? ADMISSION_STAGE_LABEL[stage] : null;
  }
  const gate = item?.metadata?.publicationGate;
  if (!gate || gate.hold !== true) return null;
  const label = HOLD_REASON_LABEL[gate.holdReason] || gate.holdReason || "Held at publication";
  const stage = admissionStageOf(item);
  return stage ? `${label} · ${ADMISSION_STAGE_LABEL[stage]}` : label;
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
  const [limit, setLimit] = useState(PAGE_SIZE);
  // R3 / F-15 — the server's description of the answer, not the browser's guess
  // at it. `page` carries the real matching total; `facets` carry every value
  // the system can emit, so a filter option exists whether or not it happens to
  // appear on the loaded page; `sortScope` says whether the sort covered the
  // dataset or only this page.
  const [page, setPage] = useState(null);
  const [facets, setFacets] = useState(null);
  const [sortScope, setSortScope] = useState("dataset");
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState(new Set());
  const [focusedKey, setFocusedKey] = useState("");
  const [directory, setDirectory] = useState({ accounts: [], byId: new Map() });
  const [busyAction, setBusyAction] = useState("");
  // The armed batch captures its own target list, so a later filter or
  // selection change cannot silently redirect a reviewed confirmation.
  const [armedBatch, setArmedBatch] = useState(null);

  const rawTab = searchParams.get("tab");
  const tab = rawTab === "flagged" ? "flagged" : rawTab === "held" ? "held" : "pending";
  const subjectTypeFilter = searchParams.get("subjectType") || "all";
  const assignedToFilter = searchParams.get("assignedTo") || "";
  // Origin, reason and sort used to be component state applied to the loaded
  // page. They are server predicates now, so they belong in the URL with the
  // others: a filtered queue is a shareable view of the queue. All three are
  // members of a CLOSED vocabulary — no free text is placed in browser history.
  const originFilter = searchParams.get("origin") || "all";
  const reasonFilter = searchParams.get("reasonCode") || "";
  const sortMode = SERVER_SORTS.has(searchParams.get("sort")) || PAGE_SORTS.has(searchParams.get("sort"))
    ? searchParams.get("sort")
    : "time-desc";
  const assignedToMe = assignedToFilter === String(account?.id || "");
  const canBatchActions = can("batch_action");
  const canBatchClear = canBatchActions && can("clear_content");

  const loadQueue = useCallback(async () => {
    // The held-media tab loads its own list (HeldMediaList).
    if (tab === "held") { setLoading(false); return; }
    setLoading(true);
    setError("");

    try {
      const payload = await api.get(tab === "flagged" ? "/queue/flagged" : "/queue/pending", {
        query: {
          limit,
          offset,
          assignedTo: assignedToFilter || undefined,
          subjectType: subjectTypeFilter !== "all" ? subjectTypeFilter : undefined,
          origin: originFilter !== "all" ? originFilter : undefined,
          reasonCode: reasonFilter || undefined,
          // A confidence sort has no server predicate yet, so the server is
          // asked for the default order and told nothing it cannot honour.
          sort: SERVER_SORTS.has(sortMode) ? sortMode : undefined,
        },
      });

      setItems(Array.isArray(payload?.items) ? payload.items : []);
      setPage(payload?.page || null);
      if (payload?.facets) setFacets(payload.facets);
      setSortScope(SERVER_SORTS.has(sortMode) ? (payload?.sortScope || "dataset") : "page");
    } catch (loadError) {
      setError(loadError?.status === 503 ? "" : loadError?.message || "Unable to load the moderation queue.");
      setItems([]);
      setPage(null);
    } finally {
      setLoading(false);
    }
  }, [assignedToFilter, limit, offset, originFilter, reasonFilter, sortMode, subjectTypeFilter, tab]);

  useEffect(() => { loadQueue(); }, [loadQueue]);

  // ── R6 — QUEUE DEPTH, ON A SHARED 60-SECOND COUNT ────────────────────────
  //
  // The queue is NOT on the live stream. It is a review list an operator works
  // through row by row, and the rule for one of those is that nothing may
  // reorder it, remove the row under the cursor, move the scroll position or
  // discard a selection. A live feed into this list would do all four.
  //
  // What it gets instead is the cheap thing that is actually useful: a periodic
  // count of the SAME filtered set, which announces that the queue has moved
  // and leaves the decision to reload with the operator. `limit: 1` makes it a
  // count query, and the exact count is served by the same index the list uses.
  //
  // It stops entirely while the tab is hidden, while a batch is armed, and
  // while a row is open — background work for a surface nobody is looking at,
  // or a prompt interrupting a decision, are both defects of their own.
  const [depthDrift, setDepthDrift] = useState(0);
  const knownTotal = page?.totalIsKnown ? page.total : null;

  useEffect(() => { setDepthDrift(0); }, [knownTotal, tab, subjectTypeFilter, originFilter, reasonFilter, assignedToFilter]);

  useEffect(() => {
    if (tab === "held" || knownTotal === null || armedBatch || focusedKey) return undefined;
    let cancelled = false;

    async function pollDepth() {
      if (document.hidden) return;
      try {
        const payload = await api.get(tab === "flagged" ? "/queue/flagged" : "/queue/pending", {
          query: {
            limit: 1,
            offset: 0,
            assignedTo: assignedToFilter || undefined,
            subjectType: subjectTypeFilter !== "all" ? subjectTypeFilter : undefined,
            origin: originFilter !== "all" ? originFilter : undefined,
            reasonCode: reasonFilter || undefined,
          },
        });
        if (cancelled) return;
        const current = payload?.page?.totalIsKnown ? payload.page.total : null;
        if (current !== null && current !== knownTotal) setDepthDrift(Math.abs(current - knownTotal));
      } catch {
        // A failed depth check is not an error worth interrupting a review for.
        // The list itself is unaffected and the next tick tries again.
      }
    }

    const timer = window.setInterval(pollDepth, 60_000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [assignedToFilter, armedBatch, focusedKey, knownTotal, originFilter, reasonFilter, subjectTypeFilter, tab]);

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

  // Every filter is now a server predicate applied BEFORE pagination, so the
  // rows that arrived are the rows to show. Re-filtering them here is what
  // produced "3 items loaded" on a queue holding hundreds of matches.
  //
  // The confidence sorts are the one exception and are marked as such: the
  // value is the maximum inside a jsonb object, which needs the prepared
  // `top_confidence` column to sort across the dataset. Until that is applied,
  // this reorders the loaded page and the scope notice says so.
  const visibleItems = useMemo(
    () => (SERVER_SORTS.has(sortMode) ? items : sortModerationItems(items, sortMode)),
    [items, sortMode],
  );

  // Facets come from the server's declared vocabulary. The local constants are
  // the fallback for a server that has not been redeployed — never the page's
  // own rows, which is the defect being repaired.
  const subjectTypeOptions = facets?.subjectTypes?.length ? facets.subjectTypes : SUBJECT_TYPES;
  const originOptions = facets?.origins?.length ? facets.origins : ["main", "verse"];
  const reasonOptions = facets?.reasonCodes?.length ? facets.reasonCodes : REASON_CODES;

  const activeFilterCount = [
    subjectTypeFilter !== "all",
    originFilter !== "all",
    Boolean(reasonFilter),
    Boolean(assignedToFilter),
  ].filter(Boolean).length;

  function clearFilters() {
    const params = new URLSearchParams();
    if (tab === "flagged") params.set("tab", "flagged");
    if (sortMode !== "time-desc") params.set("sort", sortMode);
    setOffset(0);
    setSearchParams(params);
  }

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

  // A filter that used to reorder fifty loaded rows now re-queries the queue,
  // so changing one must return to the first page — otherwise page 4 of the old
  // result set is requested against a different, possibly shorter, set.
  function updateFilter(key, value) {
    updateSearch({ [key]: value });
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
    if (item.subject_type === "post" && ["clear", "restore"].includes(actionKey)) {
      openDetail(item);
      return;
    }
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
    if (armedBatch.action === "clear" && armedBatch.items.some((item) => item.subject_type === "post")) {
      setError("Open each post's detail and review its current content before clearing it.");
      setArmedBatch(null);
      return;
    }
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
      <PageHeading>
        {tab === "held" ? null : (<>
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
        </>)}
      </PageHeading>

      <div className="tabs">
        <button type="button" className={`tab${tab === "pending" ? " tab--active" : ""}`} onClick={() => updateSearch({ tab: "pending" })}>
          Pending
        </button>
        <button type="button" className={`tab${tab === "flagged" ? " tab--active" : ""}`} onClick={() => updateSearch({ tab: "flagged" })}>
          Flagged
        </button>
        <button type="button" className={`tab${tab === "held" ? " tab--active" : ""}`} onClick={() => updateSearch({ tab: "held" })}>
          Held media
        </button>
      </div>

      {tab === "held" ? <HeldMediaList /> : null}
      {tab === "held" ? null : (<>

      <div className="toolbar">
        <label className="field">
          <span>Subject type</span>
          <select value={subjectTypeFilter} onChange={(event) => updateFilter("subjectType", event.target.value)}>
            <option value="all">All</option>
            {subjectTypeOptions.map((subjectType) => (
              <option key={subjectType} value={subjectType}>{formatSubjectType(subjectType)}</option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Origin</span>
          <select value={originFilter} onChange={(event) => updateFilter("origin", event.target.value)}>
            <option value="all">All origins</option>
            {originOptions.map((origin) => (
              <option key={origin} value={origin}>{formatOrigin(origin)}</option>
            ))}
          </select>
        </label>

        {/* Was a free-text box matched against the loaded page, so a typo and a
            reason with no rows on this page looked identical. It is the declared
            vocabulary now: every code the platform can emit, whether or not one
            is present in the rows currently on screen. */}
        <label className="field">
          <span>Reason code</span>
          <select value={reasonFilter} onChange={(event) => updateFilter("reasonCode", event.target.value)}>
            <option value="">Any reason</option>
            {reasonOptions.map((code) => (
              <option key={code} value={code}>{formatReasonCode(code)}</option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Sort</span>
          <select value={sortMode} onChange={(event) => updateFilter("sort", event.target.value)}>
            {MODERATION_SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}{PAGE_SORTS.has(option.value) ? " (this page)" : ""}
              </option>
            ))}
          </select>
        </label>

        {activeFilterCount > 0 ? (
          <button type="button" className="button button--ghost queue-toolbar__clear" onClick={clearFilters}>
            Clear {activeFilterCount} filter{activeFilterCount === 1 ? "" : "s"}
          </button>
        ) : null}
      </div>

      {sortScope === "page" ? (
        <p className="inline-hint inline-hint--scope" role="note">
          <strong>This sort covers the {visibleItems.length} loaded {visibleItems.length === 1 ? "item" : "items"}, not the whole queue.</strong>{" "}
          Confidence is stored inside each item&apos;s score object, which the queue cannot order by
          across pages yet. Sorting by time covers everything that matches these filters.
        </p>
      ) : null}

      {tab === "flagged" && canBatchClear && !selectionMode ? (
        <div className="inline-hint inline-hint--action">
          <span>Post approvals require reviewing each current content detail. Other subjects can be cleared in bulk.</span>
          <button type="button" className="button button--secondary" onClick={() => { setSelectionMode(true); setFocusedKey(""); }}>
            Bulk clear flagged
          </button>
        </div>
      ) : null}

      {notice ? <div className="inline-success" role="status">{notice}</div> : null}
      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      {/* A PROMPT, never an automatic reload: this list must not reorder, drop
          the row being read, or move the scroll position on its own. */}
      <NewDataBanner
        count={depthDrift}
        label="queue"
        message={`The number of items matching these filters has changed by ${depthDrift} since this page was loaded.`}
        onRefresh={() => { setDepthDrift(0); loadQueue(); }}
      />

      <div className="queue-layout">
        <div className="table-shell">
          <div className="table-meta">
            {/* The count and the pager describe the SAME set now: the server
                applied every filter before paginating and returned the matching
                total with the rows. */}
            <span>
              {loading
                ? "Loading queue…"
                : page?.totalIsKnown
                  ? `${page.total.toLocaleString()} ${page.total === 1 ? "item" : "items"} match these filters`
                  : `${visibleItems.length} shown`}
            </span>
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
                  <th>Hold</th>
                  <th>Confidence</th>
                  <th>In queue</th>
                  <th>Assigned</th>
                  <th className="data-table__actions">Review</th>
                </tr>
              </thead>
              <tbody>
                {!loading && !visibleItems.length ? (
                  <tr>
                    <td colSpan={selectionMode ? 8 : 7}><div className="empty-state">No queue items match the current filters.</div></td>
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
                        {isChildSafetyRestricted(item) ? (
                          <StatusBadge tone="danger">Restricted</StatusBadge>
                        ) : null}
                        <span>{(item.reason_codes || []).slice(0, 2).map(formatReasonCode).join(", ") || "—"}</span>
                        {(item.reason_codes || []).length > 2 ? (
                          <span className="muted"> +{item.reason_codes.length - 2}</span>
                        ) : null}
                      </td>
                      <td>
                        {holdReasonOf(item)
                          ? <span className="queue-hold-reason">{holdReasonOf(item)}</span>
                          : <span className="muted">—</span>}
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

          <Paginator
            offset={offset}
            limit={limit}
            loadedCount={visibleItems.length}
            page={page}
            disabled={loading}
            label="queue items"
            onChange={(next) => { setOffset(next.offset); setLimit(next.limit); }}
          />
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
      </>)}
    </section>
  );
}
