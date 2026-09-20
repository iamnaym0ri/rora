import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronDown, Lock } from "lucide-react";
import { readLayoutViewport, toLayoutRect } from "../../displayScale/displayScale.js";
import { MobileBottomSheet } from "../mobile/MobileOverlayPrimitives.jsx";
import { clampButtonPosition, dockedPosition, panelAnchor, positionFromPoint } from "./tutorialFloat.js";

// The first steps, handed over when the tour ends. Every row's done-state is
// observed by the server (backend contracts/onboarding.js), so a row ticks
// itself when the person does the thing — here, inside a Verse, or anywhere
// else — and never because a button was pressed.
//
// Closed, the list is a round button that floats over the page: it starts in
// the bottom-left corner and goes wherever it is dragged (and stays there, on
// this device). It never simply goes away: it leaves when every step is done
// (after one last celebration), or when the person switches it off in
// Settings. On a phone the same button opens the platform's bottom sheet.

const BUTTON_SIZE = { desktop: 56, tablet: 56, phone: 48 };
// The open list's design size (tutorial.css keeps the same width).
const PANEL = { width: 360, height: 760 };
// Closer than this and a press is a tap, not the start of a drag.
const DRAG_THRESHOLD = 5;
const POSITION_KEY_PREFIX = "rora.firstSteps.button.";

function readStoredPosition(userId) {
  try {
    const raw = globalThis.localStorage?.getItem(`${POSITION_KEY_PREFIX}${userId}`);
    const value = raw ? JSON.parse(raw) : null;
    const valid = value
      && (value.h === "left" || value.h === "right")
      && (value.v === "top" || value.v === "bottom")
      && Number.isFinite(value.dx)
      && Number.isFinite(value.dy);
    return valid ? value : null;
  } catch {
    return null;
  }
}

function storePosition(userId, position) {
  try {
    globalThis.localStorage?.setItem(`${POSITION_KEY_PREFIX}${userId}`, JSON.stringify(position));
  } catch { /* private mode: the button simply starts from its corner next time */ }
}

/** The shell chrome the button starts clear of, and may not be dropped under. */
function readChrome() {
  const box = (selector) => {
    const node = document.querySelector(selector);
    return node && node.getClientRects().length > 0 ? toLayoutRect(node.getBoundingClientRect()) : null;
  };
  return {
    viewport: readLayoutViewport(),
    dock: box(".main-shell-root .main-bottom-dock-inner"),
    // Only the phone's top bar is a fixed band across the screen.
    topbar: box(".main-shell-root.is-phone .main-mobile-topbar"),
  };
}

function layoutPoint(event) {
  const point = toLayoutRect({ left: event.clientX, top: event.clientY, width: 0, height: 0 });
  return { x: point.left, y: point.top };
}

/**
 * Where the button is, as an offset from the screen corner it is nearest to —
 * so it keeps its place when the window changes size — and the pointer
 * handlers that move it. A press that travels less than a few pixels is a tap.
 */
function useFloatingButton({ userId, viewport, onTap }) {
  const size = BUTTON_SIZE[viewport] || BUTTON_SIZE.desktop;
  const [position, setPosition] = useState(null);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef(null);
  const swallowClickRef = useRef(false);
  // A tablet keeps its drawer handles at the left edge; start beside them.
  const startInset = viewport === "tablet" ? 82 : viewport === "phone" ? 12 : 16;

  useLayoutEffect(() => {
    const sync = () => {
      const chrome = readChrome();
      const stored = readStoredPosition(userId);
      setPosition(stored
        ? clampButtonPosition(stored, { size, ...chrome })
        : dockedPosition({ size, inset: startInset, ...chrome }));
    };
    sync();
    window.addEventListener("resize", sync);
    // The dock settles its size after fonts and icons load.
    const late = window.setTimeout(sync, 600);
    return () => {
      window.clearTimeout(late);
      window.removeEventListener("resize", sync);
    };
  }, [size, startInset, userId]);

  const onPointerDown = useCallback((event) => {
    if (event.button !== undefined && event.button !== 0) return;
    const rect = toLayoutRect(event.currentTarget.getBoundingClientRect());
    const point = layoutPoint(event);
    dragRef.current = {
      pointerId: event.pointerId,
      start: point,
      grab: { x: point.x - rect.left, y: point.y - rect.top },
      moved: false,
    };
    swallowClickRef.current = false;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }, []);

  const onPointerMove = useCallback((event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const point = layoutPoint(event);
    if (!drag.moved && Math.hypot(point.x - drag.start.x, point.y - drag.start.y) < DRAG_THRESHOLD) return;
    drag.moved = true;
    setDragging(true);
    const chrome = readChrome();
    setPosition(clampButtonPosition(
      positionFromPoint({ left: point.x - drag.grab.x, top: point.y - drag.grab.y }, { size, viewport: chrome.viewport }),
      { size, ...chrome },
    ));
  }, [size]);

  const endDrag = useCallback((event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    if (!drag.moved) return;
    // The click that follows is the drag letting go, not a tap.
    swallowClickRef.current = true;
    setDragging(false);
    setPosition((current) => {
      if (current) storePosition(userId, current);
      return current;
    });
  }, [userId]);

  const onClick = useCallback(() => {
    if (swallowClickRef.current) {
      swallowClickRef.current = false;
      return;
    }
    onTap();
  }, [onTap]);

  // The open list keeps the corner, moved in only as far as it needs to fit.
  const panel = position ? panelAnchor(position, { ...readChrome(), ...PANEL }) : null;

  return {
    position,
    panel,
    dragging,
    size,
    handlers: { onPointerDown, onPointerMove, onPointerUp: endDrag, onPointerCancel: endDrag, onClick },
  };
}

