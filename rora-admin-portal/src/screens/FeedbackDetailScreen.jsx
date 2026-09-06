import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import InlineConfirmPanel from "../components/InlineConfirmPanel.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { loadAccountDirectory } from "../lib/accountDirectory.js";
import OperatorLabel from "../components/OperatorLabel.jsx";
import { api } from "../lib/api.js";
import { formatDateTime, formatFeedbackCategory, formatStatusLabel, formatTierLabel } from "../lib/format.js";
import { usePortal } from "../portal/PortalContext.jsx";

export default function FeedbackDetailScreen() {
  const { feedbackId } = useParams();
  const { can } = usePortal();
  const [detail, setDetail] = useState(null);
  const [accountMap, setAccountMap] = useState(new Map());
  const [adminOptions, setAdminOptions] = useState([]);
  const [assignmentDraft, setAssignmentDraft] = useState("");
  const [responseDraft, setResponseDraft] = useState("");
  const [isInternal, setIsInternal] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [closeConfirm, setCloseConfirm] = useState(false);

  async function loadDetail() {
    setLoading(true);
    setError("");

    try {
      const [payload, directory] = await Promise.all([
        api.get(`/feedback/${feedbackId}`),
        loadAccountDirectory(["admin", "root"]),
      ]);
      setDetail(payload);
      setAccountMap(directory.byId);
      setAdminOptions(directory.accounts.filter((entry) => entry.tier === "admin" || entry.tier === "root"));
      setAssignmentDraft(String(payload?.feedback?.assigned_to || ""));
    } catch (loadError) {
      setError(loadError?.message || "Unable to load feedback.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDetail();
  }, [feedbackId]);

  const feedback = detail?.feedback || null;
  const responses = detail?.responses || [];

  async function runAction(actionKey, request) {
    setBusy(actionKey);
    setError("");
    setNotice("");
    try {
      await request();
      await loadDetail();
      setResponseDraft("");
      setNotice("Feedback updated.");
    } catch (actionError) {
      setError(actionError?.message || "Unable to update feedback.");
    } finally {
      setBusy("");
    }
  }

  if (loading) {
    return <section className="screen-panel"><div className="empty-state">Loading feedback…</div></section>;
  }

  if (!feedback) {
    return <section className="screen-panel">{error ? <div className="inline-error" role="alert">{error}</div> : <div className="empty-state">Feedback not found.</div>}</section>;
  }

  return (
    <section className="screen-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Feedback review</p>
          <h1>{feedback.subject}</h1>
        </div>
      </div>

      {notice ? <div className="inline-success" role="status">{notice}</div> : null}
      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <div className="detail-layout">
        <div className="detail-panel">
          <div className="detail-panel__section">
            <div className="detail-meta-grid">
              <div>
                <span className="detail-meta-grid__label">Category</span>
                <StatusBadge tone="neutral">{formatFeedbackCategory(feedback.category)}</StatusBadge>
              </div>
              <div>
                <span className="detail-meta-grid__label">Verse</span>
                <span className="mono">{feedback.verse_type || "—"}</span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Submitted by</span>
                <span className="mono">{feedback.reporter_user_id || "Unknown"}</span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Created</span>
                <span className="mono">{formatDateTime(feedback.created_at)}</span>
              </div>
            </div>
          </div>

          <div className="detail-panel__section">
            <h2>Body</h2>
            <div className="content-preview">{feedback.body}</div>
          </div>

          <div className="detail-panel__section">
            <h2>Response thread</h2>
            {!responses.length ? <div className="empty-state empty-state--compact">No responses yet.</div> : null}
            <div className="list-column">
              {responses.map((response) => {
                const author = accountMap.get(response.responder_account_id);
                return (
                  <div key={response.id} className={`list-card${response.is_internal ? " list-card--internal" : ""}`}>
                    <div className="list-card__header">
                      <div className="stacked-cell">
                        <strong><OperatorLabel accountId={response.responder_account_id} directory={accountMap} absentLabel="System" /></strong>
                        <span className="mono">{formatDateTime(response.created_at)}</span>
                      </div>
                      <div className="tag-list">
                        {response.is_internal ? <StatusBadge tone="warning" outlined>Internal</StatusBadge> : null}
                        {author?.tier ? <StatusBadge tone={author.tier === "root" ? "danger" : author.tier === "admin" ? "warning" : "neutral"}>{formatTierLabel(author.tier)}</StatusBadge> : null}
                      </div>
                    </div>
                    <p>{response.body}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {can("respond_to_feedback") ? (
            <div className="detail-panel__section">
              <h2>Respond</h2>
              <label className="field">
                <span>Message</span>
                <textarea rows={5} value={responseDraft} onChange={(event) => setResponseDraft(event.target.value)} />
              </label>
              <label className="checkbox-field">
                <input type="checkbox" checked={isInternal} onChange={(event) => setIsInternal(event.target.checked)} />
                <span>{isInternal ? "Internal note" : "Response to user"}</span>
              </label>
              <div className="inline-actions">
                <button
                  type="button"
                  className="button button--accent"
                  onClick={() => runAction("respond", () => api.post(`/feedback/${feedbackId}/respond`, { body: responseDraft, isInternal }))}
                  disabled={busy === "respond" || !responseDraft.trim()}
                >
                  {busy === "respond" ? "Sending…" : "Send"}
                </button>
              </div>
            </div>
          ) : null}
        </div>

        <div className="detail-panel detail-panel--rail">
          <div className="detail-panel__section">
            <h2>State</h2>
            <div className="tag-list">
              <StatusBadge tone="neutral">{formatStatusLabel(feedback.status)}</StatusBadge>
              <StatusBadge tone="neutral">{formatFeedbackCategory(feedback.category)}</StatusBadge>
            </div>
            <div className="detail-meta-grid">
              <div>
                <span className="detail-meta-grid__label">Assigned to</span>
                <span><OperatorLabel accountId={feedback.assigned_to} directory={accountMap} showCopy /></span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Updated</span>
                <span className="mono">{formatDateTime(feedback.updated_at)}</span>
              </div>
            </div>
          </div>

          <div className="detail-panel__section">
            <h2>Assignment</h2>
            <label className="field">
              <span>Admin owner</span>
              <select value={assignmentDraft} onChange={(event) => setAssignmentDraft(event.target.value)}>
                <option value="">Unassigned</option>
                {adminOptions.map((entry) => (
                  <option key={entry.id} value={entry.id}>{entry.username}</option>
                ))}
              </select>
            </label>
            <div className="inline-actions">
              <button
                type="button"
                className="button button--ghost"
                onClick={() => runAction("assign", () => api.post(`/feedback/${feedbackId}/assign`, { assigneeAccountId: assignmentDraft || null }))}
                disabled={busy === "assign" || assignmentDraft === String(feedback.assigned_to || "")}
              >
                {busy === "assign" ? "Assigning…" : "Save assignment"}
              </button>
            </div>
          </div>

          {can("close_feedback") ? (
            <div className="detail-panel__section">
              <h2>Close</h2>
              <p className="screen-note">Marks this thread closed and stops active review.</p>
              <div className="inline-actions">
                <button
                  type="button"
                  className="button button--ghost"
                  onClick={() => setCloseConfirm(true)}
                  disabled={busy === "close" || feedback.status === "closed" || closeConfirm}
                >
                  {busy === "close" ? "Closing…" : "Close feedback"}
                </button>
              </div>
              {closeConfirm ? (
                <InlineConfirmPanel
                  title="Close this feedback thread?"
                  description="This stops active review. The author will no longer see it as open."
                  confirmLabel="Close feedback"
                  tone="warning"
                  busy={busy === "close"}
                  onSubmit={async () => {
                    await runAction("close", () => api.post(`/feedback/${feedbackId}/close`, {}));
                    setCloseConfirm(false);
                  }}
                  onCancel={() => setCloseConfirm(false)}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
