// Variant Layer — Design Studio — action bar, review dialog and discard dialog.
//
// One message block and two buttons. The message is the single place the Studio
// states what is true right now: how much is local, what is blocking, or which
// recovery step is safe. Every recoverable failure keeps the draft — none of
// these states is ever reached by throwing the user's work away.

import { useEffect, useRef } from "react";

import { blockingFooterCopy } from "./state/designStudioIssueCopy.js";

// Each entry is [tone, headline, sub-line]. The sub-line is the safe next step,
// never a restatement of the headline.
const APPLY_COPY = Object.freeze({
  reviewing: ["warn", "Reviewing with the server", "Zero-write dry run. Nothing is applied yet."],
  ready: ["warn", "Server review passed", "Confirm to create one new design revision."],
  applying: ["warn", "Applying one design revision", "Waiting for the server to accept."],
  accepted: ["ok", "Design changes applied to this Verse", "A new revision was created. Your Studio is clean again."],
  replayed: ["ok", "These changes were already applied safely", "The server replayed your idempotency key instead of writing twice."],
  conflict: ["bad", "This Verse’s design changed elsewhere", "Reload the latest design before applying. Your local draft is preserved."],
  offline: ["bad", "You are offline", "Your local preview is preserved and nothing can be applied."],
  rate_limited: ["warn", "Too many review requests", "Wait a moment, then request review again. Your draft is untouched."],
  dependency_unavailable: ["bad", "Design Studio is temporarily unavailable", "Your local preview is preserved. Nothing was applied."],
  stale_binding: ["bad", "The design contract changed", "Close and reopen Design Studio. Your draft cannot cross a contract change."],
  blocked: ["bad", "The server found a blocking issue", "Nothing was applied. Your local preview is preserved."],
  error: ["bad", "The server could not review these changes", "Your local preview is preserved. Try review again."],
});

const RELOAD_STATES = new Set(["conflict", "stale_binding"]);

export function draftBarMessage({
  applyStatus,
  applyMessage,
  issueCount,
  indeterminateCount,
  dirty,
  draftLabel,
  localChangeCount,
  persistence,
  readabilityCount = 0,
  distinctionCount = 0,
  contractCount = 0,
}) {
  const copy = APPLY_COPY[applyStatus];
  if (copy) {
    return { tone: copy[0], head: copy[1], sub: applyMessage || copy[2] };
  }
  if (issueCount > 0) {
    // "2 checks failing" describes the validator. "2 design issues · 2
    // readability issues" describes the design, which is what the owner is
    // actually working on — and the sub-line says plainly that the preview
    // stays theirs to explore.
    const blocking = blockingFooterCopy({
      total: issueCount,
      readability: readabilityCount,
      distinction: distinctionCount,
      contract: contractCount,
    });
    return {
      tone: "bad",
      head: blocking.breakdown ? `${blocking.head} · ${blocking.breakdown}` : blocking.head,
      sub: blocking.sub,
    };
  }
  if (indeterminateCount > 0) {
    return {
      tone: "warn",
      head: indeterminateCount > 1
        ? `${indeterminateCount} values can’t be checked`
        : "One value can’t be checked",
      sub: "It sits on a surface that isn’t fully opaque, so readability can’t be measured. Your preview is safe to explore; applying stays blocked.",
    };
  }
  if (dirty) {
    return {
      tone: "",
      head: `${draftLabel} · local preview`,
      sub: localChangeCount > 0
        ? `${localChangeCount} coordinate${localChangeCount > 1 ? "s" : ""} set. Nothing is applied until you review.`
        : "Nothing is applied until you review.",
    };
  }
  return {
    tone: "",
    head: "Recipe default",
    sub: persistence
      ? "No local changes. Pick a preset, or open a surface and change one value."
      : "Local preview only — this fixture never touches a live Verse.",
  };
}

export function DraftActionBar({
  dirty,
  issueCount,
  indeterminateCount,
  localChangeCount = 0,
  draftLabel = "Custom",
  onDiscard,
  compact = false,
  persistence = null,
  applyStatus = "idle",
  applyMessage = null,
  onReview,
  onReload,
  readabilityCount = 0,
  distinctionCount = 0,
  contractCount = 0,
  onGoToFirstIssue = null,
}) {
  const message = draftBarMessage({
    applyStatus,
    applyMessage,
    issueCount,
    indeterminateCount,
    dirty,
    draftLabel,
    localChangeCount,
    persistence,
    readabilityCount,
    distinctionCount,
    contractCount,
  });
  const busy = applyStatus === "reviewing" || applyStatus === "applying";
  const blocked = issueCount > 0 || indeterminateCount > 0;
  const reviewDisabled = !dirty
    || blocked
    || busy
    || persistence?.online === false;

  return (
    <footer className="dsx-bar" data-landmark="region: draft actions" data-apply-status={applyStatus}>
      <div className={`dsx-barmsg ${message.tone}`} role="status" aria-live="polite">
        <b>{message.head}</b>
        <span>{message.sub}</span>
      </div>
      {/* The summary is a way IN, not just a verdict: it takes the owner to the
          first problem instead of leaving them to hunt for it. */}
      {issueCount > 0 && onGoToFirstIssue && !RELOAD_STATES.has(applyStatus) && (
        // Navigating to a problem is not destructive, so it is a neutral
        // button beside Discard rather than a second warning-toned one.
        <button
          type="button"
          className="dsx-btn"
          data-issue-nav
          onClick={onGoToFirstIssue}
        >
          {compact ? "Show issue" : "Show me the first issue"}
        </button>
      )}
      {RELOAD_STATES.has(applyStatus) && onReload && (
        <button type="button" className="dsx-btn ghostbad" onClick={onReload}>
          Reload latest design
        </button>
      )}
      {applyStatus === "offline" && onReload && (
        <button type="button" className="dsx-btn" onClick={onReload}>
          Retry connection
        </button>
      )}
      {dirty && (
        <button
          type="button"
          className="dsx-btn ghostbad"
          onClick={onDiscard}
          disabled={busy}
          // Discard throws work away, so it reads in the warning hue rather
          // than as a second neutral button beside the primary one.
          title="Discard your local preview and return to the recipe default"
        >
          Discard
        </button>
      )}
      {persistence ? (
        <button
          type="button"
          className="dsx-btn primary"
          disabled={reviewDisabled}
          data-busy={busy ? "1" : undefined}
          onClick={onReview}
        >
          {busy ? "Reviewing…" : compact ? "Review" : "Review & apply"}
        </button>
      ) : (
        <span
          className="dsx-btn primary"
          role="button"
          aria-disabled="true"
          tabIndex={-1}
          title="This isolated fixture has no persistence authority"
        >
          {compact ? "Authority required" : "Apply · authority required"}
        </span>
      )}
    </footer>
  );
}

