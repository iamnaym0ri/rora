import useDismissLayer from "../../../../platform/useDismissLayer.js";
/* eslint-disable react-hooks/exhaustive-deps -- restoreFocusRef is intentionally sampled at unmount so navigation can suppress trigger restoration. */
import { useEffect, useRef } from "react";
import { X } from "lucide-react";

const FOCUSABLE = [
  "button:not([disabled])",
  "[href]",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

export default function ShowcaseDialog({
  title,
  onClose,
  returnFocus = null,
  restoreFocusRef = null,
  className = "",
  // Compact navigation surfaces (the Promenade Rooms sheet, the Cabinet index)
  // are bottom sheets in the approved designs, not centred note modals. The
  // focus contract below is identical either way.
  sheet = false,
  children,
}) {
  const dialogRef = useRef(null);
  const returnFocusRef = useRef(returnFocus || (typeof document !== "undefined" ? document.activeElement : null));
  const onCloseRef = useRef(onClose);
  const returnFrameRef = useRef(null);
  onCloseRef.current = onClose;
  // Hardware back closes the dialog (or the sheet) before it can leave the wall.
  useDismissLayer(true, () => onCloseRef.current?.());

  useEffect(() => {
    // React development Strict Mode performs a setup→cleanup→setup probe. If
    // the first cleanup's return-focus frame is left armed it steals focus back
    // from the real dialog mount one frame later.
    if (returnFrameRef.current != null) window.cancelAnimationFrame(returnFrameRef.current);
    const returnTarget = returnFocusRef.current;
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    const scrim = dialog.parentElement;
    const isolated = [];
    const phone = Boolean(scrim?.closest('.sw-phone'));
    let branch = scrim;
    do {
      for (const node of branch?.parentElement?.children || []) {
        if (node === branch || node.hasAttribute('inert')) continue;
        isolated.push([node, node.getAttribute('aria-hidden')]);
        node.setAttribute('inert', '');
        node.setAttribute('aria-hidden', 'true');
      }
      branch = branch?.parentElement;
    } while (phone && branch?.parentElement && branch !== document.body);
    // Initial focus goes to the dialog's first MEANINGFUL control, not to the
    // header Close button that merely happens to come first in the DOM. An
    // explicit `[data-autofocus]` still wins; otherwise the first focusable
    // outside the header body is used, and Close remains the fallback.
    const candidates = [...dialog.querySelectorAll(FOCUSABLE)];
    const head = dialog.querySelector(".sw-note-head");
    const first = dialog.querySelector("[data-autofocus]")
      || candidates.find((node) => !head || !head.contains(node))
      || candidates[0]
      || dialog;
    first.focus({ preventScroll: phone });

    const onKeyDown = (event) => {
      if (dialog.closest("[inert]")) return;
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current?.();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = [...dialog.querySelectorAll(FOCUSABLE)]
        .filter((node) => node.getClientRects().length > 0);
      if (!focusable.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const firstNode = focusable[0];
      const lastNode = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === firstNode) {
        event.preventDefault();
        lastNode.focus();
      } else if (!event.shiftKey && document.activeElement === lastNode) {
        event.preventDefault();
        firstNode.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      for (const [node, ariaHidden] of isolated) {
        node.removeAttribute('inert');
        if (ariaHidden === null) node.removeAttribute('aria-hidden');
        else node.setAttribute('aria-hidden', ariaHidden);
      }
      if (restoreFocusRef?.current === false) return;
      returnFrameRef.current = window.requestAnimationFrame(() => {
        const active = document.activeElement;
        if (phone && active && active !== document.body && !dialog.contains(active)) return;
        if (returnTarget?.isConnected && typeof returnTarget.focus === "function") returnTarget.focus({ preventScroll: phone });
      });
    };
  }, []);

  return (
    <div className="sw-note-scrim" data-sheet={sheet ? "true" : undefined} onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose?.();
    }}>
      <div
        ref={dialogRef}
        className={`sw-note ${className}`.trim()}
        data-sheet={sheet ? "true" : undefined}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
      >
        <div className="sw-note-head">
          <span>{title}</span>
          <button type="button" className="sw-iconbtn" onClick={onClose} aria-label={`Close ${title}`}>
            <X size={15} strokeWidth={1.9} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
