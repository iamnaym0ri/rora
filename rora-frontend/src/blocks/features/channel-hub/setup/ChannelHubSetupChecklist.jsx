// Channel Hub — the floating setup checklist.
//
// THE SAME ONE SHOWCASE HAS. A small counter puck that sits over the Verse and
// opens into a rail of steps; the Verse's own surface underneath it is never
// pushed, covered or re-laid-out. Showcase's `.sw-hang` is the reference, and
// this is deliberately the same interaction rather than a second idea about
// onboarding: bubble → rail → click a step → the step's own destination opens.
//
// WHAT IS DIFFERENT AND WHY. Showcase pins its bubble top-LEFT. The Channel Hub
// cannot: the global Command launcher owns the top-inline-end corner and the
// mast owns the top-inline-start one, so this anchors bottom-inline-start,
// which is quiet in all three layouts. The rail is vertical rather than
// horizontal for the same reason — there is no free horizontal band here.
//
// WHAT IT DOES NOT DECIDE. Whether a step is done. The server observes four of
// the five (`channelHub/context/setupProgress.js`) and the persisted record
// answers the fifth; `channelHubSetupModel.js` merges them. This component
// renders that answer and routes the click.
//
// It carries `data-role="owner-setup-checklist"` because that is the selector
// `OPEN_OWNER_SETUP` reads as its postcondition — the command promises to
// reveal a checklist and verifies in the DOM that one appeared, so a Verse with
// nothing left to do reports `unavailable` instead of closing the panel onto
// nothing.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useVerse } from "../../../../verseContext.js";
import { acknowledgeRuntimeAction } from "../../../../commands/runtimeEventBridge.js";
import { createVerseTaskWatcher } from "../../../../utils/verseTaskCelebration.js";
import {
  deriveChannelHubSetupTasks,
  orderSetupTasks,
  shouldShowSetupChecklist,
  summarizeSetupTasks,
} from "./channelHubSetupModel.js";
import "./channelHubSetup.css";

/**
 * Steps whose completion the server CANNOT observe, so clicking them is the
 * only record there will ever be. Declared as a set rather than inferred from
 * the merge, because "the observer said false" and "there is no observer" have
 * to stay distinguishable — writing a persisted record for an observable step
 * would let a click mark done something the Verse says is not.
 */
const RECORD_ON_CLICK = new Set(["copy-invite"]);

function Tick() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function Close() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

