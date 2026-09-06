import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Paginator from "../components/Paginator.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { REASON_CODES, REPORT_STATUSES, SUBJECT_TYPES } from "../lib/constants.js";
import { formatDateTime, formatReasonCode, formatStatusLabel, formatSubjectType } from "../lib/format.js";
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
  const [pageInfo, setPageInfo] = useState(null);
  const [facets, setFacets] = useState(null);

  async function loadReports() {
    setLoading(true);
    setError("");

    try {
      // R3 / F-18 — all three filters are server predicates now. They used to
      // be applied here, after the fetch, which is why this screen showed two
      // different counts of the same set: the table header printed the
      // post-filter length and the pager printed the pre-filter length.
      const payload = await api.get("/reports", {
        query: {
          status: statusFilter,
          reasonCode: reasonFilter || undefined,
          subjectType: subjectTypeFilter !== "all" ? subjectTypeFilter : undefined,
          limit: page.limit,
          offset: page.offset,
        },
      });
      setReports(Array.isArray(payload?.reports) ? payload.reports : []);
      setPageInfo(payload?.page || null);
      if (payload?.facets) setFacets(payload.facets);
    } catch (loadError) {
      setError(loadError?.message || "Unable to load reports.");
      setReports([]);
      setPageInfo(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReports();
  }, [statusFilter, reasonFilter, subjectTypeFilter, page.offset, page.limit]);

  useEffect(() => {
    setPage((current) => (current.offset === 0 ? current : { ...current, offset: 0 }));
  }, [statusFilter, reasonFilter, subjectTypeFilter]);

  // The rows that arrived are the rows to show; the server already applied
  // every predicate before paginating.
  const visibleReports = reports;
  const statusOptions = facets?.statuses?.length ? facets.statuses : REPORT_STATUSES;
  const subjectOptions = facets?.subjectTypes?.length ? facets.subjectTypes : SUBJECT_TYPES;
  const reasonOptions = facets?.reasonCodes?.length ? facets.reasonCodes : REASON_CODES;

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
            {statusOptions.map((status) => (
              <option key={status} value={status}>
                {formatStatusLabel(status)}
              </option>
            ))}
          </select>
        </label>

        {/* Was a free-text box matched against the loaded page, so a typo and a
            reason with no rows on this page produced the same empty table. The
            options are the declared vocabulary the server accepts. */}
        <label className="field">
          <span>Reason code</span>
          <select value={reasonFilter} onChange={(event) => setReasonFilter(event.target.value)}>
            <option value="">Any reason</option>
            {reasonOptions.map((code) => (
              <option key={code} value={code}>{formatReasonCode(code)}</option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Subject type</span>
          <select value={subjectTypeFilter} onChange={(event) => setSubjectTypeFilter(event.target.value)}>
            <option value="all">All</option>
            {subjectOptions.map((subjectType) => (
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
          {/* One number, describing the set the pager pages through. */}
          <span>
            {loading
              ? "Loading reports…"
              : pageInfo?.totalIsKnown
                ? `${pageInfo.total.toLocaleString()} ${pageInfo.total === 1 ? "report" : "reports"} match these filters`
                : `${visibleReports.length} reports on this page`}
          </span>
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
          page={pageInfo}
          disabled={loading}
          label="reports"
          onChange={setPage}
        />
      </div>
    </section>
  );
}
