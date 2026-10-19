import PageHeading from "../components/PageHeading.jsx";
import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import StatusBadge from "../components/StatusBadge.jsx";
import { loadAccountDirectory } from "../lib/accountDirectory.js";
import OperatorLabel from "../components/OperatorLabel.jsx";
import { api } from "../lib/api.js";
import { BUG_SEVERITIES, BUG_STATUSES } from "../lib/constants.js";
import {
  formatBugCategory,
  formatBugSeverity,
  formatDateTime,
  formatStatusLabel,
  formatTierLabel,
} from "../lib/format.js";
import { usePortal } from "../portal/PortalContext.jsx";

function severityTone(value) {
  if (value === "critical") return "danger";
  if (value === "moderate") return "warning";
  return "neutral";
}

const TERMINAL_BUG_STATUSES = new Set(["resolved", "closed"]);

export default function BugReportDetailScreen() {
  const { reportId } = useParams();
  const { account, can } = usePortal();
  const [detail, setDetail] = useState(null);
  const [accountMap, setAccountMap] = useState(new Map());
  const [adminOptions, setAdminOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [statusDraft, setStatusDraft] = useState("");
  const [statusNotes, setStatusNotes] = useState("");
  const [severityDraft, setSeverityDraft] = useState("");
  const [severityReason, setSeverityReason] = useState("");
  const [assignmentDraft, setAssignmentDraft] = useState("");
  const [commentDraft, setCommentDraft] = useState("");
  const [resolveOpen, setResolveOpen] = useState(false);
  const [resolutionNotes, setResolutionNotes] = useState("");

  async function loadDetail() {
    setLoading(true);
    setError("");

    try {
      const [payload, directory] = await Promise.all([
        api.get(`/bug-reports/${reportId}`),
        loadAccountDirectory(["admin", "root"]),
      ]);

      setDetail(payload);
      setAccountMap(directory.byId);
      setAdminOptions(directory.accounts.filter((entry) => entry.tier === "admin" || entry.tier === "root"));
      setStatusDraft(String(payload?.report?.status || ""));
      setSeverityDraft(String(payload?.report?.severity_level || ""));
      setAssignmentDraft(String(payload?.report?.assigned_to || ""));
    } catch (loadError) {
      setError(loadError?.message || "Unable to load the bug report.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDetail();
  }, [reportId]);

  const report = detail?.report || null;
  const events = detail?.events || [];
  const comments = detail?.comments || [];
  const canOverrideSeverity = can("escalate_bug_to_root");
  const canResolveReport = can("mark_bug_resolved") && report && !TERMINAL_BUG_STATUSES.has(report.status);
  const severityOptions = useMemo(() => {
    if (account?.tier === "root") {
      return BUG_SEVERITIES;
    }
    return ["critical"];
  }, [account?.tier]);

  async function runAction(actionKey, request) {
    setBusy(actionKey);
    setError("");
    setNotice("");

    try {
      await request();
      await loadDetail();
      setNotice("Bug report updated.");
      setStatusNotes("");
      setSeverityReason("");
      setCommentDraft("");
      setResolutionNotes("");
      setResolveOpen(false);
    } catch (actionError) {
      setError(actionError?.message || "Unable to update the bug report.");
    } finally {
      setBusy("");
    }
  }

  if (loading) {
    return <section className="screen-panel"><div className="empty-state">Loading bug report…</div></section>;
  }

  if (!report) {
    return <section className="screen-panel">{error ? <div className="inline-error" role="alert">{error}</div> : <div className="empty-state">Bug report not found.</div>}</section>;
  }

  return (
    <section className="screen-panel">
      <PageHeading title={report?.title || `Bug report ${reportId}`} />

      {notice ? <div className="inline-success" role="status">{notice}</div> : null}
      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <div className="detail-layout">
        <div className="detail-panel">
          <div className="detail-panel__section">
            <div className="detail-meta-grid">
              <div>
                <span className="detail-meta-grid__label">Severity</span>
                <StatusBadge tone={severityTone(report.severity_level)} outlined>{formatBugSeverity(report.severity_level)}</StatusBadge>
              </div>
              <div>
                <span className="detail-meta-grid__label">Category</span>
                <StatusBadge tone="neutral">{formatBugCategory(report.category)}</StatusBadge>
              </div>
              <div>
                <span className="detail-meta-grid__label">Affected area</span>
                <span className="mono">{report.affected_area || "—"}</span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Verse</span>
                <span className="mono">{report.verse_type || "—"}</span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Submitted by</span>
                <span className="mono">{report.reporter_user_id || report.reporter_account_id || "Unknown"}</span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Created</span>
                <span className="mono">{formatDateTime(report.created_at)}</span>
              </div>
            </div>
          </div>

          <div className="detail-panel__section">
            <h2>Description</h2>
            <div className="content-preview">{report.description}</div>
          </div>

          {report.steps_to_reproduce ? (
            <div className="detail-panel__section">
              <h2>Steps to reproduce</h2>
              <div className="content-preview">{report.steps_to_reproduce}</div>
            </div>
          ) : null}

          {/* MAIN-B5 C5-1.5: what the app attached when the member tapped
              "Report bug" on a failed delivery. Identifiers only, no content. */}
          {report.attachments?.failure ? (
            <div className="detail-panel__section">
              <h2>Failed delivery</h2>
              <div className="detail-meta-grid">
                {[
                  ["Operation", report.attachments.failure.operationType],
                  ["Operation id", report.attachments.failure.operationId],
                  ["Surface", report.attachments.failure.surface],
                  ["Outcome", report.attachments.failure.outcome || "failed"],
                  ["Error class", report.attachments.failure.errorClass],
                  ["HTTP status", report.attachments.failure.httpStatus],
                  ["Error code", report.attachments.failure.errorCode],
                  ["Attempts", report.attachments.failure.attempts],
                  ["Target", report.attachments.failure.targetType
                    ? `${report.attachments.failure.targetType} ${report.attachments.failure.targetId || ""}`.trim() : null],
                  ["App", `${report.attachments.failure.platform} ${report.attachments.failure.appVersion}`],
                  ["Build", report.attachments.failure.buildId],
                  ["Occurred", report.attachments.failure.occurredAt ? formatDateTime(report.attachments.failure.occurredAt) : null],
                ].filter(([, value]) => value !== undefined && value !== null && value !== "").map(([label, value]) => (
                  <div key={label}>
                    <span className="detail-meta-grid__label">{label}</span>
                    <span className="mono">{String(value)}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {(can("review_bug_reports") || can("comment_on_bug") || can("mark_bug_resolved")) ? (
            <div className="detail-panel__section">
              <h2>Controls</h2>
              <div className="field-grid field-grid--three">
                <label className="field">
                  <span>Status</span>
                  <select value={statusDraft} onChange={(event) => setStatusDraft(event.target.value)}>
                    {BUG_STATUSES.map((status) => (
                      <option key={status} value={status}>{formatStatusLabel(status)}</option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  <span>Assign to</span>
                  <select value={assignmentDraft} onChange={(event) => setAssignmentDraft(event.target.value)}>
                    <option value="">Unassigned</option>
                    {adminOptions.map((entry) => (
                      <option key={entry.id} value={entry.id}>{entry.username}</option>
                    ))}
                  </select>
                </label>

                {canOverrideSeverity ? (
                  <label className="field">
                    <span>Severity override</span>
                    <select value={severityDraft} onChange={(event) => setSeverityDraft(event.target.value)}>
                      {severityOptions.map((severity) => (
                        <option key={severity} value={severity}>{formatBugSeverity(severity)}</option>
                      ))}
                    </select>
                  </label>
                ) : null}
              </div>

              <label className="field">
                <span>Status notes</span>
                <textarea rows={3} value={statusNotes} onChange={(event) => setStatusNotes(event.target.value)} />
              </label>

              {canOverrideSeverity ? (
                <label className="field">
                  <span>Severity override reason</span>
                  <textarea rows={3} value={severityReason} onChange={(event) => setSeverityReason(event.target.value)} />
                </label>
              ) : null}

              <div className="inline-actions">
                <button
                  type="button"
                  className="button button--accent"
                  onClick={() => runAction("status", () => api.post(`/bug-reports/${reportId}/status`, { status: statusDraft, notes: statusNotes || undefined }))}
                  disabled={busy === "status" || statusDraft === report.status}
                >
                  {busy === "status" ? "Saving…" : "Update status"}
                </button>
                <button
                  type="button"
                  className="button button--ghost"
                  onClick={() => runAction("assign", () => api.post(`/bug-reports/${reportId}/assign`, { assigneeAccountId: assignmentDraft || null }))}
                  disabled={busy === "assign" || assignmentDraft === String(report.assigned_to || "")}
                >
                  {busy === "assign" ? "Assigning…" : "Save assignment"}
                </button>
                {canOverrideSeverity ? (
                  <button
                    type="button"
                    className="button button--ghost"
                    onClick={() => runAction("severity", () => api.post(`/bug-reports/${reportId}/override-severity`, { severity: severityDraft, reason: severityReason }))}
                    disabled={busy === "severity" || severityDraft === report.severity_level || !severityReason.trim()}
                  >
                    {busy === "severity" ? "Updating…" : "Override severity"}
                  </button>
                ) : null}
              </div>

              {canResolveReport ? (
                <div className="inline-confirm">
                  {!resolveOpen ? (
                    <div className="inline-actions">
                      <button type="button" className="button button--accent" onClick={() => setResolveOpen(true)}>
                        Resolve bug
                      </button>
                    </div>
                  ) : (
                    <>
                      <label className="field">
                        <span>Resolution notes</span>
                        <textarea rows={4} value={resolutionNotes} onChange={(event) => setResolutionNotes(event.target.value)} />
                      </label>
                      <div className="inline-actions">
                        <button
                          type="button"
                          className="button button--accent"
                          onClick={() => runAction("resolve", () => api.post(`/bug-reports/${reportId}/resolve`, { resolutionNotes }))}
                          disabled={busy === "resolve"}
                        >
                          {busy === "resolve" ? "Resolving…" : "Confirm resolve"}
                        </button>
                        <button type="button" className="button button--ghost" onClick={() => setResolveOpen(false)} disabled={busy === "resolve"}>
                          Cancel
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="detail-panel__section">
            <h2>Comments</h2>
            {!comments.length ? <div className="empty-state empty-state--compact">No comments yet.</div> : null}
            <div className="list-column">
              {comments.map((comment) => {
                const author = accountMap.get(comment.author_account_id);
                return (
                  <div key={comment.id} className="list-card">
                    <div className="list-card__header">
                      <div className="stacked-cell">
                        <strong><OperatorLabel accountId={comment.author_account_id} directory={accountMap} absentLabel="System" /></strong>
                        <span className="mono">{formatDateTime(comment.created_at)}</span>
                      </div>
                      {author?.tier ? <StatusBadge tone={author.tier === "root" ? "danger" : author.tier === "admin" ? "warning" : "neutral"}>{formatTierLabel(author.tier)}</StatusBadge> : null}
                    </div>
                    <p>{comment.body}</p>
                  </div>
                );
              })}
            </div>

            {can("comment_on_bug") ? (
              <div className="form-panel form-panel--compact">
                <label className="field">
                  <span>Add comment</span>
                  <textarea rows={4} value={commentDraft} onChange={(event) => setCommentDraft(event.target.value)} />
                </label>
                <div className="inline-actions">
                  <button
                    type="button"
                    className="button button--accent"
                    onClick={() => runAction("comment", () => api.post(`/bug-reports/${reportId}/comment`, { body: commentDraft }))}
                    disabled={busy === "comment" || !commentDraft.trim()}
                  >
                    {busy === "comment" ? "Posting…" : "Post comment"}
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>

        <div className="detail-panel detail-panel--rail">
          <div className="detail-panel__section">
            <h2>Lifecycle</h2>
            <div className="list-column">
              {events.map((event) => (
                <div key={event.id} className="list-card">
                  <div className="list-card__header">
                    <StatusBadge tone="neutral">{event.event_type}</StatusBadge>
                    <span className="mono">{formatDateTime(event.created_at)}</span>
                  </div>
                  <div className="tag-list">
                    {event.previous_status ? <StatusBadge tone="neutral">{formatStatusLabel(event.previous_status)}</StatusBadge> : null}
                    {event.new_status ? <StatusBadge tone="accent">{formatStatusLabel(event.new_status)}</StatusBadge> : null}
                    {event.previous_severity ? <StatusBadge tone="neutral" outlined>{formatBugSeverity(event.previous_severity)}</StatusBadge> : null}
                    {event.new_severity ? <StatusBadge tone={severityTone(event.new_severity)} outlined>{formatBugSeverity(event.new_severity)}</StatusBadge> : null}
                  </div>
                  {event.notes ? <p>{event.notes}</p> : null}
                </div>
              ))}
            </div>
          </div>

          <div className="detail-panel__section">
            <h2>Current state</h2>
            <div className="tag-list">
              <StatusBadge tone="neutral">{formatStatusLabel(report.status)}</StatusBadge>
              <StatusBadge tone={severityTone(report.severity_level)} outlined>{formatBugSeverity(report.severity_level)}</StatusBadge>
            </div>
            <div className="detail-meta-grid">
              <div>
                <span className="detail-meta-grid__label">Assigned to</span>
                <span><OperatorLabel accountId={report.assigned_to} directory={accountMap} showCopy /></span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Resolved at</span>
                <span className="mono">{formatDateTime(report.resolved_at)}</span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Resolution notes</span>
                <span>{report.resolution_notes || "—"}</span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Updated</span>
                <span className="mono">{formatDateTime(report.updated_at)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
