// Release 2.2.19e: the screen shown while a Verse is assembled. Every step has its own small block animation, a line
// saying what is happening and its own progress bar; one overall bar sits above them. All of the motion comes from
// the same four blocks, so the steps read as one piece of work rather than five different spinners.
import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";

import { assemblyClock, assemblyExpectation, assemblyProgress, uploadAmount } from "./assemblyProgress.js";

const TICK_MS = 250;

function useElapsed(running) {
  const startRef = useRef(Date.now());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, [running]);
  return Math.max(0, now - startRef.current);
}

function StepGlyph({ stepKey, state }) {
  return (
    <span className={`vg-glyph is-${stepKey} is-${state}`} aria-hidden="true">
      {state === "done"
        ? <Check size={14} strokeWidth={2.6} />
        : <span className="vg-glyphBlocks"><i /><i /><i /><i /></span>}
    </span>
  );
}

/**
 * @param {object} props
 * @param {string} props.name     the Verse name being assembled
 * @param {string} props.slug     its address
 * @param {{loaded:number,total:number}|null} props.upload  live upload bytes, null without images
 * @param {number|null} props.sentAt  Date.now() when the request finished sending (images included)
 * @param {"working"|"checking"|"done"} props.phase
 * @param {boolean} props.draftSaved  the form is safe in Drafts
 */
export default function AssemblyProgressScreen({ name, slug, upload = null, sentAt = null, phase = "working", draftSaved = false }) {
  const done = phase === "done";
  const elapsed = useElapsed(!done);
  const hasImages = upload !== null;
  const uploadFraction = hasImages ? (upload.total ? upload.loaded / upload.total : 0) : null;
  const uploading = hasImages && uploadFraction < 1;
  const serverMs = sentAt ? Math.max(0, Date.now() - sentAt) : (hasImages ? 0 : elapsed);
  const { steps, overall, activeIndex } = assemblyProgress({
    serverMs: uploading ? 0 : serverMs,
    uploadFraction: hasImages ? (uploading ? uploadFraction : 1) : null,
    done,
  });
  const percent = Math.round(overall * 100);
  const active = steps[activeIndex];
  const announcement = done
    ? "Your Verse is assembled."
    : phase === "checking"
      ? "Checking whether your Verse finished."
      : active ? `Step ${activeIndex + 1} of ${steps.length}: ${active.label}.` : "";

  return (
    <div className={`vg-working is-${phase}`}>
      <p className="vg-sr-only" role="status" aria-live="polite">{announcement}</p>
      <div className="vg-assemblyHead">
        <p className="vg-assemblyName">{name || "Your Verse"}</p>
        {slug ? <p className="vg-assemblyAddress">/verse/{slug}</p> : null}
      </div>

      <div className="vg-overall">
        <div className="vg-overallTop">
          <span className="vg-overallPercent">{percent}%</span>
          <span className="vg-overallClock" aria-label={`Time so far ${assemblyClock(elapsed)}`}>{assemblyClock(elapsed)}</span>
        </div>
        <div
          className="vg-overallTrack"
          role="progressbar"
          aria-label="Assembly progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <span style={{ width: `${percent}%` }} />
        </div>
        <p className="vg-overallNote">
          {done ? "All done. Opening your Verse's summary." : assemblyExpectation({ serverMs, uploading, hasImages, checking: phase === "checking" })}
        </p>
      </div>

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
                  ) : null}
                </div>
                <p className="vg-stepDetail">
                  {step.state === "done"
                    ? step.doneDetail
                    : step.key === "building" && slug ? `Creating your Verse at /verse/${slug} and setting up its first blocks.` : step.detail}
                </p>
                <span className="vg-stepBar" aria-hidden="true">
                  <span style={{ width: `${Math.round(step.progress * 1000) / 10}%` }} />
                </span>
              </div>
            </li>
          );
        })}
      </ol>

      <p className="vg-workingNote">
        Keep Rora open until it finishes.
        {draftSaved ? " Your details are saved in Drafts, so nothing is lost if something goes wrong." : null}
      </p>
    </div>
  );
}
