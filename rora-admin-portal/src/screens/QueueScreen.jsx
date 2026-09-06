import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import ModerationActionBar from "../components/ModerationActionBar.jsx";
import ReasonCodeField from "../components/ReasonCodeField.jsx";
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
import PortalTime from "../components/PortalTime.jsx";
import { usePortal } from "../portal/PortalContext.jsx";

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
  const [assigneeOptions, setAssigneeOptions] = useState([]);
  const [assigningKey, setAssigningKey] = useState("");
  const [assignDraft, setAssignDraft] = useState("");
  const [busyAction, setBusyAction] = useState("");
  const [batchAction, setBatchAction] = useState("");
  const [batchReasonCodes, setBatchReasonCodes] = useState([]);
  const [batchNote, setBatchNote] = useState("");
  const [batchResult, setBatchResult] = useState(null);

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

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    if (!can("assign_queue_items")) return;

    let cancelled = false;
    loadAccountDirectory(["mod"])
      .then((directory) => {
        if (!cancelled) {
          setAssigneeOptions(directory.accounts.filter((entry) => entry.tier === "mod"));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAssigneeOptions([]);
        }
      });

    return () => {
      cancelled = true;
    };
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
  const selectionIncludesSeedAssets = useMemo(
    () => selectedItems.some((item) => item.subject_type === "seed_asset"),
    [selectedItems],
  );

  useEffect(() => {
    if (selectionIncludesSeedAssets && batchAction === "soft-hide") {
      setBatchAction("");
      setBatchReasonCodes([]);
      setBatchNote("");
    }
  }, [batchAction, selectionIncludesSeedAssets]);

  function resetBatchState() {
    setBatchAction("");
    setBatchReasonCodes([]);
    setBatchNote("");
    setBatchResult(null);
  }

  function enableSelectionMode() {
    setSelectionMode(true);
    setSelectedKeys(new Set());
    setAssigningKey("");
    setAssignDraft("");
    resetBatchState();
  }

  function disableSelectionMode() {
    setSelectionMode(false);
    setSelectedKeys(new Set());
    setAssigningKey("");
    setAssignDraft("");
    resetBatchState();
  }

  function beginBatchAction(actionKey) {
    setBatchAction(actionKey);
    setBatchNote("");
    setBatchReasonCodes([]);
    setBatchResult(null);
  }

  function updateSearch(next) {
    const params = new URLSearchParams(searchParams);
    Object.entries(next).forEach(([key, value]) => {
      if (!value || value === "all") {
        params.delete(key);
      } else {
        params.set(key, value);
      }
    });
    setOffset(0);
    setSearchParams(params);
  }

  function toggleSelection(item) {
    const key = queueItemKey(item);
    setSelectedKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  function toggleSelectAllVisible() {
    setSelectedKeys((current) => {
      const visibleKeys = visibleItems.map(queueItemKey);
      const allSelected = visibleKeys.length > 0 && visibleKeys.every((key) => current.has(key));
      if (allSelected) {
        const next = new Set(current);
        for (const key of visibleKeys) next.delete(key);
        return next;
      }
      const next = new Set(current);
      for (const key of visibleKeys) next.add(key);
      return next;
    });
  }

  const allVisibleSelected = visibleItems.length > 0 && visibleItems.every((item) => selectedKeys.has(queueItemKey(item)));
  const someVisibleSelected = !allVisibleSelected && visibleItems.some((item) => selectedKeys.has(queueItemKey(item)));

  async function handleAction(item, actionKey, { reasonCodes, note } = {}) {
    setBusyAction(queueItemKey(item));
    setError("");
    setNotice("");

    try {
      await api.post(ACTION_ENDPOINTS[actionKey], {
        subjectType: item.subject_type,
        subjectId: item.subject_id,
        reasonCodes,
        note,
      });
      setNotice("Queue item updated.");
      await loadQueue();
    } catch (actionError) {
      setError(actionError?.message || "Unable to update the queue item.");
    } finally {
      setBusyAction("");
    }
  }

  async function handleAssign(itemsToAssign, assigneeAccountId) {
    if (!assigneeAccountId) return;
    setBusyAction("assign");
    setError("");
    setNotice("");

    try {
      await api.post("/queue/assign", {
        assigneeAccountId,
        items: itemsToAssign.map((item) => ({
          subjectType: item.subject_type,
          subjectId: item.subject_id,
        })),
      });
      setAssigningKey("");
      setAssignDraft("");
      setNotice(itemsToAssign.length > 1 ? `Assigned ${itemsToAssign.length} queue items.` : "Queue item assigned.");
      await loadQueue();
    } catch (actionError) {
      setError(actionError?.message || "Unable to assign queue items.");
    } finally {
      setBusyAction("");
    }
  }

  async function handleBatchConfirm() {
    if (!batchAction || !selectedItems.length) return;

    setBusyAction("batch");
    setError("");
    setNotice("");

    try {
      const payload = await api.post("/actions/batch", {
        action: batchAction,
        reasonCodes: batchReasonCodes,
        note: batchNote.trim() || undefined,
        items: selectedItems.map((item) => ({
          subjectType: item.subject_type,
          subjectId: item.subject_id,
        })),
      });
      setBatchResult(payload);
      setNotice(`Batch action complete. ${payload?.processed || 0} processed, ${payload?.failed || 0} failed.`);
      setSelectedKeys(new Set());
      setBatchAction("");
      setBatchReasonCodes([]);
      setBatchNote("");
      await loadQueue();
    } catch (actionError) {
      setError(actionError?.message || "Unable to run the batch action.");
    } finally {
      setBusyAction("");
    }
  }

  return (
    <section className="screen-panel screen-panel--queue">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Moderation</p>
          <h1>Review Queue</h1>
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

      <div className="toolbar toolbar--compact">
        <div className="inline-actions">
          {canBatchActions ? (
            <button
              type="button"
              className={`button ${selectionMode ? "button--accent" : "button--ghost"}`}
              onClick={() => {
                if (selectionMode) {
                  disableSelectionMode();
                } else {
                  enableSelectionMode();
                }
              }}
            >
              {selectionMode ? "Exit select" : "Select"}
            </button>
          ) : null}
          <button
            type="button"
            className={`button ${assignedToMe ? "button--accent" : "button--ghost"}`}
            onClick={() => updateSearch({ assignedTo: assignedToMe ? "" : String(account?.id || "") })}
          >
            Assigned to me
          </button>
        </div>
      </div>

      {tab === "flagged" && canBatchClear ? (
        !selectionMode ? (
          <div className="inline-hint inline-hint--action">
            <span>False positives can be cleared in bulk from the flagged queue.</span>
            <button type="button" className="button button--secondary" onClick={enableSelectionMode}>
              Bulk clear flagged
            </button>
          </div>
        ) : selectedItems.length ? (
          <div className="inline-hint">
            Use <strong>Clear</strong> in the batch bar to clear the selected flagged items together.
          </div>
        ) : (
          <div className="inline-hint">
            Select one or more flagged items to enable bulk clear.
          </div>
        )
      ) : null}

      {notice ? <div className="inline-success" role="status">{notice}</div> : null}
      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <div className="table-shell">
        <div className="table-meta">
          <span>{loading ? "Loading queue…" : `${visibleItems.length} items loaded`}</span>
          <div className="inline-actions">
            <button type="button" className="button button--ghost" onClick={loadQueue} disabled={loading}>
              {loading ? "Refreshing…" : "Refresh"}
            </button>
            <button type="button" className="button button--ghost" onClick={() => setOffset((current) => Math.max(0, current - PAGE_SIZE))} disabled={offset === 0 || loading}>
              Previous
            </button>
            <button type="button" className="button button--ghost" onClick={() => setOffset((current) => current + PAGE_SIZE)} disabled={loading || !hasNextPage}>
              Next
            </button>
          </div>
        </div>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                {selectionMode ? (
                  <th>
                    <input
                      type="checkbox"
                      aria-label={allVisibleSelected ? "Deselect all visible" : "Select all visible"}
                      checked={allVisibleSelected}
                      ref={(node) => {
                        if (node) node.indeterminate = someVisibleSelected;
                      }}
                      onChange={toggleSelectAllVisible}
                      disabled={!visibleItems.length}
                    />
                  </th>
                ) : null}
                <th>Type</th>
                <th>Origin</th>
                <th>Assigned</th>
                <th>Reason codes</th>
                <th>Confidence</th>
                <th>Time in queue</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {!loading && !visibleItems.length ? (
                <tr>
                  <td colSpan={selectionMode ? 8 : 7}><div className="empty-state">No queue items match the current filters.</div></td>
                </tr>
              ) : null}

              {visibleItems.map((item) => {
                const topConfidence = getTopConfidence(item.confidence_scores);
                const rowKey = queueItemKey(item);
                const assignOpen = assigningKey === rowKey;

                return (
                  <tr key={rowKey}>
                    {selectionMode ? (
                      <td>
                        <input type="checkbox" checked={selectedKeys.has(rowKey)} onChange={() => toggleSelection(item)} aria-label={`Select ${rowKey}`} />
                      </td>
                    ) : null}
                    <td>
                      <div className="stacked-cell">
                        <StatusBadge tone="neutral">{formatSubjectType(item.subject_type)}</StatusBadge>
                        <span className="mono">{item.subject_id}</span>
                      </div>
                    </td>
                    <td>{formatOrigin(item.origin_architecture, item.verse_type)}</td>
                    <td className="mono">{item.assigned_to || "Unassigned"}</td>
                    <td>
                      <div className="tag-list">
                        {(item.reason_codes || []).map((reasonCode) => (
                          <StatusBadge key={reasonCode} tone="neutral">{formatReasonCode(reasonCode)}</StatusBadge>
                        ))}
                      </div>
                    </td>
                    <td>
                      <div className="stacked-cell">
                        <span>{formatScore(topConfidence.value)}</span>
                        <span className="muted">{topConfidence.code ? formatReasonCode(topConfidence.code) : "No score"}</span>
                      </div>
                    </td>
                    <td><PortalTime value={item.updated_at || item.created_at} relative /></td>
                    <td>
                      <div className="list-column">
                        {can("assign_queue_items") ? (
                          <div className="inline-actions inline-actions--wrap">
                            {!assignOpen ? (
                              <button type="button" className="button button--ghost" onClick={() => {
                                setAssigningKey(rowKey);
                                setAssignDraft("");
                              }}>
                                Assign
                              </button>
                            ) : (
                              <>
                                <select className="inline-select" value={assignDraft} onChange={(event) => setAssignDraft(event.target.value)}>
                                  <option value="">Select mod</option>
                                  {assigneeOptions.map((entry) => (
                                    <option key={entry.id} value={entry.id}>{entry.username}</option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  className="button button--ghost"
                                  onClick={() => handleAssign([item], assignDraft)}
                                  disabled={busyAction === "assign" || !assignDraft}
                                >
                                  Save
                                </button>
                                <button type="button" className="button button--link" onClick={() => setAssigningKey("")} disabled={busyAction === "assign"}>
                                  Cancel
                                </button>
                              </>
                            )}
                          </div>
                        ) : null}

                        <ModerationActionBar
                          item={item}
                          can={can}
                          onViewDetail={() => navigate(`/queue/item/${item.subject_type}/${item.subject_id}`, {
                            state: {
                              from: {
                                pathname: location.pathname,
                                search: location.search,
                              },
                              fromLabel: tab === "flagged" ? "Back to flagged queue" : "Back to pending queue",
                            },
                          })}
                          onAction={(actionKey, payload) => handleAction(item, actionKey, payload)}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {canBatchActions && selectionMode && selectedItems.length ? (
        <div className="batch-bar">
          <div className="batch-bar__summary">
            <strong>{selectedItems.length} selected</strong>
            <span>{tab === "flagged" ? "Flagged queue" : "Pending queue"}</span>
          </div>

          {!batchAction ? (
            <div className="inline-actions inline-actions--wrap">
              {canBatchClear ? <button type="button" className="button button--accent" onClick={() => beginBatchAction("clear")}>Clear</button> : null}
              {!selectionIncludesSeedAssets && can("soft_hide_content") ? <button type="button" className="button button--ghost" onClick={() => beginBatchAction("soft-hide")}>Soft-hide</button> : null}
              {can("quarantine_content") ? <button type="button" className="button button--ghost" onClick={() => beginBatchAction("quarantine")}>Quarantine</button> : null}
              {can("remove_content") ? <button type="button" className="button button--ghost" onClick={() => beginBatchAction("remove")}>Remove</button> : null}
            </div>
          ) : (
            <div className="batch-bar__confirm">
              <p>This will {batchAction} {selectedItems.length} {selectedItems.length === 1 ? "item" : "items"} platform-wide.</p>
              <label className="field">
                <span>Operator note</span>
                <textarea
                  rows={4}
                  maxLength={1000}
                  value={batchNote}
                  onChange={(event) => setBatchNote(event.target.value)}
                  placeholder="Optional. Applied to each moderation action in this batch."
                />
              </label>
              <p className="screen-note">Optional. Stored in the moderation audit trail. {batchNote.length}/1000</p>
              {["quarantine", "remove"].includes(batchAction) ? (
                <ReasonCodeField value={batchReasonCodes} onChange={setBatchReasonCodes} required />
              ) : null}
              <div className="inline-actions inline-actions--wrap">
                <button
                  type="button"
                  className="button button--accent"
                  onClick={handleBatchConfirm}
                  disabled={busyAction === "batch" || (["quarantine", "remove"].includes(batchAction) && !batchReasonCodes.length)}
                >
                  {busyAction === "batch" ? "Processing…" : "Confirm"}
                </button>
                <button
                  type="button"
                  className="button button--ghost"
                  onClick={resetBatchState}
                  disabled={busyAction === "batch"}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {batchResult ? <div className="batch-bar__result">{batchResult.processed || 0} processed, {batchResult.failed || 0} failed</div> : null}
        </div>
      ) : null}
    </section>
  );
}
