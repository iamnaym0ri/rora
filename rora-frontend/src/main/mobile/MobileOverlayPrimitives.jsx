import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import useBodyScrollLock from "./useBodyScrollLock.js";
import { registerNativeDismiss } from "../../platform/backStack.js";
import { exitMs, prefersReducedMotion } from "../../platform/motionPreference.js";
import useModalFocus from "./useModalFocus.js";

const SHEET_EXIT_MS = 260;

function cx(...parts) {
  return parts.filter(Boolean).join(" ");
}

function renderInMobileOverlayRoot(content) {
  if (typeof document === "undefined") return content;

  // Main sections are paint-contained for phone view transitions. Rendering a
  // fixed/absolute sheet inside a section therefore clips it to the padded
  // stage and traps its z-index below section chrome. Mount shared overlays at
  // the uncontained shell root so their inset resolves to the full viewport.
  const mountNode = document.querySelector(".main-shell-root.is-phone");
  return mountNode ? createPortal(content, mountNode) : content;
}

// The same, for an overlay a section renders inline, like a Feed post's
// comments: mounted at the shell root once that is in the document, so it is
// there from before it first opens. Off (`enabled` false) it renders in place.
export function MobileOverlayLayer({ enabled = true, children }) {
  const [mountNode, setMountNode] = useState(null);
  useEffect(() => {
    setMountNode(enabled && typeof document !== "undefined" ? document.querySelector(".main-shell-root.is-phone") : null);
  }, [enabled]);
  return mountNode ? createPortal(children, mountNode) : children;
}

export function MobileOverlayStack({ active = false, children }) {
  return (
    <div
      className={cx("main-mobile-overlay-stack", active && "is-open")}
      data-mobile-overlay-stack="true"
      data-open={active ? "true" : "false"}
      aria-hidden={active ? "false" : "true"}
    >
      {children}
    </div>
  );
}

