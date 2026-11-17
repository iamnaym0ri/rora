// The screen shown while a Verse is assembled.
//
// Release 2.2.19e: a row per step with its own block animation, a line saying what is happening, and its own bar,
// under one overall bar. Release 2.2.19g (owner, 16 Nov): each line names what is being done for THIS Verse when the
// server reports it; the overall bar is in charge of saying how the run is going (going well, slower than usual,
// trying a step again, stopped) with its own motion; and a failure is said plainly, in place, with what happened,
// whether anything was created, that the details are safe in Drafts, and what to do next.
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, RotateCw, X } from "lucide-react";

import { assemblyClock, assemblyProgress, assemblyStatus, uploadAmount } from "./assemblyProgress.js";

const TICK_MS = 250;

function useElapsed(running) {
  const startRef = useRef(Date.now());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, [running]);
  return { elapsed: Math.max(0, now - startRef.current), now };
}

function StepGlyph({ stepKey, state }) {
  if (state === "done" || state === "skipped") {
    return <span className={`vg-glyph is-${stepKey} is-done`} aria-hidden="true"><Check size={14} strokeWidth={2.6} /></span>;
  }
  if (state === "failed") {
    return <span className={`vg-glyph is-${stepKey} is-failed`} aria-hidden="true"><X size={14} strokeWidth={2.6} /></span>;
  }
  return (
    <span className={`vg-glyph is-${stepKey} is-${state}`} aria-hidden="true">
      <span className="vg-glyphBlocks"><i /><i /><i /><i /></span>
    </span>
  );
}

const STATUS_ICON = { ok: Check, slow: RotateCw, failed: AlertTriangle, done: Check };

/**
 * @param {object} props
 * @param {string} props.name   the Verse name being assembled
 * @param {string} props.slug   its address
 * @param {{loaded:number,total:number}|null} props.upload  live upload bytes, null without images
 * @param {number|null} props.sentAt  Date.now() when the request finished sending
 * @param {"working"|"checking"|"done"|"failed"} props.phase
 * @param {object|null} props.server  the latest progress report from the server
 * @param {object|null} props.failure  { title, message, created: "no"|"removed"|"unknown", stepKey }
 * @param {boolean} props.draftSaved  the form is safe in Drafts
 * @param {Function} props.onRetry / props.onEdit  the failure card's actions
 */
