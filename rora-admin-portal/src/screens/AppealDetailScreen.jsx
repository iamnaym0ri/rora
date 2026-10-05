import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import JsonBlock from "../components/JsonBlock.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { extractContentMedia, extractContentText } from "../lib/contentPreview.js";
import { formatDateTime, formatReasonCode, formatStatusLabel, formatSubjectType } from "../lib/format.js";
import { usePortal } from "../portal/PortalContext.jsx";
import PageHeading from "../components/PageHeading.jsx";
import { buildPortalUrl } from "../lib/runtime.js";

function toneForStatus(status) {
  if (status === "overturned") return "accent";
  if (status === "upheld" || status === "escalated") return "warning";
  return "neutral";
}

export default function AppealDetailScreen() {
  const { appealId } = useParams();
  const { account, can } = usePortal();
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [decisionMode, setDecisionMode] = useState("");
  const [decisionNotes, setDecisionNotes] = useState("");

  async function loadDetail() {
    setLoading(true);
    setError("");
    try {
      const payload = await api.get(`/appeals/${appealId}`);
      setDetail(payload);
    } catch (loadError) {
      setError(loadError?.message || "Unable to load the appeal.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDetail();
  }, [appealId]);

  const appeal = detail?.appeal || null;
  const contentDetail = detail?.contentDetail || null;
  const currentState = detail?.currentModerationState || null;
  const events = detail?.events || [];
  // Appealed content is usually removed, so the public gateway refuses its
  // bytes. An operator who may action this appeal gets private review paths
  // (session-bound, no-store, each view audited).
  const reviewItems = detail?.mediaReview?.available && Array.isArray(detail.mediaReview.items) ? detail.mediaReview.items : [];
  const media = reviewItems.length
    ? reviewItems.map((item) => ({ url: buildPortalUrl(item.path).toString(), type: item.kind }))
    : extractContentMedia(contentDetail);
  const contentText = extractContentText(contentDetail);
  const canActionAppeal =
    can("action_appeal") ||
    (can("action_appeal_own") &&
      currentState?.actioned_by &&
      account?.id &&
      String(currentState.actioned_by) === String(account.id));

  async function runAction(actionKey, request) {
    setBusy(actionKey);
    setError("");
    setNotice("");
    try {
      await request();
      await loadDetail();
      setDecisionMode("");
      setDecisionNotes("");
      setNotice("Appeal updated.");
    } catch (actionError) {
      setError(actionError?.message || "Unable to update the appeal.");
    } finally {
      setBusy("");
    }
  }

  if (loading) {
    return <section className="screen-panel"><div className="empty-state">Loading appeal…</div></section>;
  }

  if (!appeal) {
    return <section className="screen-panel">{error ? <div className="inline-error" role="alert">{error}</div> : <div className="empty-state">Appeal not found.</div>}</section>;
  }

  return (
    <section className="screen-panel">
      <PageHeading title={appeal?.subject_type ? `Appeal · ${appeal.subject_type} ${appeal.subject_id}` : `Appeal ${appealId}`}>
        <button type="button" className="button button--ghost" onClick={loadDetail}>Reload content</button>
      </PageHeading>

      {notice ? <div className="inline-success" role="status">{notice}</div> : null}
      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      <div className="detail-layout">
        <div className="detail-panel">
          <div className="detail-panel__section">
            <h2>Original content</h2>
            {contentDetail ? (
              <>
                <div className="detail-meta-grid">
                  <div>
                    <span className="detail-meta-grid__label">Origin</span>
                    <span className="mono">{contentDetail.origin_architecture || currentState?.origin_architecture || "—"}</span>
                  </div>
                  <div>
                    <span className="detail-meta-grid__label">Verse</span>
                    <span className="mono">{contentDetail.verse_type || currentState?.verse_type || "—"}</span>
                  </div>
                  <div>
                    <span className="detail-meta-grid__label">Created</span>
                    <span className="mono">{formatDateTime(contentDetail.created_at || currentState?.created_at)}</span>
                  </div>
                </div>
                {contentText ? <div className="content-preview">{contentText}</div> : null}
                {contentDetail.metadata_snapshot ? <>
                  <h3>Content metadata</h3>
                  <JsonBlock value={contentDetail.metadata_snapshot} />
                </> : null}
                {media.length ? (
                  <div className="media-grid">
                    {media.map((entry) => (String(entry.type || "").startsWith("video")
                      ? <video key={entry.url} src={entry.url} controls preload="metadata" className="media-grid__item media-grid__item--video" />
                      : <img key={entry.url} src={entry.url} alt="Appealed content" className="media-grid__item" />))}
                  </div>
                ) : null}
                {!contentText && !media.length ? <JsonBlock value={contentDetail} emptyLabel="Content no longer retrievable." /> : null}
              </>
            ) : (
              <div className="empty-state empty-state--compact">Content no longer retrievable.</div>
            )}
          </div>

          <div className="detail-panel__section">
            <h2>Appellant statement</h2>
            <div className="content-preview">{appeal.appellant_statement}</div>
          </div>

          <div className="detail-panel__section">
            <h2>Original decision</h2>
            <div className="tag-list">
              <StatusBadge tone="warning">{formatStatusLabel(appeal.original_decision)}</StatusBadge>
              {(appeal.original_reason_codes || []).map((reasonCode) => (
                <StatusBadge key={reasonCode} tone="neutral">{formatReasonCode(reasonCode)}</StatusBadge>
              ))}
            </div>
          </div>

          <div className="detail-panel__section">
            <h2>Event timeline</h2>
            {!events.length ? <div className="empty-state empty-state--compact">No appeal events recorded.</div> : null}
            <div className="list-column">
              {events.map((event) => (
                <div key={event.id} className="list-card">
                  <div className="list-card__header">
                    <StatusBadge tone="neutral">{event.event_type}</StatusBadge>
                    <span className="mono">{formatDateTime(event.created_at)}</span>
                  </div>
                  {event.notes ? <p>{event.notes}</p> : null}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="detail-panel detail-panel--rail">
          <div className="detail-panel__section">
            <h2>Current moderation state</h2>
            <div className="tag-list">
              <StatusBadge tone={currentState?.visibility_state === "removed" ? "danger" : "warning"}>{formatStatusLabel(currentState?.visibility_state || "unknown")}</StatusBadge>
              <StatusBadge tone={toneForStatus(appeal.status)}>{formatStatusLabel(appeal.status)}</StatusBadge>
            </div>
            <div className="detail-meta-grid">
              <div>
                <span className="detail-meta-grid__label">Subject</span>
                <span className="mono">{appeal.subject_type}:{appeal.subject_id}</span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Created</span>
                <span className="mono">{formatDateTime(appeal.created_at)}</span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Reviewed by</span>
                <span className="mono">{appeal.reviewed_by || "—"}</span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Review notes</span>
                <span>{appeal.review_notes || "—"}</span>
              </div>
            </div>
          </div>

          {canActionAppeal ? (
            <div className="detail-panel__section">
              <h2>Action</h2>
              {!decisionMode ? (
                <div className="inline-actions">
                  <button type="button" className="button button--ghost" onClick={() => setDecisionMode("uphold")}>
                    Uphold decision
                  </button>
                  <button type="button" className="button button--accent" onClick={() => setDecisionMode("overturn")}>
                    Overturn decision
                  </button>
                </div>
              ) : (
                <div className="inline-confirm">
                  <label className="field">
                    <span>Notes</span>
                    <textarea rows={4} value={decisionNotes} onChange={(event) => setDecisionNotes(event.target.value)} />
                  </label>
                  <div className="inline-actions">
                    <button
                      type="button"
                      className={`button ${decisionMode === "overturn" ? "button--accent" : "button--ghost"}`}
                      onClick={() => runAction(decisionMode, () => api.post(`/appeals/${appealId}/${decisionMode}`, { notes: decisionNotes, expectedReviewVersion: detail?.reviewVersion }))}
                      disabled={busy === decisionMode || !decisionNotes.trim()}
                    >
                      {busy === decisionMode ? "Applying…" : "Confirm"}
                    </button>
                    <button type="button" className="button button--ghost" onClick={() => setDecisionMode("")} disabled={busy === decisionMode}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : null}

          {!canActionAppeal && can("review_appeals") ? (
            <div className="detail-panel__section">
              <h2>Escalation</h2>
              <div className="inline-actions">
                <button
                  type="button"
                  className="button button--link"
                  onClick={() => runAction("escalate", () => api.post(`/appeals/${appealId}/escalate`, {}))}
                  disabled={busy === "escalate" || appeal.status === "escalated"}
                >
                  {busy === "escalate" ? "Escalating…" : "Escalate to Admin"}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