export function MobileBottomSheet({
  open = false,
  className = "",
  title = "",
  titleClassName = "",
  titleStyle,
  kicker = "",
  onClose,
  children,
  footer = null,
  labelledBy = "main-mobile-sheet-title",
  placement = "bottom",
  swipeToClose = true,
  dismissible = true,
  hideClose = false,
  expandable = false,
  expanded = false,
  onExpandedChange,
}) {
  // Every sheet shares one native-feeling dismissal contract: drag it toward
  // the edge it came from to close it. The drag can start anywhere on the
  // sheet (owner: every half overlay swipes away); from the scrolling body it
  // starts only once the body is scrolled to that edge, so content still
  // scrolls normally. An expanded sheet collapses first.
  const gestureRef = useRef(null);
  const closeTimerRef = useRef(null);
  const sectionRef = useRef(null);
  const phaseRef = useRef(open ? "open" : "closed");
  const [phase, setPhase] = useState(open ? "open" : "closed");
  const canExpand = expandable && placement === "bottom";
  const canSwipe = (dismissible && swipeToClose) || canExpand;

  // The latest close handler, read at dismiss time. Registering once per open
  // keeps this sheet's place on the native back stack: re-registering on every
  // render would lift it above layers that opened after it.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const dismissibleRef = useRef(dismissible);
  dismissibleRef.current = dismissible;
  useEffect(() => {
    if (!open) return undefined;
    return registerNativeDismiss(() => { if (dismissibleRef.current) closeRef.current?.(); });
  }, [open]);

  // Every sheet is a real dialog: focus moves in when it opens, Tab stays
  // inside, Escape asks it to close, the page behind is inert, and focus
  // returns to whatever opened it once it has gone.
  const requestCloseRef = useRef(null);
  useModalFocus({
    active: phase === "open",
    containerRef: sectionRef,
    onEscape: () => { if (dismissibleRef.current) requestCloseRef.current?.(); },
  });

  // Guarantee the modal contract for every sheet: while open, the page behind
  // is scroll-locked so you can't scroll/interact out of the overlay. Called
  // unconditionally (before the early return) to satisfy the rules of hooks.
  useBodyScrollLock(open);

  useEffect(() => {
    if (open) {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
      phaseRef.current = "open";
      setPhase("open");
      gestureRef.current = null;
      return;
    }

    // Preserve the mounted sheet briefly when its controlled state is closed
    // externally (route changes, action selection, Escape) so it still gets the
    // same directional exit animation as the X, scrim, and swipe paths.
    if (phaseRef.current !== "open") return;
    phaseRef.current = "closing";
    setPhase("closing");
    closeTimerRef.current = window.setTimeout(() => {
      phaseRef.current = "closed";
      setPhase("closed");
      closeTimerRef.current = null;
    }, exitMs(SHEET_EXIT_MS));
  }, [open]);

  useEffect(() => () => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
  }, []);

  // The gesture reads the latest props through this, so its listeners attach
  // once per open.
  const latestRef = useRef(null);
  latestRef.current = { canSwipe, canExpand, expanded, dismissible, swipeToClose, placement, onExpandedChange };

  // Native listeners: React's touch listeners are passive, and once a drag has
  // begun it must stop the page and the body from scrolling under the finger.
  // The sheet follows the finger by writing its transform directly, without a
  // render per frame.
  const sheetOpen = phase === "open";
  useEffect(() => {
    const section = sectionRef.current;
    if (!section || !sheetOpen) return undefined;
    const IGNORE = 'input, textarea, select, [contenteditable="true"], [data-sheet-drag-ignore]';
    const settle = () => { section.style.transition = ""; section.style.transform = ""; };
    const start = (event) => {
      gestureRef.current = null;
      const s = latestRef.current;
      if (!s.canSwipe || phaseRef.current !== "open" || event.touches.length !== 1) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest(IGNORE)) return;
      const touch = event.touches[0];
      gestureRef.current = {
        x: touch.clientX, y: touch.clientY, dy: 0, mode: null,
        body: target?.closest(".main-mobile-sheet-body") || null,
        samples: [[touch.clientY, event.timeStamp]],
      };
    };
    const move = (event) => {
      const g = gestureRef.current;
      const s = latestRef.current;
      if (!g || event.touches.length !== 1) return;
      const touch = event.touches[0];
      const dx = touch.clientX - g.x;
      const dy = touch.clientY - g.y;
      if (g.mode === null) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        // Sideways belongs to whatever is under the finger (a shelf, a carousel).
        if (Math.abs(dx) >= Math.abs(dy)) { gestureRef.current = null; return; }
        const towardEdge = s.placement === "top" ? dy < 0 : dy > 0;
        if (g.body) {
          const b = g.body;
          const scrolls = b.scrollHeight > b.clientHeight + 1;
          const atEdge = !scrolls || (s.placement === "top"
            ? b.scrollTop + b.clientHeight >= b.scrollHeight - 1
            : b.scrollTop <= 0);
          if (!towardEdge || !atEdge) { gestureRef.current = null; return; }
          g.mode = "dismiss";
        } else {
          g.mode = towardEdge ? "dismiss" : s.canExpand && !s.expanded ? "expand" : "rubber";
        }
        if (g.mode === "dismiss" && !(s.dismissible && s.swipeToClose) && !(s.canExpand && s.expanded)) g.mode = "rubber";
        section.style.transition = "none";
      }
      if (event.cancelable) event.preventDefault();
      g.dy = dy;
      g.samples.push([touch.clientY, event.timeStamp]);
      if (g.samples.length > 5) g.samples.shift();
      const toward = s.placement === "top" ? -dy : dy;
      // Follow the finger toward the edge; against it, a restrained rubber band.
      section.style.transform = `translateY(${toward > 0 ? dy : dy * 0.16}px)`;
    };
    const end = () => {
      const g = gestureRef.current;
      gestureRef.current = null;
      const s = latestRef.current;
      if (!g || g.mode === null) return;
      const [first, last] = [g.samples[0], g.samples[g.samples.length - 1]];
      const velocity = (last[0] - first[0]) / Math.max(1, last[1] - first[1]);
      const toward = s.placement === "top" ? -g.dy : g.dy;
      const towardSpeed = s.placement === "top" ? -velocity : velocity;
      const flicked = toward > 72 || (toward > 24 && towardSpeed > 0.45);
      if (g.mode === "expand" && (-g.dy > 72 || (-g.dy > 24 && -velocity > 0.45))) {
        settle();
        s.onExpandedChange?.(true);
        return;
      }
      // An expanded sheet steps down to its normal height before it closes.
      if (g.mode === "dismiss" && flicked && s.canExpand && s.expanded) {
        settle();
        s.onExpandedChange?.(false);
        return;
      }
      if (g.mode === "dismiss" && flicked && s.dismissible && s.swipeToClose) {
        // Close from where the finger left it: the transform stays put and the
        // closing one takes over from it with the sheet's own transition.
        section.style.transition = "";
        requestCloseRef.current?.();
        return;
      }
      settle();
    };
    const cancel = () => { gestureRef.current = null; settle(); };
    section.addEventListener("touchstart", start, { passive: true });
    section.addEventListener("touchmove", move, { passive: false });
    section.addEventListener("touchend", end, { passive: true });
    section.addEventListener("touchcancel", cancel, { passive: true });
    return () => {
      section.removeEventListener("touchstart", start);
      section.removeEventListener("touchmove", move);
      section.removeEventListener("touchend", end);
      section.removeEventListener("touchcancel", cancel);
    };
  }, [sheetOpen]);

  if (phase === "closed") return null;

  const requestClose = () => {
    if (!dismissible || phaseRef.current !== "open") return;
    gestureRef.current = null;
    phaseRef.current = "closing";
    setPhase("closing");
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      phaseRef.current = "closed";
      setPhase("closed");
      closeTimerRef.current = null;
      onClose?.();
    }, exitMs(SHEET_EXIT_MS));
  };
  requestCloseRef.current = requestClose;

  // Leaving: back off the edge it came from, or, with motion reduced, a short
  // fade where it stands (from where a drag left it; motionPreference.js).
  const sheetStyle = phase === "closing"
    ? prefersReducedMotion()
      ? { opacity: 0 }
      : {
          transform: placement === "top"
            ? "translateY(calc(-100% - 32px))"
            : "translateY(calc(100% + 32px))",
        }
    : undefined;

  return renderInMobileOverlayRoot(
    <div className={cx("main-mobile-sheet-layer", placement && `is-${placement}`, phase === "closing" && "is-closing")} role="presentation">
      <button
        type="button"
        className="main-mobile-scrim"
        aria-label="Close overlay"
        disabled={!dismissible}
        onClick={requestClose}
      />
      <section
        ref={sectionRef}
        className={cx(
          "main-mobile-sheet",
          className,
          placement && `is-${placement}`,
          canSwipe && "is-swipeable",
          canExpand && "is-expandable",
          canExpand && expanded && "is-expanded",
          phase === "closing" && "is-closing",
        )}
        data-sheet-expanded={canExpand ? (expanded ? "true" : "false") : undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? labelledBy : undefined}
        tabIndex={-1}
        style={sheetStyle}
      >
        <span className="main-mobile-sheet-handle" aria-hidden="true" />
        <header className="main-mobile-sheet-header">
          <div>
            {kicker ? <p className="main-mobile-sheet-kicker">{kicker}</p> : null}
            {title ? <h2 id={labelledBy} className={titleClassName || undefined} style={titleStyle}>{title}</h2> : null}
          </div>
          {hideClose ? null : (
            <button
              type="button"
              className="main-mobile-icon-btn"
              aria-label="Close"
              disabled={!dismissible}
              onClick={requestClose}
            >
              <X size={17} />
            </button>
          )}
        </header>
        <div className="main-mobile-sheet-body">
          {children}
        </div>
        {footer ? <footer className="main-mobile-sheet-footer">{footer}</footer> : null}
      </section>
    </div>,
  );
}

