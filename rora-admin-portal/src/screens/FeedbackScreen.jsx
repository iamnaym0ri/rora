import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Paginator from "../components/Paginator.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { FEEDBACK_CATEGORIES, FEEDBACK_STATUSES } from "../lib/constants.js";
import { formatDateTime, formatFeedbackCategory, formatStatusLabel, shortId } from "../lib/format.js";

export default function FeedbackScreen() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [items, setItems] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const statusFilter = searchParams.get("status") || "active";
  const [page, setPage] = useState({ offset: 0, limit: 50 });
  const [reloadKey, setReloadKey] = useState(0);

  const refresh = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    setPage((current) => (current.offset === 0 ? current : { ...current, offset: 0 }));
  }, [categoryFilter, statusFilter]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const payload = await api.get("/feedback", {
          query: {
            category: categoryFilter || undefined,
            status: statusFilter === "all" ? undefined : statusFilter,
            limit: page.limit,
            offset: page.offset,
          },
        });
        if (!cancelled) {
          setItems(Array.isArray(payload?.items) ? payload.items : []);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError?.message || "Unable to load feedback.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [categoryFilter, statusFilter, page.offset, page.limit, reloadKey]);

  return (
    <section className="screen-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Operator inbox</p>
          <h1>Feedback</h1>
        </div>
      </div>

      <div className="toolbar toolbar--compact">
        <label className="field">
          <span>Category</span>
          <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
            <option value="">All categories</option>
            {FEEDBACK_CATEGORIES.map((category) => (
              <option key={category} value={category}>{formatFeedbackCategory(category)}</option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Status</span>
          <select
            value={statusFilter}
            onChange={(event) => {
              const nextValue = event.target.value;
              const nextParams = new URLSearchParams(searchParams);
              if (nextValue === "active") nextParams.delete("status");
              else nextParams.set("status", nextValue);
              setSearchParams(nextParams);
            }}
          >
            <option value="active">Active only</option>
            <option value="all">All statuses</option>
            {FEEDBACK_STATUSES.map((status) => (
              <option key={status} value={status}>{formatStatusLabel(status)}</option>
            ))}
          </select>
        </label>
      </div>

      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <div className="table-shell">
        <div className="table-meta">
          <span>{loading ? "Loading feedback…" : `${items.length} items loaded`}</span>
          <div className="table-meta__actions">
            <button type="button" className="button button--ghost" onClick={refresh} disabled={loading}>
              {loading ? "Refreshing…" : "Refresh"}
            </button>
          </div>
        </div>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Category</th>
                <th>Subject</th>
                <th>Status</th>
                <th>Assigned to</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {!loading && !items.length ? (
                <tr>
                  <td colSpan={5}><div className="empty-state">No feedback matches the current filters.</div></td>
                </tr>
              ) : null}

              {items.map((item) => (
                <tr key={item.id} className="data-table__interactive-row" onClick={() => navigate(`/feedback/${item.id}`)}>
                  <td><StatusBadge tone="neutral">{formatFeedbackCategory(item.category)}</StatusBadge></td>
                  <td>
                    <div className="stacked-cell">
                      <span>{item.subject}</span>
                      <span className="mono">{shortId(item.id, 10)}</span>
                    </div>
                  </td>
                  <td><StatusBadge tone="neutral">{formatStatusLabel(item.status)}</StatusBadge></td>
                  <td className="mono">{item.assigned_to || "Unassigned"}</td>
                  <td className="mono">{formatDateTime(item.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Paginator
          offset={page.offset}
          limit={page.limit}
          loadedCount={items.length}
          disabled={loading}
          label="feedback items"
          onChange={setPage}
        />
      </div>
    </section>
  );
}
