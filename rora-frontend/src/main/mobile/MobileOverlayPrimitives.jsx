import { useRef, useState } from "react";
import { X } from "lucide-react";

function cx(...parts) {
  return parts.filter(Boolean).join(" ");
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
  kicker = "",
  onClose,
  children,
  footer = null,
  labelledBy = "main-mobile-sheet-title",
  placement = "bottom",
  swipeToClose = false,
}) {
  // Opt-in swipe-down-to-close. Drag is captured on the handle + header (never
  // the scrollable body), so dragging only happens from the grab zone like a
  // native sheet. Existing sheets that don't pass `swipeToClose` are untouched.
  const dragRef = useRef(null);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const canSwipe = swipeToClose && placement === "bottom";

  if (!open) return null;

  const startDrag = (clientY) => {
    if (!canSwipe) return;
    dragRef.current = { startY: clientY, lastY: clientY };
    setDragging(true);
  };
  const moveDrag = (clientY) => {
    if (!canSwipe || !dragRef.current) return;
    dragRef.current.lastY = clientY;
    const delta = clientY - dragRef.current.startY;
    // Downward drag follows the finger; upward drag resists (rubber-band).
    setDragY(delta > 0 ? delta : delta * 0.16);
  };
  const endDrag = () => {
    if (!canSwipe || !dragRef.current) return;
    const delta = dragRef.current.lastY - dragRef.current.startY;
    dragRef.current = null;
    setDragging(false);
    setDragY(0);
    if (delta > 96) onClose?.();
  };

  const grabHandlers = canSwipe
    ? {
        onTouchStart: (event) => startDrag(event.touches[0]?.clientY ?? 0),
        onTouchMove: (event) => moveDrag(event.touches[0]?.clientY ?? 0),
        onTouchEnd: endDrag,
        onTouchCancel: endDrag,
      }
    : {};

  const sheetStyle = canSwipe && (dragY || dragging)
    ? { transform: `translateY(${dragY}px)`, transition: dragging ? "none" : undefined }
    : undefined;

  return (
    <div className={cx("main-mobile-sheet-layer", placement && `is-${placement}`)} role="presentation">
      <button
        type="button"
        className="main-mobile-scrim"
        aria-label="Close overlay"
        onClick={onClose}
      />
      <section
        className={cx("main-mobile-sheet", placement && `is-${placement}`, canSwipe && "is-swipeable")}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? labelledBy : undefined}
        style={sheetStyle}
      >
        <span className="main-mobile-sheet-handle" aria-hidden="true" {...grabHandlers} />
        <header className="main-mobile-sheet-header" {...grabHandlers}>
          <div>
            {kicker ? <p className="main-mobile-sheet-kicker">{kicker}</p> : null}
            {title ? <h2 id={labelledBy}>{title}</h2> : null}
          </div>
          <button
            type="button"
            className="main-mobile-icon-btn"
            aria-label="Close"
            onClick={onClose}
          >
            <X size={17} />
          </button>
        </header>
        <div className="main-mobile-sheet-body">
          {children}
        </div>
        {footer ? <footer className="main-mobile-sheet-footer">{footer}</footer> : null}
      </section>
    </div>
  );
}

export function MobileDrawer({
  open = false,
  title = "",
  side = "right",
  onClose,
  children,
}) {
  if (!open) return null;

  return (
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
    </div>
  );
}

export function MobileActionSheet({
  open = false,
  title = "",
  actions = [],
  onClose,
  swipeToClose = false,
}) {
  if (!open) return null;

  return (
    <MobileBottomSheet open={open} title={title} onClose={onClose} swipeToClose={swipeToClose} labelledBy="main-mobile-action-sheet-title">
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
