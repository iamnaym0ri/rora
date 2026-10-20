import { exitMs } from '../../platform/motionPreference.js';
import useDismissLayer from "../../platform/useDismissLayer.js";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import useModalFocus from "../mobile/useModalFocus.js";
import { XI } from "../../assets/svg.jsx";
import useBodyScrollLock from "../mobile/useBodyScrollLock.js";
import { MobileOverlayLayer } from "../mobile/MobileOverlayPrimitives.jsx";
import useAnchoredSheetKeyboard from "../mobile/useAnchoredSheetKeyboard.js";

function SurfaceModal({
  open,
  animateClose = false,
  title,
  subtitle = "",
  onClose,
  footer = null,
  overlayClassName = "",
  cardClassName = "",
  bodyClassName = "",
  dismissOnOutside = true,
  children,
}) {
  const [present, setPresent] = useState(open);
  useEffect(() => {
    if (open) { setPresent(true); return; }
    if (!animateClose) { setPresent(false); return; }
    const timer = setTimeout(() => setPresent(false), exitMs(200));
    return () => clearTimeout(timer);
  }, [open, animateClose]);
  const visible = open || (animateClose && present);
  const closing = visible && !open;
  // Real-modal contract: lock the page behind the modal while it's open.
  useBodyScrollLock(visible);
  useDismissLayer(visible, closing ? undefined : onClose);
  // ...and the shared focus contract: focus moves in on open and back to the
  // opener on close, the page behind is inert, Escape closes.
  const cardRef = useRef(null);
  useAnchoredSheetKeyboard(cardRef, visible);
  const titleId = useId();
  useModalFocus({ active: visible, containerRef: cardRef, onEscape: () => onClose?.() });

  // Phone-only swipe-down-to-close. Drag is captured on the header grip zone so
  // it never fights the scrollable body. Harmless on desktop (a deliberate
  // downward drag past the threshold is required to close).
  const dragRef = useRef(null);
  const [dragY, setDragY] = useState(0);

  const handleDragStart = useCallback((event) => {
    if (event.target?.closest?.("button, a, input, textarea, select")) return;
    dragRef.current = { startY: event.clientY, time: Date.now() };
  }, []);
  const handleDragMove = useCallback((event) => {
    const start = dragRef.current;
    if (!start) return;
    const next = Math.max(0, event.clientY - start.startY);
    setDragY(Math.min(180, next));
  }, []);
  const handleDragEnd = useCallback(
    (event) => {
      const start = dragRef.current;
      dragRef.current = null;
      if (!start) return;
      const dy = Math.max(0, event.clientY - start.startY);
      const velocity = dy / Math.max(1, Date.now() - start.time);
      setDragY(0);
      if (dy > 90 || velocity > 0.55) onClose?.();
    },
    [onClose]
  );

  if (!visible) return null;

  return (
    <div
      className={`main-surface-modal-overlay${closing ? " is-closing" : ""}${overlayClassName ? ` ${overlayClassName}` : ""}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? titleId : undefined}
      onMouseDown={event => {
        if (closing || !dismissOnOutside || event.target !== event.currentTarget) return;
        if (/^\s*(delete|leave|block)\b/i.test(String(title || ""))) return;
        if ([...cardRef.current.querySelectorAll('textarea, input:not([type=checkbox]):not([type=radio])')]
          .some(field => field.value.trim())) return;
        onClose?.();
      }}
    >
      <div
        ref={cardRef}
        className={`main-surface-modal-card${cardClassName ? ` ${cardClassName}` : ""}`}
        data-dragging={dragY > 0 ? "true" : "false"}
        style={dragY > 0 ? { transform: `translate3d(0, ${dragY}px, 0)`, transition: "none" } : undefined}
        onMouseDown={(event) => event.stopPropagation()}
        onPointerMove={handleDragMove}
        onPointerUp={handleDragEnd}
        onPointerCancel={handleDragEnd}
      >
        <header
          className="main-surface-modal-head"
          onPointerDown={handleDragStart}
        >
          <div>
            <h3 id={titleId}>{title}</h3>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <button type="button" className="main-surface-modal-close" onClick={onClose} aria-label="Close modal">
            <XI size={16} />
          </button>
        </header>

        <div className={`main-surface-modal-body${bodyClassName ? ` ${bodyClassName}` : ""}`}>{children}</div>

        {footer ? <footer className="main-surface-modal-footer">{footer}</footer> : null}
      </div>
    </div>
  );
}

export default function MainSurfaceModal(props) {
  // Phone sheets must escape a section's paint/transform containment. Mount
  // the content before its focus and keyboard hooks bind to the final host.
  return <MobileOverlayLayer><SurfaceModal {...props} /></MobileOverlayLayer>;
}