export default function AssemblyProgressScreen({
  name, slug, upload = null, sentAt = null, phase = "working", server = null, failure = null,
  draftSaved = false, onRetry = null, onEdit = null,
}) {
  const settled = phase === "done" || phase === "failed";
  const { elapsed, now } = useElapsed(!settled);
  const hasImages = upload !== null;
  const uploadFraction = hasImages ? (upload.total ? upload.loaded / upload.total : 0) : null;
  const uploading = hasImages && uploadFraction < 1;
  const serverMs = sentAt ? Math.max(0, now - sentAt) : (hasImages ? 0 : elapsed);
  const { steps, overall, activeIndex, health } = assemblyProgress({
    serverMs: uploading ? 0 : serverMs,
    uploadFraction: hasImages ? (uploading ? uploadFraction : 1) : null,
    hasImages,
    phase,
    server,
    now,
    context: { name: name || "your Verse", slug },
    failedKey: failure?.stepKey || null,
  });
  const percent = Math.round(overall * 100);
  const status = assemblyStatus({
    health, serverMs, uploading, hasImages, checking: phase === "checking",
    notice: typeof server?.notice === "string" ? server.notice : null,
  });
  const StatusIcon = STATUS_ICON[status.tone] || Check;
  const active = steps[activeIndex];
  const announcement = phase === "done"
    ? "Your Verse is assembled."
    : phase === "failed"
      ? `${failure?.title || "Assembly stopped"}. ${failure?.message || ""}`
      : phase === "checking"
        ? "Checking whether your Verse finished."
        : active ? `Step ${activeIndex + 1} of ${steps.length}: ${active.detailText}` : "";

  return (
    <div className={`vg-working is-${phase} is-health-${health}`}>
      <p className="vg-sr-only" role="status" aria-live="polite">{announcement}</p>
      <div className="vg-assemblyHead">
        <p className="vg-assemblyName">{name || "Your Verse"}</p>
        {slug ? <p className="vg-assemblyAddress">/verse/{slug}</p> : null}
      </div>

      <div className={`vg-overall is-${status.tone}`}>
        <div className="vg-overallTop">
          <span className="vg-overallStatus">
            <span className="vg-overallStatusIcon" aria-hidden="true"><StatusIcon size={13} strokeWidth={2.4} /></span>
            {phase === "failed" ? (failure?.title || status.title) : status.title}
          </span>
          <span className="vg-overallFigures">
            <span className="vg-overallPercent">{percent}%</span>
            <span className="vg-overallClock" aria-label={`Time so far ${assemblyClock(elapsed)}`}>{assemblyClock(elapsed)}</span>
          </span>
        </div>
        <div
          className="vg-overallTrack"
          role="progressbar"
          aria-label="Assembly progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-valuetext={`${percent}%: ${phase === "failed" ? failure?.title || status.title : status.title}`}
        >
          <span style={{ width: `${percent}%` }}><i className="vg-overallSheen" /></span>
        </div>
        {phase === "failed" ? null : <p className="vg-overallNote">{status.text}</p>}
      </div>

      {phase === "failed" && failure ? (
        <div className="vg-failure">
          {/* Release 2.2.19h: what went wrong is the 5-second toast; this keeps
              what it means for the person and what they can do next. */}
          <ul className="vg-failureFacts">
            <li>
              {failure.created === "unknown"
                ? "Rora couldn't confirm whether your Verse was created. Check your Owned Verses before trying again."
                : failure.created === "removed"
                  ? "The unfinished Verse was removed, so nothing was left half-made and its address is free again."
                  : failure.created === "kept"
                    ? "An unfinished copy was left behind. Nobody can see it, but its address may stay taken until it's cleared, so a new try needs a different address."
                    : "Nothing was created, so its address is still free."}
            </li>
            {draftSaved ? <li>Your details are saved in Drafts, so nothing you wrote or chose is lost.</li> : null}
          </ul>
          <div className="vg-failureActions">
            {onRetry && failure.retryable !== false ? (
              <button type="button" className="vg-primary vg-failureRetry" onClick={onRetry}>
                <RotateCw size={16} aria-hidden="true" /> Try again
              </button>
            ) : null}
            {onEdit ? (
              <button type="button" className="vg-failureEdit" onClick={onEdit}>Change details</button>
            ) : null}
          </div>
        </div>
      ) : null}

      <ol className="vg-steps">
        {steps.map((step) => {
          const checking = phase === "checking" && step.state === "active";
          return (
            <li key={step.key} className={`vg-step is-${step.state}${checking ? " is-checking" : ""}`}>
              <StepGlyph stepKey={step.key} state={step.state} />
              <div className="vg-stepBody">
                <div className="vg-stepTop">
                  <span className="vg-stepLabel">{step.label}</span>
                  {step.key === "upload" && step.state === "active" ? (
                    <span className="vg-stepAmount">{uploadAmount(upload?.loaded, upload?.total)}</span>
                  ) : step.state === "retrying" ? <span className="vg-stepAmount">Trying again</span> : null}
                </div>
                <p className="vg-stepDetail">{step.state === "failed" ? "This is where it stopped." : step.detailText}</p>
                <span className="vg-stepBar" aria-hidden="true">
                  <span style={{ width: `${Math.round(step.progress * 1000) / 10}%` }} />
                </span>
              </div>
            </li>
          );
        })}
      </ol>

      {phase === "failed" ? null : (
        <p className="vg-workingNote">
          Keep Rora open until it finishes.
          {draftSaved ? " Your details are saved in Drafts, so nothing is lost if something goes wrong." : null}
        </p>
      )}
    </div>
  );
}
