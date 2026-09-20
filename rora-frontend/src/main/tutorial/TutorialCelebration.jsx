import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { readLayoutViewport, toLayoutRect } from "../../displayScale/displayScale.js";
import TutorialArt from "./TutorialArt.jsx";
import { burstFrom, grandFinale } from "./tutorialConfetti.js";
import { FIRST_STEPS_FINALE } from "./tutorialTasks.js";

// A first step done is an accomplishment, and gets treated like one: Rora's
// confetti, a card that says what the person just did, and the next thing
// worth doing, one tap away. When the last step falls the list takes one
// larger bow and is never seen again.
//
// Rendered on <body>, above every sheet and modal: a step is often finished
// inside one (the invite sheet, the profile editor), and a congratulation
// hidden under the thing that earned it is no congratulation. Only the card
// itself takes clicks.

// Long enough to read and reach for the next step; hovering or focusing the
// card holds it.
const TOAST_MS = 11000;

function useDockClearance() {
  const [bottom, setBottom] = useState(24);
  useLayoutEffect(() => {
    const measure = () => {
      const dock = document.querySelector(".main-shell-root .main-bottom-dock-inner");
      if (!dock || dock.getClientRects().length === 0) {
        setBottom(24);
        return;
      }
      const rect = toLayoutRect(dock.getBoundingClientRect());
      setBottom(Math.max(24, Math.round(readLayoutViewport().height - rect.top + 14)));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  return bottom;
}

function TaskCelebration({ task, summary, nextTask, viewport, onNext, onClose }) {
  const layerRef = useRef(null);
  const cardRef = useRef(null);
  const bottom = useDockClearance();
  const [held, setHeld] = useState(false);

  // The burst rises from the card's top edge, once, as it arrives — behind
  // the card, so the words stay readable while the pieces fall.
  useEffect(() => {
    const node = cardRef.current;
    if (!node) return undefined;
    const rect = toLayoutRect(node.getBoundingClientRect());
    return burstFrom(
      { x: rect.left + rect.width / 2, y: rect.top + 6 },
      { layer: layerRef.current, under: node },
    );
  }, [task.key]);

  useEffect(() => {
    if (held) return undefined;
    const timer = window.setTimeout(onClose, TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [held, onClose, task.key]);

  return (
    <div ref={layerRef} className={`rora-celebration is-${viewport}`} data-celebration="task" data-task={task.key}>
      <section
        ref={cardRef}
        className="rora-celebration-card"
        style={{ "--rora-celebration-bottom": `${bottom}px` }}
        role="status"
        aria-live="polite"
        onPointerEnter={() => setHeld(true)}
        onPointerLeave={() => setHeld(false)}
        onFocus={() => setHeld(true)}
        onBlur={() => setHeld(false)}
      >
        <header className="rora-celebration-card__head">
          <p className="rora-celebration-card__kicker">
            <span>First step done</span>
            <span className="rora-celebration-card__count">{summary.doneCount} of {summary.total}</span>
          </p>
          <button type="button" className="rora-celebration-card__close" onClick={onClose} aria-label="Close" title="Close">
            <X size={15} strokeWidth={1.75} />
          </button>
        </header>
        <h2 className="rora-celebration-card__title">{task.doneTitle}</h2>
        <p className="rora-celebration-card__body">{task.doneBody}</p>
        {nextTask ? (
          <footer className="rora-celebration-card__next">
            <p>
              <span>Up next</span>
              {nextTask.title}
            </p>
            <button type="button" className="rora-celebration-btn is-primary" onClick={() => onNext(nextTask)}>
              {nextTask.actionLabel}
            </button>
          </footer>
        ) : null}
      </section>
    </div>
  );
}

function FinalCelebration({ summary, viewport, onClose }) {
  const layerRef = useRef(null);
  const cardRef = useRef(null);

  // Over the dimmed page, under the card: a crown from the card's top edge.
  useEffect(() => {
    const node = cardRef.current;
    const rect = node ? toLayoutRect(node.getBoundingClientRect()) : null;
    return grandFinale(readLayoutViewport(), {
      crown: rect ? { x: rect.left + rect.width / 2, y: rect.top } : null,
      layer: layerRef.current,
      under: node,
    });
  }, []);

  // The dialog itself takes focus (announced, never ringed, like the tour's
  // card); Enter or Escape closes it, Tab reaches its one button.
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => cardRef.current?.focus({ preventScroll: true }));
    const onKey = (event) => {
      const closes = event.key === "Escape" || (event.key === "Enter" && document.activeElement === cardRef.current);
      if (!closes) return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [onClose]);

  return (
    <div ref={layerRef} className={`rora-celebration is-${viewport} is-final`} data-celebration="final">
      <div className="rora-celebration__scrim" aria-hidden="true" />
      <section
        ref={cardRef}
        className="rora-celebration-card is-final"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rora-celebration-final-title"
        aria-describedby="rora-celebration-final-body"
        tabIndex={-1}
      >
        <TutorialArt name="logo" />
        <p className="rora-celebration-card__kicker is-centered">
          <span>First steps</span>
          <span className="rora-celebration-card__count">{summary.total} of {summary.total}</span>
        </p>
        <h2 id="rora-celebration-final-title" className="rora-celebration-card__title">{FIRST_STEPS_FINALE.title}</h2>
        <p id="rora-celebration-final-body" className="rora-celebration-card__body">{FIRST_STEPS_FINALE.body}</p>
        <button type="button" className="rora-celebration-btn is-solid" onClick={onClose}>
          {FIRST_STEPS_FINALE.actionLabel}
        </button>
      </section>
    </div>
  );
}

export default function TutorialCelebration({ celebration, task, summary, nextTask, viewport, onNext, onClose }) {
  if (!celebration || typeof document === "undefined") return null;
  const content = celebration.kind === "final"
    ? <FinalCelebration summary={summary} viewport={viewport} onClose={onClose} />
    : task
      ? <TaskCelebration task={task} summary={summary} nextTask={nextTask} viewport={viewport} onNext={onNext} onClose={onClose} />
      : null;
  return content ? createPortal(content, document.body) : null;
}