export function MobileDrawer({
  open = false,
  title = "",
  side = "right",
  onClose,
  children,
}) {
  const asideRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useBodyScrollLock(open);
  useEffect(() => {
    if (!open) return undefined;
    return registerNativeDismiss(() => { closeRef.current?.(); });
  }, [open]);
  useModalFocus({
    active: open,
    containerRef: asideRef,
    onEscape: () => { closeRef.current?.(); },
  });

  if (!open) return null;

  return renderInMobileOverlayRoot(
    <div className="main-mobile-drawer-layer" role="presentation">
      <button
        type="button"
        className="main-mobile-scrim"
        aria-label="Close drawer"
        onClick={onClose}
      />
      <aside
        ref={asideRef}
        className={cx("main-mobile-drawer", side && `is-${side}`)}
        role="dialog"
        aria-modal="true"
        aria-label={title || "Mobile drawer"}
        tabIndex={-1}
      >
        <header className="main-mobile-drawer-header">
          {title ? <h2>{title}</h2> : <span aria-hidden="true" />}
          <button
            type="button"
            className="main-mobile-icon-btn"
            aria-label="Close drawer"
            onClick={onClose}
          >
            <X size={17} />
          </button>
        </header>
        <div className="main-mobile-drawer-body">{children}</div>
      </aside>
    </div>,
  );
}

export function MobileActionSheet({
  open = false,
  title = "",
  titleClassName = "",
  titleStyle,
  actions = [],
  onClose,
  swipeToClose = true,
  hideClose = false,
}) {
  return (
    <MobileBottomSheet
      open={open}
      title={title}
      titleClassName={titleClassName}
      titleStyle={titleStyle}
      onClose={onClose}
      swipeToClose={swipeToClose}
      hideClose={hideClose}
      labelledBy="main-mobile-action-sheet-title"
    >
      <div className="main-mobile-action-list">
        {actions.map((action) => (
          <button
            key={action.key || action.label}
            type="button"
            className={cx(
              "main-mobile-action-row",
              action.variant === "primary" && "is-primary",
              action.variant === "destructive" && "is-destructive",
            )}
            disabled={action.disabled}
            onClick={() => {
              action.onClick?.();
              if (action.closeOnSelect !== false) onClose?.();
            }}
          >
            {action.icon ? <span className="main-mobile-action-icon">{action.icon}</span> : null}
            <span>{action.label}</span>
          </button>
        ))}
        <button type="button" className="main-mobile-action-row is-cancel" onClick={onClose}>
          Cancel
        </button>
      </div>
    </MobileBottomSheet>
  );
}
