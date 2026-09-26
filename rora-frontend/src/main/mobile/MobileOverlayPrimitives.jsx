import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import useBodyScrollLock from "./useBodyScrollLock.js";
import { registerNativeDismiss } from "../../platform/backStack.js";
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
  // Every bottom sheet shares the same native-feeling dismissal contract.
  // Drag is captured on the handle + header (never the scrollable body), so
  // content remains independently scrollable.
  const dragRef = useRef(null);
  const closeTimerRef = useRef(null);
  const sectionRef = useRef(null);
  const phaseRef = useRef(open ? "open" : "closed");
  const [phase, setPhase] = useState(open ? "open" : "closed");
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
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
      setDragY(0);
      setDragging(false);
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
    }, SHEET_EXIT_MS);
  }, [open]);

  useEffect(() => () => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
  }, []);

  if (phase === "closed") return null;

  const requestClose = () => {
    if (!dismissible || phaseRef.current !== "open") return;
    dragRef.current = null;
    setDragging(false);
    setDragY(0);
    phaseRef.current = "closing";
    setPhase("closing");
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      phaseRef.current = "closed";
      setPhase("closed");
      closeTimerRef.current = null;
      onClose?.();
    }, SHEET_EXIT_MS);
  };
  requestCloseRef.current = requestClose;

  const startDrag = (clientY) => {
    if (!canSwipe || phaseRef.current !== "open") return;
    dragRef.current = {
      startY: clientY,
      lastY: clientY,
      startedAt: performance.now(),
      lastAt: performance.now(),
    };
    setDragging(true);
  };
  const moveDrag = (clientY) => {
    if (!canSwipe || phaseRef.current !== "open" || !dragRef.current) return;
    dragRef.current.lastY = clientY;
    dragRef.current.lastAt = performance.now();
    const delta = clientY - dragRef.current.startY;
    const dismissDistance = placement === "top" ? -delta : delta;
    // Follow the dismissal direction; movement toward the anchored edge gets
    // a restrained rubber-band response instead.
    setDragY(dismissDistance > 0 ? delta : delta * 0.16);
  };
  const endDrag = () => {
    if (!canSwipe || phaseRef.current !== "open" || !dragRef.current) return;
    const delta = dragRef.current.lastY - dragRef.current.startY;
    const elapsed = Math.max(1, dragRef.current.lastAt - dragRef.current.startedAt);
    const dismissDistance = placement === "top" ? -delta : delta;
    const velocity = dismissDistance / elapsed;
    const expandDistance = placement === "bottom" ? -delta : 0;
    const expandVelocity = expandDistance / elapsed;
    dragRef.current = null;
    setDragging(false);
    if (canExpand && !expanded && (expandDistance > 72 || (expandDistance > 24 && expandVelocity > 0.5))) {
      setDragY(0);
      onExpandedChange?.(true);
      return;
    }
    // A lighter drag or deliberate short flick closes the sheet; tiny movements
    // still spring back, and scrolling the body never enters this gesture.
    if (dismissible && swipeToClose && (dismissDistance > 72 || (dismissDistance > 24 && velocity > 0.5))) {
      requestClose();
      return;
    }
    setDragY(0);
  };

  const grabHandlers = canSwipe
    ? {
        onTouchStart: (event) => startDrag(event.touches[0]?.clientY ?? 0),
        onTouchMove: (event) => moveDrag(event.touches[0]?.clientY ?? 0),
        onTouchEnd: endDrag,
        onTouchCancel: () => {
          dragRef.current = null;
          setDragging(false);
          setDragY(0);
        },
      }
    : {};

  const sheetStyle = phase === "closing"
    ? {
        transform: placement === "top"
          ? "translateY(calc(-100% - 32px))"
          : "translateY(calc(100% + 32px))",
      }
    : canSwipe && (dragY || dragging)
      ? { transform: `translateY(${dragY}px)`, transition: dragging ? "none" : undefined }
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
        <span className="main-mobile-sheet-handle" aria-hidden="true" {...grabHandlers} />
        <header className="main-mobile-sheet-header" {...grabHandlers}>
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
