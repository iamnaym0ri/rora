import { useState } from "react";
import QuarantineControls, { reviewPath } from "./QuarantineControls.jsx";
import { revealApplies, revealScopeKey } from "../lib/revealScope.js";
import { Link } from "react-router-dom";
import ReasonCodeField from "./ReasonCodeField.jsx";
import StatusBadge from "./StatusBadge.jsx";
import { api } from "../lib/api.js";
import { buildPortalUrl } from "../lib/runtime.js";
import { formatDateTime, formatReasonCode, formatSubjectType } from "../lib/format.js";
import {
  HELD_DECISION_REFUSALS,
  RESTRICTED_GUARD_MESSAGE,
  formatWaiting,
  heldStageLabel,
  heldTargetLabel,
  maySafetyOperate,
} from "../lib/mediaSafety.js";

// One media admission and a person's decision on it
// (POST /held-media/:admissionId/decision → media_safety_human_decision_v1).
//
// Clear releases it through the media release path (recipients, the slot's live
// field). Keep held leaves it waiting for review. Refuse removes it. The server
// decides who may do which; this panel only explains and disables.

const OPEN_STATES = new Set(["checking", "awaiting_review"]);
const DECISIONS = [
  { key: "clear", label: "Clear and release", tone: "button--accent", capability: "clear_content" },
  { key: "hold", label: "Keep held", tone: "button--secondary", capability: "soft_hide_content" },
  { key: "refuse", label: "Refuse", tone: "button--danger", capability: "remove_content" },
];

const REVIEW_REASONS = {
  no_open_review: "This admission is no longer open, so its media is not shown.",
  assigned_elsewhere: "This item is assigned to another operator.",
  child_safety_bytes_withheld: "Child-safety material is never shown in the portal. Use the case workflow.",
  review_unavailable: "Review access could not be checked. Reload to try again.",
};

