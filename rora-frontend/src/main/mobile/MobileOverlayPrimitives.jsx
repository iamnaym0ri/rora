import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import useBodyScrollLock from "./useBodyScrollLock.js";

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
  title = "",
  titleClassName = "",
  titleStyle,
  kicker = "",
  onClose,
  children,
  footer = null,
  labelledBy = "main-mobile-sheet-title",
  placement = "bottom",
  swipeToClose = false,
  hideClose = false,
}) {
  // Opt-in swipe-down-to-close. Drag is captured on the handle + header (never
  // the scrollable body), so dragging only happens from the grab zone like a
  // native sheet. Existing sheets that don't pass `swipeToClose` are untouched.
  const dragRef = useRef(null);
  const closeTimerRef = useRef(null);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [swipingClosed, setSwipingClosed] = useState(false);
  const canSwipe = swipeToClose && placement === "bottom";

  // Guarantee the modal contract for every sheet: while open, the page behind
  // is scroll-locked so you can't scroll/interact out of the overlay. Called
  // unconditionally (before the early return) to satisfy the rules of hooks.
  useBodyScrollLock(open);

  useEffect(() => () => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
  }, []);

  if (!open) return null;

  const startDrag = (clientY) => {
    if (!canSwipe || swipingClosed) return;
    dragRef.current = { startY: clientY, lastY: clientY };
    setDragging(true);
  };
  const moveDrag = (clientY) => {
    if (!canSwipe || swipingClosed || !dragRef.current) return;
    dragRef.current.lastY = clientY;
    const delta = clientY - dragRef.current.startY;
    // Downward drag follows the finger; upward drag resists (rubber-band).
    setDragY(delta > 0 ? delta : delta * 0.16);
  };
  const endDrag = () => {
    if (!canSwipe || swipingClosed || !dragRef.current) return;
    const delta = dragRef.current.lastY - dragRef.current.startY;
    dragRef.current = null;
    setDragging(false);
    if (delta > 96) {
      setSwipingClosed(true);
      closeTimerRef.current = window.setTimeout(() => onClose?.(), 180);
      return;
    }
    setDragY(0);
  };

  const grabHandlers = canSwipe
    ? {
        onTouchStart: (event) => startDrag(event.touches[0]?.clientY ?? 0),
        onTouchMove: (event) => moveDrag(event.touches[0]?.clientY ?? 0),
        onTouchEnd: endDrag,
        onTouchCancel: endDrag,
      }
    : {};

  const sheetStyle = canSwipe && swipingClosed
    ? { transform: "translateY(calc(100% + 32px))" }
    : canSwipe && (dragY || dragging)
      ? { transform: `translateY(${dragY}px)`, transition: dragging ? "none" : undefined }
    : undefined;

  return renderInMobileOverlayRoot(
    <div className={cx("main-mobile-sheet-layer", placement && `is-${placement}`, swipingClosed && "is-closing")} role="presentation">
      <button
        type="button"
        className="main-mobile-scrim"
        aria-label="Close overlay"
        onClick={onClose}
      />
      <section
        className={cx("main-mobile-sheet", placement && `is-${placement}`, canSwipe && "is-swipeable", swipingClosed && "is-closing")}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? labelledBy : undefined}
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
              onClick={onClose}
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
  useBodyScrollLock(open);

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
        className={cx("main-mobile-drawer", side && `is-${side}`)}
        role="dialog"
        aria-modal="true"
        aria-label={title || "Mobile drawer"}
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
  swipeToClose = false,
  hideClose = false,
}) {
  if (!open) return null;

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
