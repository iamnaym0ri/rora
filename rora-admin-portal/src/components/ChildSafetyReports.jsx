import { useState } from "react";
import StatusBadge from "./StatusBadge.jsx";
import Paginator from "./Paginator.jsx";
import { api } from "../lib/api.js";
import { formatDateTime, formatReasonCode, formatSubjectType } from "../lib/format.js";

/**
 * MAIN-B5 C5-6.7 (owner option A): CSAM reports, pinned above every other
 * report and never grouped with them.
 *
 *   - Media is NEVER displayed, at any tier (PLATFORM-SWEEP owner B1, 29 Oct,
 *     replacing the root reveal). The server withholds the bytes; the referral
 *     is recorded without anyone viewing them.
 *   - Remove (safety operators: admin and root) preserves the post, account and
 *     upload metadata for a year before hiding it. The uploader is not notified.
 *   - The NCMEC CyberTipline report number and date are recorded on the
 *     child-safety case by root, audited before they are written.
 */
export default function ChildSafetyReports({ reports, count, page, pageInfo, onPageChange, loading, account, can, busy, onRemove, onRecorded }) {
  if (!reports?.length && !(Number(count) > 0)) return null;
  return (
    <section className="child-safety-panel" aria-label="Child safety reports">
      <header className="child-safety-panel__header">
        <StatusBadge tone="danger">Child safety</StatusBadge>
        <h2>CSAM reports · {Number(count ?? reports.length).toLocaleString()}</h2>
        <p className="form-note">
          Pinned first and never grouped with other reports. Media is never displayed here, at any tier.
          Remove preserves the evidence for a year before hiding the content for everyone. The uploader is not notified.
        </p>
      </header>
      {reports.map((report) => (
        <ChildSafetyReportCard key={report.id} report={report} account={account} can={can} busy={busy}
          onRemove={onRemove} onRecorded={onRecorded} />
      ))}
      {/* Its own pager: every CSAM report stays reachable, above the ordinary table (review R8). */}
      {page && onPageChange ? (
        <Paginator
          offset={page.offset}
          limit={page.limit}
          loadedCount={reports.length}
          page={pageInfo}
          disabled={loading || busy}
          label="CSAM reports"
          pageSizeOptions={[25, 50, 100]}
          onChange={onPageChange}
        />
      ) : null}
    </section>
  );
}

function ChildSafetyReportCard({ report, account, can, busy, onRemove, onRecorded }) {
  const [error, setError] = useState("");
  const [recording, setRecording] = useState(false);
  const childSafety = report.childSafety || {};
  const caseInfo = childSafety.case;
  const undecided = ["open", "under_review", "escalated"].includes(report.status);
  const safetyOperator = ["admin", "root"].includes(account?.tier);

  async function record(event) {
    event.preventDefault();
    if (!caseInfo?.caseReference || recording) return;
    const data = new FormData(event.currentTarget);
    const local = String(data.get("reportedAt") || "");
    setRecording(true);
    setError("");
    try {
      await api.post(`/safety/cases/${encodeURIComponent(caseInfo.caseReference)}/record-report`, {
        externalReference: String(data.get("externalReference") || "").trim(),
        reportedAt: local ? new Date(local).toISOString() : "",
      });
      await onRecorded?.();
    } catch (recordError) {
      setError(recordError?.message || "The NCMEC report could not be recorded.");
    } finally {
      setRecording(false);
    }
  }

  return (
    <article className="child-safety-card" aria-label={`Child safety report ${report.id}`}>
      <div className="child-safety-card__facts">
        <StatusBadge tone="danger" outlined>{formatReasonCode(report.reason_code)}</StatusBadge>
        <span>{formatSubjectType(report.subject_type)} <span className="mono">{report.subject_id}</span></span>
        {report.context?.author ? (
          <span>by {report.context.author.username ? `@${report.context.author.username}` : `user ${report.context.author.userId}`}</span>
        ) : null}
        {report.context?.reporter ? <span>reported by <span className="mono">{report.context.reporter.userId}</span></span> : null}
        <StatusBadge tone={report.status.startsWith("resolved") ? "accent" : "warning"}>{report.status}</StatusBadge>
        <span className="mono">{formatDateTime(report.created_at)}</span>
      </div>

      <div className="child-safety-card__media">
        <div className="child-safety-card__placeholder" role="img" aria-label="Media withheld">
          <span>Media withheld</span>
          <span className="form-note">Child-safety media is never displayed, at any tier. Record the referral without viewing it.</span>
        </div>
      </div>

      <div className="child-safety-card__case">
        {caseInfo ? (
          <>
            <span>Case <span className="mono">{caseInfo.caseReference}</span> · {caseInfo.state}</span>
            <span>
              NCMEC: {caseInfo.externalReportStatus === "not_reported"
                ? "not recorded"
                : <><span className="mono">{caseInfo.externalReportReference}</span> on {formatDateTime(caseInfo.externalReportedAt)}</>}
            </span>
          </>
        ) : <span>No child-safety case yet. Remove opens one.</span>}
        {childSafety.preservation ? (
          <span>Evidence preserved until {formatDateTime(childSafety.preservation.preserveUntil)} · {childSafety.preservation.mediaCount} media</span>
        ) : null}
      </div>

      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <div className="inline-actions inline-actions--wrap">
        {undecided && can("remove_content") && safetyOperator ? (
          <button type="button" className="button button--danger" disabled={busy} onClick={() => onRemove(report)}>
            Remove and preserve
          </button>
        ) : null}
        {undecided && !safetyOperator ? <span className="form-note">A safety operator (admin or root) decides this report.</span> : null}
      </div>

      {caseInfo?.externalReportStatus === "not_reported" && can("record_child_safety_report") ? (
        <form className="child-safety-card__record" onSubmit={record}>
          <p className="form-note">
            Record a CyberTipline report that has <strong>already been made</strong>. This does not submit anything;
            the record is audited.
          </p>
          <label>NCMEC CyberTipline report number<input name="externalReference" required maxLength={300} /></label>
          <label>Reported at<input name="reportedAt" type="datetime-local" required /></label>
          <button type="submit" className="button button--accent" disabled={recording}>Record NCMEC report</button>
        </form>
      ) : null}
    </article>
  );
}