export default function HeldMediaDecisionPanel({ item, mediaReview, can, onDecided }) {
  const [armed, setArmed] = useState("");
  const [reasonCodes, setReasonCodes] = useState([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  // Owner B1: the server serves quarantined nudity blurred; root may reveal (audited).
  const [revealedFor, setRevealedFor] = useState(null);

  if (!item) return null;
  const revealKey = revealScopeKey({ subjectType: item.subjectType, subjectId: item.subjectId, admissionId: item.admissionId, revision: item.revision });
  const nudityRevealed = revealApplies(revealedFor, revealKey);
  const open = OPEN_STATES.has(item.state);
  const reviewItems = mediaReview?.available && Array.isArray(mediaReview.items) ? mediaReview.items : [];
  const clearBlocked = item.restricted && !maySafetyOperate(can);

  async function decide() {
    if (!armed) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api.post(`/held-media/${encodeURIComponent(item.admissionId)}/decision`, {
        decision: armed,
        revision: item.revision,
        reasonCodes: armed === "clear" ? [] : reasonCodes,
        note: note.trim() || undefined,
      });
      setNotice(result?.released ? "Cleared and released." : result?.outcome === "refused" ? "Refused." : "Kept held for review.");
      setArmed("");
      setReasonCodes([]);
      setNote("");
      if (typeof onDecided === "function") await onDecided(result);
    } catch (decisionError) {
      setError(HELD_DECISION_REFUSALS[decisionError?.code] || decisionError?.message || "The decision could not be recorded.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="detail-panel__section" data-held-admission={item.admissionId} data-admission-stage={item.state}>
      <div className="panel-header panel-header--compact">
        <div>
          <h2>Held media</h2>
          <p className="muted">{formatSubjectType(item.subjectType)} · {heldTargetLabel(item)}</p>
        </div>
        <div className="tag-list">
          <StatusBadge tone={open ? (item.stage === "automated" ? "neutral" : "warning") : "accent"}>
            {open ? heldStageLabel(item) : item.state}
          </StatusBadge>
          {item.restricted ? <StatusBadge tone="danger">Restricted</StatusBadge> : null}
        </div>
      </div>

      <div className="detail-meta-grid">
        <div>
          <span className="detail-meta-grid__label">Owner</span>
          {item.owner?.userId != null ? (
            can("view_user_history")
              ? <Link className="mono" to={`/users/${item.owner.userId}`}>{item.owner.username || `user ${item.owner.userId}`}</Link>
              : <span className="mono">{item.owner.username || `user ${item.owner.userId}`}</span>
          ) : <span className="muted">—</span>}
        </div>
        <div>
          <span className="detail-meta-grid__label">Admitted</span>
          <span>{formatDateTime(item.admittedAt)} ({formatWaiting(item.waitingSeconds)})</span>
        </div>
        <div>
          <span className="detail-meta-grid__label">Hold reason</span>
          <span>{item.holdReason ? formatReasonCode(item.holdReason) : "—"}</span>
        </div>
        <div>
          <span className="detail-meta-grid__label">Media</span>
          <span>{item.objects?.count || 0} · {(item.objects?.classes || []).join(", ") || "—"}</span>
        </div>
        {item.lastDecision ? (
          <div>
            <span className="detail-meta-grid__label">Last decision</span>
            <span>{item.lastDecision.decision} by {item.lastDecision.tier || "—"} · {formatDateTime(item.lastDecision.at)}</span>
          </div>
        ) : null}
      </div>

      {item.reasonCodes?.length ? (
        <div className="tag-list">
          {item.reasonCodes.map((code) => <StatusBadge key={code} tone="neutral">{formatReasonCode(code)}</StatusBadge>)}
        </div>
      ) : null}

      {item.stage === "automated" && open ? (
        <p className="muted">
          The automated check has not answered{item.longRunning ? " for longer than expected" : " yet"}; nothing has been found.
          You may still decide it.
        </p>
      ) : null}
      {item.restricted ? <p className="screen-note screen-note--warning" role="note">{RESTRICTED_GUARD_MESSAGE}</p> : null}

      {reviewItems.length ? (
        <>
          <p className="muted">Private review copy of the held media. Each view is recorded in the audit log.</p>
          <QuarantineControls mediaReview={mediaReview} subjectType={item.subjectType} subjectId={item.subjectId}
            revealed={nudityRevealed} onReveal={() => setRevealedFor(revealKey)} can={can} onEscalated={onDecided} />
          <div className="media-grid">
            {reviewItems.map((entry) => {
              const url = buildPortalUrl(reviewPath(entry.path, nudityRevealed)).toString();
              if (entry.kind === "video") return <video key={entry.path} src={url} controls preload="metadata" className="media-grid__item media-grid__item--video" />;
              if (entry.kind === "audio") return <audio key={entry.path} src={url} controls preload="metadata" className="media-grid__item" />;
              return <img key={entry.path} src={url} alt={`Held media ${entry.index + 1}`} className="media-grid__item" />;
            })}
          </div>
        </>
      ) : mediaReview && !mediaReview.available && REVIEW_REASONS[mediaReview.reason] ? (
        <p className="muted">{REVIEW_REASONS[mediaReview.reason]}</p>
      ) : null}
      {mediaReview?.withheld ? <p className="muted">{mediaReview.withheld} object(s) withheld: erased, being removed or not Rora-owned.</p> : null}

      {notice ? <div className="inline-success" role="status">{notice}</div> : null}
      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      {open ? (
        <div className="form-panel form-panel--compact">
          <div className="inline-actions inline-actions--wrap">
            {DECISIONS.map((d) => {
              const blocked = !can(d.capability) || (d.key === "clear" && clearBlocked);
              return (
                <button
                  key={d.key}
                  type="button"
                  className={`button ${armed === d.key ? "button--accent" : d.tone}`}
                  aria-pressed={armed === d.key}
                  onClick={() => { setArmed(armed === d.key ? "" : d.key); setError(""); }}
                  disabled={busy || blocked}
                  title={d.key === "clear" && clearBlocked ? RESTRICTED_GUARD_MESSAGE : undefined}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
          {armed && armed !== "clear" ? <ReasonCodeField value={reasonCodes} onChange={setReasonCodes} label="Reason codes (optional)" /> : null}
          {armed ? (
            <>
              <label className="field">
                <span>Note (optional)</span>
                <textarea rows={2} maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} />
              </label>
              <div className="inline-actions">
                <button type="button" className="button button--warning" onClick={decide} disabled={busy}>
                  {busy ? "Recording…" : `Confirm: ${DECISIONS.find((d) => d.key === armed)?.label}`}
                </button>
                <button type="button" className="button button--ghost" onClick={() => setArmed("")} disabled={busy}>Cancel</button>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
