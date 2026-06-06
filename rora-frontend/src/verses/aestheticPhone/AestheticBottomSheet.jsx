import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

function cx(...parts) {
  return parts.filter(Boolean).join(" ");
}

/**
 * Shared bottom sheet for the Aesthetic phone verse — the single primitive every
 * bottom-opening overlay in this verse should use (board menus, composer sheets,
 * chat sheets, post comments/actions, settings confirms…). It enforces the
 * unified contract:
 *
 *  - Anchored to the true bottom edge, full width, rounded top.
 *  - Real modal: a full-cover scrim portaled to the runtime root, plus a scroll
 *    lock on the `.av-phone-content` scroller (and document body), so the page
 *    behind cannot scroll or be interacted with.
 *  - Height grows with content up to ~85dvh, then the body region scrolls
 *    internally. Short sheets stay short.
 *  - Swipe-down-to-close from the grip; tap-scrim and Esc also close.
 *  - Portaled to `.rora-verse-runtime` so `position: fixed` resolves against the
 *    viewport instead of being trapped by the `contain: paint` content pane.
 *
 * Skin stays the verse's own (bone/serif via --av tokens); only geometry +
 * behavior are shared. Pass `cardClassName` for per-sheet skin tweaks.
 *
 * Two body modes:
 *  - default: `children` render inside a scrolling `.av-sheet__body` region.
 *  - `bodyScroll={false}`: `children` render directly in the card and manage
 *    their own internal layout/scroll (used by sheets that already have a
 *    pinned header + inner scroller + pinned composer).
 */
export default function AestheticBottomSheet({
  open = false,
  onClose,
  ariaLabel,
  role = "dialog",
  dataRole,
  cardClassName = "",
  bodyClassName = "",
  bodyScroll = true,
  header = null,
  footer = null,
  children,
}) {
  const dragRef = useRef(null);
  const [dragY, setDragY] = useState(0);
  const [mountNode, setMountNode] = useState(null);

  // Resolve the portal target (uncontained runtime root) once the sheet opens.
  useEffect(() => {
    if (!open || typeof document === "undefined") {
      setMountNode(null);
      return undefined;
    }
    const node =
      document.querySelector(".rora-verse-runtime.is-phone") ||
      document.querySelector(".rora-verse-runtime") ||
      document.body;
    setMountNode(node || null);
    return undefined;
  }, [open]);

  // Scroll lock: flag the runtime root so the content pane + body stop scrolling
  // behind the sheet (the full-cover scrim already blocks taps; this kills any
  // momentum scroll already in flight).
  useEffect(() => {
    if (!open || typeof document === "undefined") return undefined;
    const root =
      document.querySelector(".rora-verse-runtime.is-phone") ||
      document.querySelector(".rora-verse-runtime");
    const body = document.body;
    const prevBodyOverflow = body?.style.overflow;
    if (root) root.setAttribute("data-av-sheet-open", "true");
    if (body) body.style.overflow = "hidden";
    return () => {
      if (root) root.removeAttribute("data-av-sheet-open");
      if (body) body.style.overflow = prevBodyOverflow || "";
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, open]);

  // Swipe-down-to-close, captured on the grip so it never fights body scroll.
  const handleGripDown = useCallback((event) => {
    dragRef.current = { startY: event.clientY, time: Date.now() };
    try { event.currentTarget.setPointerCapture?.(event.pointerId); } catch { /* best effort */ }
  }, []);
  const handleGripMove = useCallback((event) => {
    const start = dragRef.current;
    if (!start) return;
    const dy = event.clientY - start.startY;
    setDragY(dy > 0 ? dy : 0);
  }, []);
  const handleGripEnd = useCallback((event) => {
    const start = dragRef.current;
    dragRef.current = null;
    if (!start) return;
    const dy = event.clientY - start.startY;
    const velocity = dy / Math.max(1, Date.now() - start.time);
    if (dy > 90 || velocity > 0.55) onClose?.();
    else setDragY(0);
  }, [onClose]);

  if (!open || !mountNode) return null;

  const cardStyle = dragY > 0
    ? { transform: `translateY(${dragY}px)`, transition: "none" }
    : undefined;

  const sheet = (
    <div
      className="av-sheet"
      data-role={dataRole || "sheet"}
      role={role}
      aria-modal="true"
      aria-label={ariaLabel}
    >
      <button
        type="button"
        className="av-sheet__backdrop"
        aria-label={`Close ${ariaLabel || "sheet"}`}
        data-role="sheet-backdrop"
        onClick={onClose}
      />
      <div
        className={cx("av-sheet__card", cardClassName)}
        data-dragging={dragY > 0 ? "true" : "false"}
        style={cardStyle}
      >
        <div
          className="av-sheet__grip"
          data-role="sheet-grip"
          aria-hidden="true"
          onPointerDown={handleGripDown}
          onPointerMove={handleGripMove}
          onPointerUp={handleGripEnd}
          onPointerCancel={handleGripEnd}
        >
          <span />
        </div>
        {header}
        {bodyScroll ? (
          <div className={cx("av-sheet__body", bodyClassName)}>{children}</div>
        ) : (
          children
        )}
        {footer}
      </div>
    </div>
  );

  return createPortal(sheet, mountNode);
}
