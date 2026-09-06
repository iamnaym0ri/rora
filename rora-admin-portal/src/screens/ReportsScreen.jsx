import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Paginator from "../components/Paginator.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { REPORT_STATUSES, SUBJECT_TYPES } from "../lib/constants.js";
import { formatDateTime, formatReasonCode, formatSubjectType } from "../lib/format.js";
import { usePortal } from "../portal/PortalContext.jsx";

export default function ReportsScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const { can } = usePortal();
  const [statusFilter, setStatusFilter] = useState("open");
  const [reasonFilter, setReasonFilter] = useState("");
  const [subjectTypeFilter, setSubjectTypeFilter] = useState("all");
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyReportId, setBusyReportId] = useState(0);
  const [actionError, setActionError] = useState("");
  const [actionNotice, setActionNotice] = useState("");
  const [page, setPage] = useState({ offset: 0, limit: 50 });

  async function loadReports() {
    setLoading(true);
    setError("");

    try {
      const payload = await api.get("/reports", {
        query: {
          status: statusFilter,
          limit: page.limit,
          offset: page.offset,
        },
      });
      setReports(Array.isArray(payload?.reports) ? payload.reports : []);
    } catch (loadError) {
      setError(loadError?.message || "Unable to load reports.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReports();
  }, [statusFilter, page.offset, page.limit]);

  useEffect(() => {
    setPage((current) => (current.offset === 0 ? current : { ...current, offset: 0 }));
  }, [statusFilter]);

  const visibleReports = useMemo(
    () =>
      reports.filter((report) => {
        if (reasonFilter && report.reason_code !== reasonFilter) return false;
        if (subjectTypeFilter !== "all" && report.subject_type !== subjectTypeFilter) return false;
        return true;
      }),
    [reasonFilter, reports, subjectTypeFilter],
  );

  /**
   * F-19 — this had no catch and was invoked without `await` from onClick, so a
   * rejection became an unhandled promise: the busy flag cleared, the row did
   * not change, and the operator was told nothing at all.
   *
   * It now reports the failure, refuses a second submission while one is in
   * flight, and refetches the authoritative list rather than assuming the write
   * landed.
   */
  async function handleReportAction(reportId, endpoint, body = {}) {
    if (busyReportId) return;
    setBusyReportId(reportId);
    setActionError("");
    setActionNotice("");

    try {
      await api.post(`/reports/${reportId}/${endpoint}`, body);
      // Refetch rather than mutating the row optimistically: the server decides
      // the resulting status, and a resolve can change more than this row.
      await loadReports();
      setActionNotice(endpoint === "escalate" ? `Report ${reportId} escalated.` : `Report ${reportId} resolved.`);
    } catch (actionFailure) {
      setActionError(
        `${endpoint === "escalate" ? "Escalating" : "Resolving"} report ${reportId} failed: `
        + (actionFailure?.message || "the server rejected the request."),
      );
    } finally {
      setBusyReportId(0);
    }
  }

  return (
    <section className="screen-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Casework</p>
          <h1>Reports</h1>
        </div>
      </div>

      <div className="toolbar">
        <label className="field">
          <span>Status</span>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            {REPORT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Reason code</span>
          <input
            type="text"
            placeholder="Exact reason code"
            value={reasonFilter}
            onChange={(event) => setReasonFilter(event.target.value.trim())}
          />
        </label>

        <label className="field">
          <span>Subject type</span>
          <select value={subjectTypeFilter} onChange={(event) => setSubjectTypeFilter(event.target.value)}>
            <option value="all">All</option>
            {SUBJECT_TYPES.map((subjectType) => (
              <option key={subjectType} value={subjectType}>
                {formatSubjectType(subjectType)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      {actionError ? <div className="inline-error" role="alert">{actionError}</div> : null}
      {actionNotice ? <div className="inline-success" role="status">{actionNotice}</div> : null}

      <div className="table-shell">
        <div className="table-meta">
          <span>{loading ? "Loading reports…" : `${visibleReports.length} reports loaded`}</span>
          <div className="table-meta__actions">
            <button type="button" className="button button--ghost" onClick={loadReports} disabled={loading}>
              {loading ? "Refreshing…" : "Refresh"}
            </button>
          </div>
        </div>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Reason</th>
                <th>Subject</th>
                <th>Status</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {!loading && !visibleReports.length ? (
                <tr>
                  <td colSpan={5}>
                    <div className="empty-state">No reports match the current filters.</div>
                  </td>
                </tr>
              ) : null}

              {visibleReports.map((report) => (
                <tr
                  key={report.id}
                  className="data-table__interactive-row"
                  onClick={() => navigate(`/queue/item/${report.subject_type}/${report.subject_id}`, {
                    state: {
                      report,
                      from: {
                        pathname: location.pathname,
                        search: location.search,
                      },
                      fromLabel: "Back to reports",
                    },
                  })}
                >
                  <td>
                    <StatusBadge tone="neutral">{formatReasonCode(report.reason_code)}</StatusBadge>
                  </td>
                  <td>
                    <div className="stacked-cell">
                      <span>{formatSubjectType(report.subject_type)}</span>
                      <span className="mono">{report.subject_id}</span>
                    </div>
                  </td>
                  <td>
                    <StatusBadge tone={report.status.startsWith("resolved") ? "accent" : report.status === "escalated" ? "warning" : "neutral"}>
                      {report.status}
                    </StatusBadge>
                  </td>
                  <td className="mono">{formatDateTime(report.created_at)}</td>
                  <td>
                    <div className="inline-actions inline-actions--wrap">
                      {can("resolve_report") ? (
                        <>
                          <button
                            type="button"
                            className="button button--accent"
                            onClick={(event) => {
                              event.stopPropagation();
                              handleReportAction(report.id, "resolve", { action: "action" });
                            }}
                            disabled={Boolean(busyReportId)}
                          >
                            Action Taken
                          </button>
                          <button
                            type="button"
                            className="button button--ghost"
                            onClick={(event) => {
                              event.stopPropagation();
                              handleReportAction(report.id, "resolve", { action: "no_action" });
                            }}
                            disabled={Boolean(busyReportId)}
                          >
                            No Action
                          </button>
                        </>
                      ) : null}

                      {can("escalate_report") ? (
                        <button
                          type="button"
                          className="button button--warning"
                          onClick={(event) => {
                            event.stopPropagation();
                            handleReportAction(report.id, "escalate");
                          }}
                          disabled={Boolean(busyReportId)}
                        >
                          Escalate
                        </button>
                      ) : null}
                    </div>
                  </td>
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
          label="reports"
          onChange={setPage}
        />
      </div>
    </section>
  );
}
