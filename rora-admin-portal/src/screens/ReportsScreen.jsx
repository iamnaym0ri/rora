import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Paginator from "../components/Paginator.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import ConfirmDialog from "../components/ConfirmDialog.jsx";
import { api } from "../lib/api.js";
import { REASON_CODES, REPORT_STATUSES, SUBJECT_TYPES } from "../lib/constants.js";
import { formatDateTime, formatReasonCode, formatStatusLabel, formatSubjectType } from "../lib/format.js";
import { usePortal } from "../portal/PortalContext.jsx";
import PageHeading from "../components/PageHeading.jsx";
import ChildSafetyReports from "../components/ChildSafetyReports.jsx";

export default function ReportsScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const { can, account } = usePortal();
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
  // MAIN-B5 §6: counts per reason for the current status/subject filters, and
  // the report a moderator is deciding (remove or keep).
  const [reasonCounts, setReasonCounts] = useState(null);
  const [pendingDecision, setPendingDecision] = useState(null);
  // MAIN-B5 C5-6.7: CSAM reports, pinned and kept apart from every other row.
  const [childSafetyReports, setChildSafetyReports] = useState([]);
  const [childSafetyCount, setChildSafetyCount] = useState(0);
  // Its own page, so every CSAM report stays reachable (review R8).
  const [childSafetyPage, setChildSafetyPage] = useState({ offset: 0, limit: 50 });
  const [childSafetyPageInfo, setChildSafetyPageInfo] = useState(null);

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
          groupBy: "reason",
          limit: page.limit,
          offset: page.offset,
          childSafetyLimit: childSafetyPage.limit,
          childSafetyOffset: childSafetyPage.offset,
        },
      });
      setReports(Array.isArray(payload?.reports) ? payload.reports : []);
      setPageInfo(payload?.page || null);
      if (payload?.facets) setFacets(payload.facets);
      setReasonCounts(Array.isArray(payload?.reasonCounts) ? payload.reasonCounts : null);
      setChildSafetyReports(Array.isArray(payload?.childSafetyReports) ? payload.childSafetyReports : []);
      setChildSafetyCount(Number(payload?.childSafetyCount) || 0);
      setChildSafetyPageInfo(payload?.childSafetyPage || null);
    } catch (loadError) {
      setError(loadError?.message || "Unable to load reports.");
      setReports([]);
      setPageInfo(null);
      setReasonCounts(null);
      setChildSafetyReports([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReports();
  }, [statusFilter, reasonFilter, subjectTypeFilter, page.offset, page.limit, childSafetyPage.offset, childSafetyPage.limit]);

  useEffect(() => {
    setPage((current) => (current.offset === 0 ? current : { ...current, offset: 0 }));
    setChildSafetyPage((current) => (current.offset === 0 ? current : { ...current, offset: 0 }));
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

  /**
   * MAIN-B5 §6 — the moderator's decision on one report. Remove takes the
   * reported post or comment down through the ordinary removal path and closes
   * every open report on it; Keep closes this report and leaves the content.
   * The server records both and refuses a report someone already decided.
   */
  async function submitDecision({ reason }) {
    const target = pendingDecision;
    if (!target) return;
    const result = await api.post(`/reports/${target.report.id}/decide`, {
      decision: target.decision,
      note: reason || undefined,
    });
    setPendingDecision(null);
    await loadReports();
    const closed = Array.isArray(result?.resolvedReportIds) ? result.resolvedReportIds.length : 1;
    setActionError("");
    setActionNotice(target.decision === "remove"
      ? result?.childSafety
        ? `Removed. Evidence preserved until ${formatDateTime(result.childSafety.preservedUntil)} under case ${result.childSafety.caseReference}.`
        : `Removed. ${closed} ${closed === 1 ? "report" : "reports"} on this content closed.`
      : "Kept. The report is closed and the content stays up.");
  }

  const countFor = (code) => reasonCounts?.find((entry) => entry.reasonCode === code)?.count;
  const groupedReasons = Array.isArray(reasonCounts)
    ? reasonCounts.filter((entry) => entry.count === null || entry.count > 0)
    : [];
  const isDecidable = (report) => ["open", "under_review", "escalated"].includes(report.status);
  const isRemovable = (report) => ["post", "comment"].includes(report.subject_type);

  return (
    <section className="screen-panel">
      <PageHeading />

      <ConfirmDialog
        open={Boolean(pendingDecision)}
        eyebrow={pendingDecision?.decision === "remove" ? "Remove content" : "Keep content"}
        title={pendingDecision?.decision === "remove" ? "Remove this content?" : "Keep this content?"}
        description={pendingDecision?.decision === "remove"
          ? pendingDecision?.report?.childSafety
            ? "Child sexual abuse material. The post, its media and the account and upload details are preserved for a year in restricted storage, then the content is hidden for everyone. Nothing is deleted and the uploader is not notified."
            : `Reported for ${formatReasonCode(pendingDecision?.report?.reason_code)}. The content is removed for everyone and every open report on it is closed.`
          : `Reported for ${formatReasonCode(pendingDecision?.report?.reason_code)}. The report is closed and the content stays up.`}
        confirmLabel={pendingDecision?.decision === "remove" ? "Remove" : "Keep"}
        tone={pendingDecision?.decision === "remove" ? "danger" : "accent"}
        reasonLabel="Decision note"
        reasonPlaceholder="Recorded with the decision"
        onConfirm={submitDecision}
        onCancel={() => setPendingDecision(null)}
      />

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
              <option key={code} value={code}>
                {formatReasonCode(code)}{typeof countFor(code) === "number" ? ` (${countFor(code)})` : ""}
              </option>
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

      {groupedReasons.length ? (
        <div className="inline-actions inline-actions--wrap" role="group" aria-label="Reports by reason">
          <button
            type="button"
            className={`button ${reasonFilter ? "button--ghost" : "button--accent"}`}
            onClick={() => setReasonFilter("")}
          >
            All reasons
          </button>
          {groupedReasons.map((entry) => (
            <button
              key={entry.reasonCode}
              type="button"
              className={`button ${reasonFilter === entry.reasonCode ? "button--accent" : "button--ghost"}`}
              onClick={() => setReasonFilter(entry.reasonCode)}
              aria-pressed={reasonFilter === entry.reasonCode}
            >
              {formatReasonCode(entry.reasonCode)} · {entry.count === null ? "?" : entry.count.toLocaleString()}
            </button>
          ))}
        </div>
      ) : null}

      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      {actionError ? <div className="inline-error" role="alert">{actionError}</div> : null}
      {actionNotice ? <div className="inline-success" role="status">{actionNotice}</div> : null}

      <ChildSafetyReports
        reports={childSafetyReports}
        count={childSafetyCount}
        page={childSafetyPage}
        pageInfo={childSafetyPageInfo}
        onPageChange={setChildSafetyPage}
        loading={loading}
        account={account}
        can={can}
        busy={Boolean(busyReportId) || Boolean(pendingDecision)}
        onRemove={(report) => { setActionNotice(""); setPendingDecision({ report, decision: "remove" }); }}
        onRecorded={async () => { await loadReports(); setActionNotice("NCMEC report recorded on the case."); }}
      />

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
                <th>Reported content</th>
                <th>Verse</th>
                <th>Reporter</th>
                <th>Status</th>
                <th>Reported</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {!loading && !visibleReports.length ? (
                <tr>
                  <td colSpan={7}>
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
                      {report.context?.comment ? (
                        <span className="mono">on post {report.context.comment.postId}</span>
                      ) : null}
                      {report.context?.author ? (
                        <span>by {report.context.author.username ? `@${report.context.author.username}` : `user ${report.context.author.userId}`}</span>
                      ) : null}
                    </div>
                  </td>
                  <td>
                    {report.context?.verse ? (
                      <div className="stacked-cell">
                        <span>{report.context.verse.name || report.context.verse.slug || "Verse"}</span>
                        <span className="mono">{report.context.verse.verseId}</span>
                      </div>
                    ) : (
                      <span className="mono">{report.origin_architecture === "main" ? "Main" : "—"}</span>
                    )}
                  </td>
                  <td>
                    {report.context?.reporter ? (
                      <div className="stacked-cell">
                        <span>{report.context.reporter.username ? `@${report.context.reporter.username}` : "Account"}</span>
                        <span className="mono">{report.context.reporter.userId}</span>
                      </div>
                    ) : (
                      <span className="mono">{report.reporter_user_id || "—"}</span>
                    )}
                  </td>
                  <td>
                    <StatusBadge tone={report.status.startsWith("resolved") ? "accent" : report.status === "escalated" ? "warning" : "neutral"}>
                      {report.status}
                    </StatusBadge>
                  </td>
                  <td className="mono">{formatDateTime(report.created_at)}</td>
                  <td>
                    <div className="inline-actions inline-actions--wrap">
                      {isDecidable(report) && isRemovable(report) ? (
                        <>
                          {can("remove_content") ? (
                            <button
                              type="button"
                              className="button button--danger"
                              onClick={(event) => {
                                event.stopPropagation();
                                setActionNotice("");
                                setPendingDecision({ report, decision: "remove" });
                              }}
                              disabled={Boolean(busyReportId) || Boolean(pendingDecision)}
                            >
                              Remove
                            </button>
                          ) : null}
                          {can("resolve_report") ? (
                            <button
                              type="button"
                              className="button button--ghost"
                              onClick={(event) => {
                                event.stopPropagation();
                                setActionNotice("");
                                setPendingDecision({ report, decision: "keep" });
                              }}
                              disabled={Boolean(busyReportId) || Boolean(pendingDecision)}
                            >
                              Keep
                            </button>
                          ) : null}
                        </>
                      ) : null}
                      {isDecidable(report) && !isRemovable(report) && can("resolve_report") ? (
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

                      {isDecidable(report) && report.status !== "escalated" && can("escalate_report") ? (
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
