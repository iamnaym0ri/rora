import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import useBodyScrollLock from "./useBodyScrollLock.js";
import { registerNativeDismiss } from "../../platform/backStack.js";
import { exitMs, prefersReducedMotion } from "../../platform/motionPreference.js";
import useModalFocus from "./useModalFocus.js";
import useSheetHandle from "./useSheetHandle.js";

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
  const rendered = phase !== "closed";
  useEffect(() => {
    if (!rendered) return undefined;
    return registerNativeDismiss(() => { if (dismissibleRef.current) requestCloseRef.current?.(); });
  }, [rendered]);

  // Every sheet is a real dialog: focus moves in when it opens, Tab stays
  // inside, Escape asks it to close, the page behind is inert, and focus
  // returns to whatever opened it once it has gone.
  const requestCloseRef = useRef(null);
  useModalFocus({
    active: phase !== "closed",
    containerRef: sectionRef,
    onEscape: () => { if (dismissibleRef.current) requestCloseRef.current?.(); },
  });

  // Guarantee the modal contract for every sheet: while open, the page behind
  // is scroll-locked so you can't scroll/interact out of the overlay. Called
  // unconditionally (before the early return) to satisfy the rules of hooks.
  useBodyScrollLock(phase !== "closed");

  useEffect(() => {
    if (open) {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
      phaseRef.current = "open";
      setPhase("open");
      if (sectionRef.current) {
        sectionRef.current.style.transform = "";
        sectionRef.current.style.transition = "";
        sectionRef.current.style.animation = "";
      }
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

  const handleProps = useSheetHandle({
    surfaceRef: sectionRef,
    enabled: phase === "open" && canSwipe,
    direction: placement === "top" ? "up" : "down",
    onDismiss: () => {
      if (canExpand && expanded) {
        sectionRef.current.style.transform = "";
        onExpandedChange?.(false);
      } else if (dismissible && swipeToClose) requestCloseRef.current?.();
      else if (sectionRef.current) sectionRef.current.style.transform = "";
    },
    onExpand: canExpand && !expanded ? () => onExpandedChange?.(true) : null,
  });

  if (phase === "closed") return null;

  const requestClose = () => {
    if (!dismissible || phaseRef.current !== "open") return;
    phaseRef.current = "closing";
    setPhase("closing");
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      phaseRef.current = "closed";
      setPhase("closed");
      closeTimerRef.current = null;
      closeRef.current?.();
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
        <button type="button" className="main-mobile-sheet-handle" aria-label="Close overlay" {...handleProps}><span aria-hidden="true" /></button>
        <header className="main-mobile-sheet-header">
          <div>
            {kicker ? <p className="main-mobile-sheet-kicker">{kicker}</p> : null}
            {title ? <h2 id={labelledBy} className={titleClassName || undefined} style={titleStyle}>{title}</h2> : null}
          </div>
          {hideClose ? null : (
            <button
              type="button"
              className="main-mobile-icon-btn main-subtle-close"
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
