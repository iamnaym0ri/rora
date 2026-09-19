import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Lock, RotateCcw } from "lucide-react";
import { readLayoutViewport, toLayoutRect } from "../../displayScale/displayScale.js";
import { MobileBottomSheet } from "../mobile/MobileOverlayPrimitives.jsx";

// The first steps, handed over when the tour ends. Every row's done-state is
// observed by the server (backend contracts/onboarding.js), so a row ticks
// itself when the person does the thing — here, inside a Verse, or anywhere
// else — and never because a button was pressed.

function ProgressRing({ done, total, size = 22 }) {
  const stroke = 2.5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = total > 0 ? done / total : 0;
  return (
    <svg className="rora-checklist-ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle className="rora-checklist-ring__track" cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke} />
      <circle
        className="rora-checklist-ring__value"
        cx={size / 2}
        cy={size / 2}
        r={radius}
        strokeWidth={stroke}
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - ratio)}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </svg>
  );
}

// Where the floating list stands (tutorial.css): its left edge and widest
// width, in layout px. Tablets keep clear of their edge buttons.
const FLOAT_LEFT = { desktop: 16, tablet: 82 };
const PANEL_WIDTH = 360;
const EDGE = 16;

/**
 * How high the floating list has to stand to clear the dock, which sits
 * centred at the bottom: on a laptop the two never meet, on a tablet or a
 * narrow window they do. Returns the bottom offset in layout px; the panel's
 * height gives way above it (tutorial.css).
 */
function useDockClearance(enabled, left) {
  const [bottom, setBottom] = useState(EDGE);
  useEffect(() => {
    if (!enabled || typeof document === "undefined") return undefined;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const viewport = readLayoutViewport();
      const width = Math.min(PANEL_WIDTH, viewport.width - left - EDGE);
      const dock = document.querySelector(".main-shell-root .main-bottom-dock-inner");
      let next = EDGE;
      if (dock && dock.getClientRects().length > 0) {
        const rect = toLayoutRect(dock.getBoundingClientRect());
        const meets = rect.left < left + width && rect.left + rect.width > left;
        if (meets) next = Math.max(EDGE, Math.round(viewport.height - rect.top + 12));
      }
      setBottom(next);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("resize", schedule);
    // The dock settles its size after fonts and icons load.
    const settle = window.setTimeout(schedule, 600);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.clearTimeout(settle);
      window.removeEventListener("resize", schedule);
    };
  }, [enabled, left]);
  return bottom;
}

function TaskRow({ item, onAction }) {
  return (
    <li
      className={`rora-checklist-task${item.done ? " is-done" : ""}${item.blocked ? " is-blocked" : ""}`}
      data-task={item.key}
      data-state={item.done ? "done" : item.blocked ? "blocked" : "open"}
    >
      <span className="rora-checklist-task__mark" aria-hidden="true">
        {item.done ? <Check size={13} strokeWidth={3} /> : item.blocked ? <Lock size={11} strokeWidth={2.4} /> : null}
      </span>
      <div className="rora-checklist-task__copy">
        <strong>
          {item.title}
          {item.done ? <span className="rora-checklist-sr"> (done)</span> : null}
        </strong>
        {!item.done ? <p>{item.blocked ? item.needsCopy : item.body}</p> : null}
      </div>
      {!item.done && !item.blocked ? (
        <button type="button" className="rora-checklist-task__action" onClick={() => onAction(item)}>
          {item.actionLabel}
        </button>
      ) : null}
    </li>
  );
}

function ChecklistBody({ summary, onAction, onReplay, onDismiss }) {
  return (
    <>
      {summary.allDone ? (
        <div className="rora-checklist-done">
          <strong>You are all set.</strong>
          <p>You have a place, your people, and a profile that is yours. Rora is home now.</p>
        </div>
      ) : null}
      <ol className="rora-checklist-tasks">
        {summary.items.map((item) => (
          <TaskRow key={item.key} item={item} onAction={onAction} />
        ))}
      </ol>
      <div className="rora-checklist-foot">
        <button type="button" className="rora-checklist-link" onClick={onReplay}>
          <RotateCcw size={13} aria-hidden="true" />
          Replay the tour
        </button>
        <button type="button" className="rora-checklist-link is-quiet" onClick={onDismiss}>
          {summary.allDone ? "Close" : "Hide this list"}
        </button>
      </div>
    </>
  );
}

export default function TutorialChecklist({
  summary,
  open,
  viewport = "desktop",
  onOpenChange,
  onAction,
  onReplay,
  onDismiss,
}) {
  const titleId = useId();
  const panelRef = useRef(null);
  const phone = viewport === "phone";
  const floatLeft = FLOAT_LEFT[viewport] || FLOAT_LEFT.desktop;
  const dockClearance = useDockClearance(!phone, floatLeft);
  const count = `${summary.doneCount}/${summary.total}`;
  const title = summary.allDone ? "First steps, done" : "Your first steps";

  // Escape folds the desktop panel back into its pill.
  useEffect(() => {
    if (!open || phone) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape" && panelRef.current?.contains(document.activeElement)) {
        event.preventDefault();
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onOpenChange, open, phone]);

  const pill = (
    <button
      type="button"
      className="rora-checklist-pill"
      onClick={() => onOpenChange(true)}
      aria-expanded={open}
      aria-label={`${title}: ${summary.doneCount} of ${summary.total} done`}
    >
      <ProgressRing done={summary.doneCount} total={summary.total} />
      <span className="rora-checklist-pill__label">{phone ? "First steps" : title}</span>
      <span className="rora-checklist-pill__count">{count}</span>
    </button>
  );

  if (phone) {
    return (
      <div className="rora-checklist is-phone" data-open={open ? "true" : "false"}>
        {!open ? pill : null}
        <MobileBottomSheet
          open={open}
          title={title}
          kicker={`${summary.doneCount} of ${summary.total} done`}
          className="rora-checklist-sheet"
          onClose={() => onOpenChange(false)}
        >
          <div className="rora-checklist">
            <ChecklistBody summary={summary} onAction={onAction} onReplay={onReplay} onDismiss={onDismiss} />
          </div>
        </MobileBottomSheet>
      </div>
    );
  }

  return (
    <div
      className={`rora-checklist is-floating is-${viewport}`}
      data-open={open ? "true" : "false"}
      style={{ "--rora-checklist-bottom": `${dockClearance}px` }}
    >
      {open ? (
        <section ref={panelRef} className="rora-checklist-panel" aria-labelledby={titleId}>
          <header className="rora-checklist-head">
            <ProgressRing done={summary.doneCount} total={summary.total} size={30} />
            <div className="rora-checklist-head__copy">
              <h2 id={titleId}>{title}</h2>
              <p>{summary.doneCount} of {summary.total} done</p>
            </div>
            <button
              type="button"
              className="rora-checklist-collapse"
              onClick={() => onOpenChange(false)}
              aria-label="Minimise your first steps"
              title="Minimise"
            >
              <ChevronDown size={18} />
            </button>
          </header>
          <ChecklistBody summary={summary} onAction={onAction} onReplay={onReplay} onDismiss={onDismiss} />
        </section>
      ) : pill}
    </div>
  );
}
