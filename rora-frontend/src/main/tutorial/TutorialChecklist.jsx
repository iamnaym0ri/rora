import { useEffect, useId, useRef } from "react";
import { Check, ChevronDown, Lock, RotateCcw } from "lucide-react";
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
  phone = false,
  onOpenChange,
  onAction,
  onReplay,
  onDismiss,
}) {
  const titleId = useId();
  const panelRef = useRef(null);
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
    <div className="rora-checklist is-floating" data-open={open ? "true" : "false"}>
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