// ── Dialogs ─────────────────────────────────────────────────────────────────
// Both render inside the plate and own the active layer while they are open:
// focus is trapped in them, Escape answers them, and the underlying content is
// inert. They are unmounted when closed.

function useDialogLayer(onDismiss, initialFocusRef) {
  const dialogRef = useRef(null);
  useEffect(() => { initialFocusRef.current?.focus(); }, [initialFocusRef]);
  useEffect(() => {
    const node = dialogRef.current;
    if (!node) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onDismiss();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = [...node.querySelectorAll(
        'button:not([disabled]),a[href],input:not([disabled]),[tabindex]:not([tabindex="-1"])',
      )];
      if (focusable.length === 0) return;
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
    node.addEventListener("keydown", onKeyDown);
    return () => node.removeEventListener("keydown", onKeyDown);
  }, [onDismiss]);
  return dialogRef;
}

const REVIEW_ROW_LIMIT = 7;

export function ApplyReviewDialog({ review, revision, onCancel, onConfirm, applying = false }) {
  const confirmRef = useRef(null);
  const dialogRef = useDialogLayer(onCancel, confirmRef);
  const surfaces = review.affectedSurfaces || [];
  const rows = surfaces.slice(0, REVIEW_ROW_LIMIT);
  const overflow = surfaces.length - rows.length;
  return (
    <div
      className="dsx-dlg"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}
    >
      <div
        className="dsx-dlgcard"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="dsx-apply-title"
        aria-describedby="dsx-apply-body"
        ref={dialogRef}
      >
        <h2 id="dsx-apply-title">
          Apply {review.operationCount} change{review.operationCount === 1 ? "" : "s"} to this Verse
        </h2>
        {applying && <div className="dsx-progress"><i /></div>}
        <p id="dsx-apply-body">
          The server dry run passed with zero writes. Applying creates <b>one</b> new
          design revision
          {revision !== undefined && revision !== null && (
            <> from revision <span className="mono">r-{revision}</span></>
          )}
          . Every member of this Verse sees the result.
        </p>
        {rows.length > 0 && (
          <div className="dsx-dlglist">
            {rows.map((surfaceKey) => (
              <div className="dsx-dlgrow" key={surfaceKey}>
                <span className="s">{surfaceKey}</span>
                <span className="v">
                  {review.affectedTargets?.length === 1 ? "1 target" : `${review.affectedTargets?.length || 0} targets`}
                </span>
              </div>
            ))}
            {overflow > 0 && (
              <div className="dsx-dlgrow">
                <span className="s">&nbsp;</span>
                <span className="v">and {overflow} more surface{overflow > 1 ? "s" : ""}</span>
              </div>
            )}
          </div>
        )}
        <div className="dsx-dlgact">
          <button type="button" className="dsx-btn" onClick={onCancel} disabled={applying}>
            Keep editing
          </button>
          <button
            type="button"
            className="dsx-btn primary"
            onClick={onConfirm}
            ref={confirmRef}
            disabled={applying}
          >
            {applying ? "Applying…" : "Confirm and apply"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function DiscardDialog({ onKeep, onDiscard }) {
  const keepRef = useRef(null);
  // Escape means "keep editing", never "throw the work away".
  const dialogRef = useDialogLayer(onKeep, keepRef);
  return (
    <div
      className="dsx-dlg"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onKeep(); }}
    >
      <div
        className="dsx-dlgcard"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="dsx-discard-title"
        aria-describedby="dsx-discard-body"
        ref={dialogRef}
      >
        <h2 id="dsx-discard-title">Discard your local preview?</h2>
        <p id="dsx-discard-body">
          Your changes were never saved anywhere — they exist only in this Studio
          session. Discarding returns the Studio to the recipe default, and the
          Verse stays exactly as it was.
        </p>
        <div className="dsx-dlgact">
          <button type="button" className="dsx-btn" onClick={onKeep} ref={keepRef}>
            Keep editing
          </button>
          <button type="button" className="dsx-btn ghostbad" onClick={onDiscard}>
            Discard changes
          </button>
        </div>
      </div>
    </div>
  );
}
