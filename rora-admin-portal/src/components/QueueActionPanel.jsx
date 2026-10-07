import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import PortalTime from "./PortalTime.jsx";
import ReasonCodeField from "./ReasonCodeField.jsx";
import StatusBadge from "./StatusBadge.jsx";
import OperatorLabel from "./OperatorLabel.jsx";
import { formatOrigin, formatReasonCode, formatScore, formatSubjectType, getTopConfidence } from "../lib/format.js";
import {
  ADMISSION_STAGE_LABEL,
  GUARD_REFUSALS,
  RESTRICTED_GUARD_MESSAGE,
  admissionStageOf,
  isChildSafetyRestricted,
  maySafetyOperate,
} from "../lib/mediaSafety.js";

const ACTIONS = {
  clear: { label: "Clear", permission: "clear_content", tone: "secondary", effect: "Clears the moderation decision and restores normal visibility." },
  "soft-hide": { label: "Soft-hide", permission: "soft_hide_content", tone: "warning", effect: "Hides this content from feeds platform-wide. The owner can still see it." },
  quarantine: { label: "Quarantine", permission: "quarantine_content", tone: "warning", requiresReasons: true, effect: "Hides this content platform-wide pending review." },
  remove: { label: "Remove", permission: "remove_content", tone: "danger", requiresReasons: true, effect: "Removes this content platform-wide." },
};

const MAX_NOTE = 1000;

/**
 * The queue's action surface.
 *
 * R2 / F-05 + F-28. Every confirmation used to expand INSIDE the table row:
 * measured, one row grew from 202px to 940px and injected thirteen reason-code
 * checkboxes into a `<td>`, pushing every other row off screen. And with five
 * buttons plus an assign control on each of fifty rows, the page carried 332
 * interactive controls and fitted three records on a 900px screen.
 *
 * So the row keeps one prominent Review entry and a short menu, and everything
 * that needs space — the reasons, the note, the assignment, the confirmation —
 * happens here, in a panel with its own bounded scroller that does not move the
 * list underneath it.
 */