function positionStyle(position) {
  if (!position) return { visibility: "hidden" };
  return {
    [position.h]: `${position.dx}px`,
    [position.v]: `${position.dy}px`,
    [position.h === "left" ? "right" : "left"]: "auto",
    [position.v === "top" ? "bottom" : "top"]: "auto",
  };
}

// The button's rim fills as steps get done.
function ProgressRim({ size, done, total }) {
  const stroke = 1.75;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = total > 0 ? done / total : 0;
  return (
    <svg className="rora-checklist-fab__rim" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle className="rora-checklist-fab__rim-track" cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke} />
      <circle
        className="rora-checklist-fab__rim-value"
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
        {item.done ? <Check size={12} strokeWidth={2.25} /> : item.blocked ? <Lock size={10} strokeWidth={2} /> : null}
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

function ChecklistBody({ summary, onAction, onReplay, onOpenSettings }) {
  return (
    <>
      <ol className="rora-checklist-tasks">
        {summary.items.map((item) => (
          <TaskRow key={item.key} item={item} onAction={onAction} />
        ))}
      </ol>
      <div className="rora-checklist-foot">
        <button type="button" className="rora-checklist-link" onClick={onReplay}>
          Replay the tour
        </button>
        <button type="button" className="rora-checklist-link is-quiet" onClick={onOpenSettings}>
          Turn off in Settings
        </button>
      </div>
    </>
  );
}

export default function TutorialChecklist({
  userId,
  summary,
  open,
  viewport = "desktop",
  onOpenChange,
  onAction,
  onReplay,
  onOpenSettings,
}) {
  const titleId = useId();
  const panelRef = useRef(null);
  const phone = viewport === "phone";
  const title = "Your first steps";
  const openList = useCallback(() => onOpenChange(true), [onOpenChange]);
  const float = useFloatingButton({ userId, viewport, onTap: openList });

  // Escape folds the panel back into its button.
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

  const anchorStyle = positionStyle(float.position);

  const button = (
    <div className="rora-checklist__float" style={anchorStyle}>
      <button
        type="button"
        className={`rora-checklist-fab${float.dragging ? " is-dragging" : ""}`}
        style={{ "--rora-fab-size": `${float.size}px` }}
        aria-expanded={open}
        aria-label={`${title}: ${summary.doneCount} of ${summary.total} done`}
        title={`${title} (drag to move)`}
        {...float.handlers}
      >
        <ProgressRim size={float.size} done={summary.doneCount} total={summary.total} />
        <span className="rora-checklist-fab__count">
          {summary.doneCount}<i>/</i>{summary.total}
        </span>
      </button>
    </div>
  );

  if (phone) {
    return (
      <div className="rora-checklist is-phone" data-open={open ? "true" : "false"}>
        {!open ? button : null}
        <MobileBottomSheet
          open={open}
          title={title}
          kicker={`${summary.doneCount} of ${summary.total} done`}
          className="rora-checklist-sheet"
          onClose={() => onOpenChange(false)}
        >
          <div className="rora-checklist">
            <ChecklistBody summary={summary} onAction={onAction} onReplay={onReplay} onOpenSettings={onOpenSettings} />
          </div>
        </MobileBottomSheet>
      </div>
    );
  }

  return (
    <div className={`rora-checklist is-floating is-${viewport}`} data-open={open ? "true" : "false"}>
      {!open ? button : (
        // The panel opens out of the corner the button sits in.
        <section
          ref={panelRef}
          className="rora-checklist-panel rora-checklist__float"
          style={{
            ...positionStyle(float.panel),
            "--rora-checklist-room": `${float.panel?.dy ?? 16}px`,
            "--rora-checklist-floor": `${float.panel?.floor ?? 16}px`,
            "--rora-checklist-side": `${float.panel?.dx ?? 16}px`,
          }}
          data-corner={float.panel ? `${float.panel.v}-${float.panel.h}` : undefined}
          aria-labelledby={titleId}
        >
          <header className="rora-checklist-head">
            <div className="rora-checklist-head__copy">
              <p>{summary.doneCount} of {summary.total} done</p>
              <h2 id={titleId}>{title}</h2>
            </div>
            <button
              type="button"
              className="rora-checklist-collapse"
              onClick={() => onOpenChange(false)}
              aria-label="Minimise your first steps"
              title="Minimise"
            >
              <ChevronDown size={16} strokeWidth={1.75} />
            </button>
          </header>
          <ChecklistBody summary={summary} onAction={onAction} onReplay={onReplay} onOpenSettings={onOpenSettings} />
        </section>
      )}
    </div>
  );
}
