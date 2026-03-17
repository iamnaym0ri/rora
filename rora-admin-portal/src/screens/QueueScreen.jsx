import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import ModerationActionBar from "../components/ModerationActionBar.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { MODERATION_SORT_OPTIONS, SUBJECT_TYPES } from "../lib/constants.js";
import {
  formatOrigin,
  formatReasonCode,
  formatRelativeTime,
  formatScore,
  formatSubjectType,
  getTopConfidence,
  sortModerationItems,
} from "../lib/format.js";
import { usePortal } from "../portal/PortalContext.jsx";

const ACTION_ENDPOINTS = {
  clear: "/actions/clear",
  "soft-hide": "/actions/soft-hide",
  quarantine: "/actions/quarantine",
  remove: "/actions/remove",
  restore: "/actions/restore",
};

const PAGE_SIZE = 50;

export default function QueueScreen() {
  const navigate = useNavigate();
  const { can } = usePortal();
  const [searchParams, setSearchParams] = useSearchParams();
  const [items, setItems] = useState([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [offset, setOffset] = useState(0);
  const [originFilter, setOriginFilter] = useState("all");
  const [reasonFilter, setReasonFilter] = useState("");
  const [sortMode, setSortMode] = useState("time-desc");

  const tab = searchParams.get("tab") === "flagged" ? "flagged" : "pending";
  const subjectTypeFilter = searchParams.get("subjectType") || "all";

  useEffect(() => {
    let cancelled = false;

    async function loadQueue() {
      setLoading(true);
      setError("");

      try {
        const payload = await api.get(tab === "flagged" ? "/queue/flagged" : "/queue/pending", {
          query: {
            limit: PAGE_SIZE,
            offset,
            subjectType: tab === "pending" && subjectTypeFilter !== "all" ? subjectTypeFilter : undefined,
          },
        });

        if (!cancelled) {
          setItems(Array.isArray(payload?.items) ? payload.items : []);
          setCount(Number(payload?.count || 0));
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError?.status === 503 ? "" : loadError?.message || "Unable to load the moderation queue.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadQueue();

    return () => {
      cancelled = true;
    };
  }, [offset, subjectTypeFilter, tab]);

  const visibleItems = useMemo(() => {
    const filtered = items.filter((item) => {
      if (subjectTypeFilter !== "all" && item.subject_type !== subjectTypeFilter) return false;
      if (originFilter !== "all" && item.origin_architecture !== originFilter) return false;
      if (reasonFilter && !item.reason_codes?.includes(reasonFilter)) return false;
      return true;
    });

    return sortModerationItems(filtered, sortMode);
  }, [items, originFilter, reasonFilter, sortMode, subjectTypeFilter]);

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

  async function handleAction(item, actionKey, { reasonCodes } = {}) {
    await api.post(ACTION_ENDPOINTS[actionKey], {
      subjectType: item.subject_type,
      subjectId: item.subject_id,
      reasonCodes,
    });

    const payload = await api.get(tab === "flagged" ? "/queue/flagged" : "/queue/pending", {
      query: {
        limit: PAGE_SIZE,
        offset,
        subjectType: tab === "pending" && subjectTypeFilter !== "all" ? subjectTypeFilter : undefined,
      },
    });

    setItems(Array.isArray(payload?.items) ? payload.items : []);
    setCount(Number(payload?.count || 0));
  }

  return (
    <section className="screen-panel">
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
              <option key={subjectType} value={subjectType}>
                {formatSubjectType(subjectType)}
              </option>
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
          <input
            type="text"
            placeholder="Filter exact reason code"
            value={reasonFilter}
            onChange={(event) => setReasonFilter(event.target.value.trim())}
          />
        </label>

        <label className="field">
          <span>Sort</span>
          <select value={sortMode} onChange={(event) => setSortMode(event.target.value)}>
            {MODERATION_SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error ? <div className="inline-error">{error}</div> : null}

      <div className="table-shell">
        <div className="table-meta">
          <span>{loading ? "Loading queue…" : `${visibleItems.length} visible of ${count}`}</span>
          <div className="inline-actions">
            <button type="button" className="button button--ghost" onClick={() => setOffset((current) => Math.max(0, current - PAGE_SIZE))} disabled={offset === 0 || loading}>
              Previous
            </button>
            <button type="button" className="button button--ghost" onClick={() => setOffset((current) => current + PAGE_SIZE)} disabled={loading || count < PAGE_SIZE}>
              Next
            </button>
          </div>
        </div>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Type</th>
                <th>Origin</th>
                <th>Reason codes</th>
                <th>Confidence</th>
                <th>Time in queue</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {!loading && !visibleItems.length ? (
                <tr>
                  <td colSpan={6}>
                    <div className="empty-state">No queue items match the current filters.</div>
                  </td>
                </tr>
              ) : null}

              {visibleItems.map((item) => {
                const topConfidence = getTopConfidence(item.confidence_scores);

                return (
                  <tr key={`${item.subject_type}:${item.subject_id}`}>
                    <td>
                      <div className="stacked-cell">
                        <StatusBadge tone="neutral">{formatSubjectType(item.subject_type)}</StatusBadge>
                        <span className="mono">{item.subject_id}</span>
                      </div>
                    </td>
                    <td>{formatOrigin(item.origin_architecture, item.verse_type)}</td>
                    <td>
                      <div className="tag-list">
                        {(item.reason_codes || []).map((reasonCode) => (
                          <StatusBadge key={reasonCode} tone="neutral">
                            {formatReasonCode(reasonCode)}
                          </StatusBadge>
                        ))}
                      </div>
                    </td>
                    <td>
                      <div className="stacked-cell">
                        <span>{formatScore(topConfidence.value)}</span>
                        <span className="muted">{topConfidence.code ? formatReasonCode(topConfidence.code) : "No score"}</span>
                      </div>
                    </td>
                    <td className="mono">{formatRelativeTime(item.updated_at || item.created_at)}</td>
                    <td>
                      <ModerationActionBar
                        item={item}
                        can={can}
                        onViewDetail={() => navigate(`/queue/item/${item.subject_type}/${item.subject_id}`)}
                        onAction={(actionKey, payload) => handleAction(item, actionKey, payload)}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