export default function QueueActionPanel({
  item,
  can,
  assigneeOptions,
  onAction,
  onAssign,
  onOpenDetail,
  onClose,
  busy,
}) {
  const [pending, setPending] = useState("");
  const [reasonCodes, setReasonCodes] = useState([]);
  const [note, setNote] = useState("");
  const [assignDraft, setAssignDraft] = useState("");
  const [error, setError] = useState("");

  // A new subject is a new decision: never carry a half-written note or a set
  // of reason codes from the previous one onto it.
  useEffect(() => {
    setPending("");
    setReasonCodes([]);
    setNote("");
    setAssignDraft("");
    setError("");
  }, [item?.subject_type, item?.subject_id]);

  if (!item) {
    return (
      <aside className="queue-panel queue-panel--empty" aria-label="Queue actions">
        <p className="eyebrow">No subject selected</p>
        <p className="screen-note">
          Choose a row to see its evidence and the actions you may take on it. Nothing here changes the list
          underneath.
        </p>
      </aside>
    );
  }

  const top = getTopConfidence(item.confidence_scores);
  const isSeedAsset = item.subject_type === "seed_asset";
  // Child-safety restricted items are cleared only by a safety operator; the
  // server enforces it (moderationDecisionGuard.js) and this says so up front.
  const restricted = isChildSafetyRestricted(item);
  const lowerBlocked = restricted && !maySafetyOperate(can);
  const stage = admissionStageOf(item);
  const available = Object.entries(ACTIONS).filter(([key, action]) => {
    if (key === "soft-hide" && isSeedAsset) return false;
    if (key === "clear" && item.subject_type === "post") return false;
    if (key === "clear" && lowerBlocked) return false;
    return can(action.permission);
  });
  const meta = pending ? ACTIONS[pending] : null;
  const reasonsSatisfied = !meta?.requiresReasons || reasonCodes.length > 0;

  async function confirm() {
    setError("");
    try {
      await onAction(pending, { reasonCodes: reasonCodes.length ? reasonCodes : undefined, note: note.trim() || undefined });
      setPending("");
      setReasonCodes([]);
      setNote("");
    } catch (failure) {
      setError(GUARD_REFUSALS[failure?.code] || failure?.message || "The action failed.");
    }
  }

  return (
    <aside className="queue-panel" aria-label="Queue actions">
      <div className="queue-panel__head">
        <div>
          <p className="eyebrow">{formatSubjectType(item.subject_type)}</p>
          <h2 className="queue-panel__id mono">{item.subject_id}</h2>
        </div>
        <button type="button" className="button button--ghost" onClick={onClose} aria-label="Close the action panel">
          Close
        </button>
      </div>

      <div className="queue-panel__scroll">
        <div className="detail-meta-grid">
          <div>
            <span className="detail-meta-grid__label">Origin</span>
            <span>{formatOrigin(item.origin_architecture, item.verse_type)}</span>
          </div>
          <div>
            <span className="detail-meta-grid__label">In queue</span>
            <span><PortalTime value={item.updated_at || item.created_at} relative /></span>
          </div>
          <div>
            <span className="detail-meta-grid__label">Top classifier</span>
            <span>{top.code ? `${formatReasonCode(top.code)} · ${formatScore(top.value)}` : "No score"}</span>
          </div>
          <div>
            <span className="detail-meta-grid__label">Assigned</span>
            <span><OperatorLabel accountId={item.assigned_to} directory={assigneeOptions.byId} /></span>
          </div>
        </div>

        <div className="tag-list">
          {(item.reason_codes || []).map((code) => (
            <StatusBadge key={code} tone={code === "csam_suspected_derived" ? "warning" : "neutral"}>{formatReasonCode(code)}</StatusBadge>
          ))}
        </div>

        {stage ? (
          <p className="screen-note" data-admission-stage={stage}>
            {ADMISSION_STAGE_LABEL[stage]}
            {stage === "checking" ? " — the automated check has not answered yet; nothing has been found." : " — a person decides this item."}
          </p>
        ) : null}
        {restricted ? (
          <p className="screen-note screen-note--warning" role="note">{RESTRICTED_GUARD_MESSAGE}</p>
        ) : null}

        {/* Long evidence stays inspectable — the full subject, its media, its
            reports and its audit trail are one click away and keep a return
            path back to this queue. */}
        <button type="button" className="button button--accent queue-panel__review" onClick={onOpenDetail}>
          Review the full subject
        </button>

        {can("assign_queue_items") ? (
          <div className="queue-panel__section">
            <h3>Assignment</h3>
            <div className="control-row">
              <label className="field control-row__grow">
                <span>Assign to</span>
                <select value={assignDraft} onChange={(event) => setAssignDraft(event.target.value)}>
                  <option value="">Select a moderator</option>
                  {assigneeOptions.accounts.map((entry) => (
                    <option key={entry.id} value={entry.id}>{entry.username}</option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="button button--secondary"
                onClick={() => onAssign(assignDraft)}
                disabled={!assignDraft || busy}
              >
                Assign
              </button>
            </div>
          </div>
        ) : null}

        <div className="queue-panel__section">
          <h3>Actions</h3>
          {item.subject_type === "post" ? <p>Open the full subject to review and clear its current content.</p> : null}
          {!available.length ? (
            <div className="empty-state empty-state--compact">
              Your tier does not permit any moderation action on this subject.
            </div>
          ) : null}

          <div className="queue-panel__actions">
            {available.map(([key, action]) => (
              <button
                key={key}
                type="button"
                className={`button button--${action.tone}${pending === key ? " is-armed" : ""}`}
                onClick={() => { setPending(pending === key ? "" : key); setError(""); }}
                aria-pressed={pending === key}
                disabled={busy}
              >
                {action.label}
              </button>
            ))}
          </div>

          {meta ? (
            <div className="queue-panel__confirm">
              <p className="screen-note">{meta.effect}</p>

              {meta.requiresReasons ? <ReasonCodeField value={reasonCodes} onChange={setReasonCodes} required /> : null}

              <label className="field">
                <span>Operator note</span>
                <textarea
                  rows={3}
                  maxLength={MAX_NOTE}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Optional. Stored in the moderation audit trail."
                />
              </label>
              <p className="screen-note">{note.length}/{MAX_NOTE}</p>

              {error ? <div className="inline-error" role="alert">{error}</div> : null}

              <div className="inline-actions">
                <button
                  type="button"
                  className={`button button--${meta.tone}`}
                  onClick={confirm}
                  disabled={busy || !reasonsSatisfied}
                  aria-busy={busy}
                >
                  {busy ? "Working…" : `Confirm ${meta.label.toLowerCase()}`}
                </button>
                <button type="button" className="button button--ghost" onClick={() => setPending("")} disabled={busy}>
                  Cancel
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </aside>
  );
}

/**
 * The batch surface, in the same panel.
 *
 * R2 / F-04. The batch confirmation lived in a `position: fixed` bar with
 * `overflow-y: visible` and `max-height: none`: arming a Remove grew it to
 * 701px — 78% of a 900px viewport — hid five table rows, and at a shorter
 * viewport put its own Confirm button off screen with no way to reach it.
 *
 * It also binds its target. The armed set is captured when the operator arms
 * it, so changing a filter or the selection afterwards cannot silently change
 * what a reviewed confirmation would act on.
 */
export function QueueBatchPanel({ selected, armed, onArm, onDisarm, onConfirm, onExit, can, busy }) {
  const [reasonCodes, setReasonCodes] = useState([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  useEffect(() => { setReasonCodes([]); setNote(""); setError(""); }, [armed?.action, armed?.keys?.join(",")]);

  const actions = [
    ["clear", "Clear", "secondary", "clear_content", false],
    ["soft-hide", "Soft-hide", "warning", "soft_hide_content", false],
    ["quarantine", "Quarantine", "warning", "quarantine_content", true],
    ["remove", "Remove", "danger", "remove_content", true],
  ].filter(([, , , permission]) => can(permission));

  const includesSeedAssets = selected.some((item) => item.subject_type === "seed_asset");
  const armedMeta = armed ? actions.find(([key]) => key === armed.action) : null;
  const reasonsSatisfied = !armedMeta?.[4] || reasonCodes.length > 0;

  // Has the selection moved since this confirmation was reviewed?
  const currentKeys = selected.map((item) => `${item.subject_type}:${item.subject_id}`).join(",");
  const drifted = Boolean(armed) && armed.keys.join(",") !== currentKeys;

  async function confirm() {
    setError("");
    try {
      await onConfirm({ reasonCodes: reasonCodes.length ? reasonCodes : undefined, note: note.trim() || undefined });
    } catch (failure) {
      setError(failure?.message || "The batch action failed.");
    }
  }

  return (
    <aside className="queue-panel" aria-label="Batch actions">
      <div className="queue-panel__head">
        <div>
          <p className="eyebrow">Batch</p>
          <h2>{selected.length} selected</h2>
        </div>
        <button type="button" className="button button--ghost" onClick={onExit}>Exit select</button>
      </div>

      <div className="queue-panel__scroll">
        {!selected.length ? (
          <div className="empty-state empty-state--compact">
            Select rows in the list to act on them together.
          </div>
        ) : null}

        {selected.length ? (
          <details className="queue-panel__targets">
            <summary>The {selected.length} subject{selected.length === 1 ? "" : "s"} this would act on</summary>
            <ul className="queue-panel__target-list">
              {selected.map((item) => (
                <li key={`${item.subject_type}:${item.subject_id}`}>
                  <StatusBadge tone="neutral">{formatSubjectType(item.subject_type)}</StatusBadge>
                  <code>{item.subject_id}</code>
                </li>
              ))}
            </ul>
          </details>
        ) : null}

        {selected.length && !armed ? (
          <div className="queue-panel__actions">
            {actions.map(([key, label, tone]) => (
              <button
                key={key}
                type="button"
                className={`button button--${tone}`}
                onClick={() => onArm(key)}
                disabled={busy || (key === "soft-hide" && includesSeedAssets)}
                title={key === "soft-hide" && includesSeedAssets ? "Seed assets cannot be soft-hidden" : undefined}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}

        {armed ? (
          <div className="queue-panel__confirm">
            <p className="screen-note">
              This will <strong>{armed.action}</strong> {armed.keys.length}{" "}
              {armed.keys.length === 1 ? "subject" : "subjects"} platform-wide — the exact set listed above when you
              armed it.
            </p>

            {drifted ? (
              <div className="inline-hint inline-hint--warning" role="alert">
                The selection changed after you armed this. It still targets the {armed.keys.length} subject
                {armed.keys.length === 1 ? "" : "s"} you reviewed, not the {selected.length} selected now — disarm and
                arm again to act on the current selection.
              </div>
            ) : null}

            {armedMeta?.[4] ? <ReasonCodeField value={reasonCodes} onChange={setReasonCodes} required /> : null}

            <label className="field">
              <span>Operator note</span>
              <textarea
                rows={3}
                maxLength={MAX_NOTE}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Optional. Applied to each moderation action in this batch."
              />
            </label>

            {error ? <div className="inline-error" role="alert">{error}</div> : null}

            <div className="inline-actions">
              <button
                type="button"
                className={`button button--${armedMeta?.[2] || "warning"}`}
                onClick={confirm}
                disabled={busy || !reasonsSatisfied}
                aria-busy={busy}
              >
                {busy ? "Processing…" : `Confirm on ${armed.keys.length}`}
              </button>
              <button type="button" className="button button--ghost" onClick={onDisarm} disabled={busy}>
                Cancel
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </aside>
  );
}
