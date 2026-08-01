// Variant Layer — Design Studio DS-R4 — action bar, review, and discard.

import { useEffect, useRef } from "react";

const APPLY_LABELS = Object.freeze({
  idle: "REVIEW CHANGES",
  reviewing: "REVIEWING…",
  ready: "REVIEW READY",
  applying: "APPLYING…",
  accepted: "APPLIED",
  replayed: "APPLIED · REPLAY SAFE",
  conflict: "RELOAD REQUIRED",
  blocked: "APPLY BLOCKED",
  offline: "OFFLINE",
  rate_limited: "TRY AGAIN LATER",
  dependency_unavailable: "TEMPORARILY UNAVAILABLE",
  error: "REVIEW AGAIN",
});

export function DraftActionBar({
  dirty,
  issueCount,
  indeterminateCount,
  onDiscard,
  compact = false,
  persistence = null,
  applyStatus = "idle",
  applyMessage = null,
  onReview,
  onReload,
}) {
  // The truth line is the same truth at every width; only its length changes,
  // because a wrapped six-line paragraph in a 40px bar helps nobody.
  const localMessage = compact
    ? (issueCount > 0
      ? `${issueCount} CHECK${issueCount > 1 ? "S" : ""} FAILING`
      : indeterminateCount > 0
        ? "CONTRAST UNVERIFIABLE"
        : dirty ? "PREVIEW CHANGES · NOT SAVED" : "LOCAL PREVIEW ONLY")
    : issueCount > 0
    ? `${issueCount} ACCESSIBILITY CHECK${issueCount > 1 ? "S" : ""} FAILING — A FUTURE APPLY STAYS BLOCKED`
    : indeterminateCount > 0
      ? "CONTRAST CANNOT BE VERIFIED FOR ONE VALUE — A FUTURE APPLY STAYS BLOCKED"
      : dirty
        ? "PREVIEW CHANGES · CHANGES ARE NOT SAVED · CLOSING CAN DISCARD THEM"
        : "LOCAL PREVIEW · THIS FIXTURE NEVER TOUCHES A LIVE VERSE";
  const message = applyMessage || localMessage;
  const tone = issueCount > 0 || applyStatus === "blocked" || applyStatus === "conflict"
    ? " bad"
    : indeterminateCount > 0 || ["offline", "rate_limited", "dependency_unavailable", "error"]
      .includes(applyStatus)
      ? " warn"
      : "";
  const busy = applyStatus === "reviewing" || applyStatus === "applying";
  const disabled = !dirty
    || issueCount > 0
    || indeterminateCount > 0
    || persistence?.online === false
    || busy;
  return (
    <footer className="st-bar">
      <span className={`st-bar-l msg${tone}`} aria-live="polite">
        <i aria-hidden="true" />
        <span className="st-mono">{message}</span>
      </span>
      <span className="st-bar-sp" />
      <button
        type="button"
        className="st-barbtn"
        onClick={onDiscard}
        disabled={!dirty}
      >
        {persistence ? "DISCARD CHANGES" : "DISCARD PREVIEW"}
      </button>
      {persistence ? (
        <button
          type="button"
          className="st-barbtn future"
          disabled={disabled}
          onClick={applyStatus === "conflict" ? onReload : onReview}
        >
          {APPLY_LABELS[applyStatus] || APPLY_LABELS.idle}
        </button>
      ) : (
        <span
          className="st-barbtn future"
          role="button"
          aria-disabled="true"
          tabIndex={-1}
          title="This isolated fixture has no persistence authority"
        >
          {compact ? "APPLY · AUTHORITY REQUIRED" : "APPLY TO VERSE · AUTHORITY REQUIRED"}
        </span>
      )}
    </footer>
  );
}

export function ApplyReviewDialog({ review, onCancel, onConfirm }) {
  const confirmRef = useRef(null);
  const dialogRef = useRef(null);
  useEffect(() => { confirmRef.current?.focus(); }, []);
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onCancel();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = dialogRef.current?.querySelectorAll("button");
      if (!focusable || focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [onCancel]);
  return (
    <>
      <div className="st-scrim" onClick={onCancel} aria-hidden="true" />
      <div
        className="st-dlg"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="st-apply-title"
        aria-describedby="st-apply-body"
        ref={dialogRef}
      >
        <h2 id="st-apply-title">Apply these design changes?</h2>
        <p id="st-apply-body">
          The server reviewed {review.operationCount} change
          {review.operationCount === 1 ? "" : "s"} across{" "}
          {review.affectedSurfaces?.length || 0} surface
          {review.affectedSurfaces?.length === 1 ? "" : "s"} and{" "}
          {review.affectedTargets?.length || 0} target
          {review.affectedTargets?.length === 1 ? "" : "s"}.
          Applying creates one new Verse design revision.
        </p>
        <div className="row">
          <button type="button" onClick={onCancel}>Keep editing</button>
          <button type="button" onClick={onConfirm} ref={confirmRef}>Apply to Verse</button>
        </div>
      </div>
    </>
  );
}

export function DiscardDialog({ onKeep, onDiscard }) {
  const keepRef = useRef(null);
  const dialogRef = useRef(null);

  useEffect(() => {
    keepRef.current?.focus();
  }, []);

  // The dialog is the topmost layer: it traps focus until it is answered, and
  // Escape means "keep editing", never "throw the work away".
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onKeep();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = dialogRef.current?.querySelectorAll("button");
      if (!focusable || focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [onKeep]);

  return (
    <>
      <div className="st-scrim" onClick={onKeep} aria-hidden="true" />
      <div
        className="st-dlg"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="st-dlg-title"
        aria-describedby="st-dlg-body"
        ref={dialogRef}
      >
        <h2 id="st-dlg-title">Discard this preview?</h2>
        <p id="st-dlg-body">
          Your changes were never saved anywhere — they exist only in this Studio session.
          Closing now throws them away and the Verse stays exactly as it was.
        </p>
        <div className="row">
          <button type="button" onClick={onKeep} ref={keepRef}>Keep editing</button>
          <button type="button" className="danger" onClick={onDiscard}>Discard preview</button>
        </div>
      </div>
    </>
  );
}