export default function ChannelHubSetupChecklist() {
  const {
    emitIntent,
    currentUserRole,
    verseManifest,
    rawPayload,
    recipeState,
  } = useVerse();

  const isOwner = String(currentUserRole || "").toLowerCase() === "owner";

  const declaredTasks = useMemo(() => {
    const runtime = rawPayload?.verse?.firstRunTasks;
    if (Array.isArray(runtime) && runtime.length) return runtime;
    const manifest = verseManifest?.recipe?.firstRunTasks;
    return Array.isArray(manifest) ? manifest : [];
  }, [rawPayload?.verse?.firstRunTasks, verseManifest?.recipe?.firstRunTasks]);

  // Steps clicked but not yet reflected by a recipe-state refetch. Without it
  // the row flips back to "to do" between the click and the next hydration,
  // which reads as the click having failed.
  const [pending, setPending] = useState(() => new Set());
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const bubbleRef = useRef(null);

  const rows = useMemo(
    () => deriveChannelHubSetupTasks({ tasks: declaredTasks, recipeState, pending }),
    [declaredTasks, recipeState, pending],
  );
  const ordered = useMemo(() => orderSetupTasks(rows), [rows]);
  const { completed, total } = useMemo(() => summarizeSetupTasks(rows), [rows]);

  // The SHARED celebration — the same one Reader, Collection Atlas and Showcase
  // fire, so finishing a step feels identical in every recipe.
  const celebrateRef = useRef(null);
  if (celebrateRef.current === null) celebrateRef.current = createVerseTaskWatcher();
  useEffect(() => {
    if (!isOwner) return;
    celebrateRef.current(rows);
  }, [isOwner, rows]);

  // Drop an optimistic key once the real answer agrees with it, so the set can
  // never mask a step that was undone server-side.
  useEffect(() => {
    setPending((current) => {
      if (current.size === 0) return current;
      let changed = false;
      const next = new Set(current);
      for (const row of rows) {
        if (next.has(row.key) && row.source !== "pending") { next.delete(row.key); changed = true; }
      }
      return changed ? next : current;
    });
  }, [rows]);

  const visible = shouldShowSetupChecklist({ isOwner, rows, dismissed });

  // "Open setup checklist" has to be able to bring this back after a dismiss,
  // and the checklist unmounts itself when dismissed — so clearing the overlay
  // alone could never re-render it. The reveal listener is what lets
  // `OPEN_OWNER_SETUP` keep its promise; the acknowledgement is what lets the
  // command report honestly when it cannot.
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const handler = (event) => {
      setDismissed(false);
      setOpen(true);
      acknowledgeRuntimeAction(event, "ChannelHubSetupChecklist");
    };
    window.addEventListener("rora:owner-setup:reveal", handler);
    return () => window.removeEventListener("rora:owner-setup:reveal", handler);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setOpen(false);
      bubbleRef.current?.focus();
    };
    // Capture, because the Verse runtime also listens for Escape and would
    // otherwise close something behind the rail instead of the rail itself.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  const onTaskClick = useCallback((task) => {
    if (!task?.key || task.done) return;
    setOpen(false);

    // The step's own destination. `commandId` is the panel row the compiled
    // manifest named for this step; `intent` is what the recipe surface
    // understands. Both come from the declaration — this component names no
    // destination of its own, which is what keeps a new step from needing a
    // code change here.
    if (task.commandId && task.intent === "OPEN_COMMAND_PANEL") {
      void emitIntent({
        type: "OPEN_COMMAND_PANEL",
        from: "ChannelHubSetupChecklist",
        payload: { initialSection: "recipe", focusCommandId: task.commandId },
      });
    } else if (task.intent) {
      void emitIntent({
        type: task.intent,
        from: "ChannelHubSetupChecklist",
        payload: { taskKey: task.key },
      });
    }

    if (RECORD_ON_CLICK.has(task.key)) {
      setPending((current) => new Set(current).add(task.key));
      void emitIntent({
        type: "COMPLETE_SETUP_TASK",
        from: "ChannelHubSetupChecklist",
        payload: { taskKey: task.key },
      });
    }
  }, [emitIntent]);

  if (!visible) return null;

  return (
    <div
      className={`chsetup${open ? " is-open" : ""}`}
      data-role="owner-setup-checklist"
      data-completed={completed}
      data-total={total}
    >
      {open ? (
        <div className="chsetup-rail" id="chsetup-rail" role="group" aria-label="Set up this Verse">
          <div className="chsetup-head">
            <span className="chsetup-title">Set up this Verse</span>
            <span className="chsetup-count">{completed} / {total}</span>
            <button
              type="button"
              className="chsetup-x"
              onClick={() => { setDismissed(true); setOpen(false); }}
              aria-label="Dismiss setup checklist"
            >
              <Close />
            </button>
          </div>
          <ul className="chsetup-tasks">
            {ordered.map((task) => (
              <li key={task.key}>
                <button
                  type="button"
                  className={`chsetup-task${task.done ? " is-done" : ""}`}
                  data-role="owner-setup-task"
                  data-task-key={task.key}
                  data-task-source={task.source}
                  disabled={task.done}
                  title={task.hint || ""}
                  onClick={() => onTaskClick(task)}
                >
                  <span className="chsetup-cb" aria-hidden="true">{task.done ? <Tick /> : null}</span>
                  <span className="chsetup-copy">
                    <span className="chsetup-label">{task.label}</span>
                    {task.hint ? <span className="chsetup-hint">{task.hint}</span> : null}
                  </span>
                  <span className="chsetup-sr">{task.done ? " — done" : " — not done yet"}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <button
        type="button"
        className="chsetup-bubble"
        ref={bubbleRef}
        aria-expanded={open}
        aria-controls="chsetup-rail"
        onClick={() => setOpen((value) => !value)}
        title={`Set up this Verse — ${completed} of ${total} done`}
      >
        <span className="chsetup-pg">{completed}<span className="chsetup-of">/{total}</span></span>
        <span className="chsetup-sr">Set up this Verse — {completed} of {total} steps done</span>
      </button>
    </div>
  );
}
