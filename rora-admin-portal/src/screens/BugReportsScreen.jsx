import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Paginator from "../components/Paginator.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { BUG_SEVERITIES, BUG_TAB_CONFIG } from "../lib/constants.js";
import { formatBugCategory, formatBugSeverity, formatDateTime, formatStatusLabel, shortId } from "../lib/format.js";
import { usePortal } from "../portal/PortalContext.jsx";

function severityTone(value) {
  if (value === "critical") return "danger";
  if (value === "moderate") return "warning";
  return "neutral";
}

export default function BugReportsScreen() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { account } = usePortal();
  const [reports, setReports] = useState([]);
  const [tab, setTab] = useState(account?.tier === "root" ? "all" : "moderate");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const statusFilter = searchParams.get("status") || "active";
  const [page, setPage] = useState({ offset: 0, limit: 50 });
  const [reloadKey, setReloadKey] = useState(0);

  const visibleTabs = account?.tier === "root" ? BUG_TAB_CONFIG.root : BUG_TAB_CONFIG.admin;

  const refresh = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    setPage((current) => (current.offset === 0 ? current : { ...current, offset: 0 }));
  }, [statusFilter, tab]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const payload = await api.get("/bug-reports", {
          query: {
            severity: tab === "all" ? undefined : tab,
            status: statusFilter === "all" ? undefined : statusFilter,
            limit: page.limit,
            offset: page.offset,
          },
        });
        if (!cancelled) {
          setReports(Array.isArray(payload?.reports) ? payload.reports : []);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError?.message || "Unable to load bug reports.");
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
  }, [statusFilter, tab, page.offset, page.limit, reloadKey]);

  const severitySummary = useMemo(() => {
    const counts = Object.fromEntries(BUG_SEVERITIES.map((value) => [value, 0]));
    reports.forEach((entry) => {
      if (counts[entry.severity_level] !== undefined) {
        counts[entry.severity_level] += 1;
      }
    });
    return counts;
  }, [reports]);

  return (
    <section className="screen-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">V2 intake</p>
          <h1>Bug Reports</h1>
        </div>
        <div className="panel-summary">
          {BUG_SEVERITIES.map((severity) => (
            <div key={severity} className="panel-summary__item">
              <span>{formatBugSeverity(severity)}</span>
              <strong>{severitySummary[severity] || 0}</strong>
            </div>
          ))}
        </div>
      </div>

      <div className="tabs">
        {visibleTabs.map((entry) => (
          <button key={entry} type="button" className={`tab${tab === entry ? " tab--active" : ""}`} onClick={() => setTab(entry)}>
            {entry === "all" ? "All" : formatBugSeverity(entry)}
          </button>
        ))}
      </div>

      <div className="toolbar toolbar--compact">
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
            {["open", "in_progress", "needs_info", "resolved", "closed", "escalated"].map((status) => (
              <option key={status} value={status}>
                {formatStatusLabel(status)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <div className="table-shell">
        <div className="table-meta">
          <span>{loading ? "Loading bug reports…" : `${reports.length} reports loaded`}</span>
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
                <th>Severity</th>
                <th>Title</th>
                <th>Category</th>
                <th>Status</th>
                <th>Assigned to</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {!loading && !reports.length ? (
                <tr>
                  <td colSpan={6}>
                    <div className="empty-state">No bug reports match the current filters.</div>
                  </td>
                </tr>
              ) : null}

              {reports.map((report) => (
                <tr key={report.id} className="data-table__interactive-row" onClick={() => navigate(`/bug-reports/${report.id}`)}>
                  <td>
                    <StatusBadge tone={severityTone(report.severity_level)} outlined>
                      {formatBugSeverity(report.severity_level)}
                    </StatusBadge>
                  </td>
                  <td>
                    <div className="stacked-cell">
                      <span>{report.title}</span>
                      <span className="mono">{shortId(report.id, 10)}</span>
                    </div>
                  </td>
                  <td>
                    <StatusBadge tone="neutral">{formatBugCategory(report.category)}</StatusBadge>
                  </td>
                  <td>
                    <StatusBadge tone="neutral">{formatStatusLabel(report.status)}</StatusBadge>
                  </td>
                  <td className="mono">{report.assigned_to || "Unassigned"}</td>
                  <td className="mono">{formatDateTime(report.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Paginator
          offset={page.offset}
          limit={page.limit}
          loadedCount={reports.length}
          disabled={loading}
          label="bug reports"
          onChange={setPage}
        />
      </div>
    </section>
  );
}
