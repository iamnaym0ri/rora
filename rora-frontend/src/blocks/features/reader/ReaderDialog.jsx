import useDismissLayer from "../../../platform/useDismissLayer.js";
// Reader's one overlay contract.
//
// Every Reader overlay (discard guard, destructive confirmation, archive
// identity editor, text-note viewer) renders through this primitive so the
// dialog semantics are authored once instead of per-overlay:
//   - a real dialog/alertdialog role with an accessible name from its heading
//   - initial focus placed inside, on the element the overlay is *for*
//   - focus contained while open (Tab and Shift+Tab wrap)
//   - Escape closes when closing is safe
//   - the background is inert to assistive technology and to pointer input
//   - focus returns to the exact element that opened the overlay, or to the
//     nearest stable target when that element no longer exists
//
// It renders in place (not through a portal) because `.rd-note-scrim` is
// `position: fixed` and the Reader surface never establishes a containing
// block for fixed descendants.

import { useCallback, useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

const FOCUSABLE = [
  "a[href]", "button:not([disabled])", "input:not([disabled])",
  "select:not([disabled])", "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

function focusableWithin(root) {
  if (!root) return [];
  return Array.from(root.querySelectorAll(FOCUSABLE))
    .filter((node) => node.offsetParent !== null || node === document.activeElement);
}

export default function ReaderDialog({
  title,
  role = "dialog",
  onClose,
  closeDisabled = false,
  dismissible = true,
  initialFocusRef = null,
  describedById = null,
  children,
  className = "",
}) {
  const headingId = useId();
  const panelRef = useRef(null);
  // Captured during render, BEFORE any effect runs. Marking the archive inert
  // blurs whatever was focused inside it, so reading `document.activeElement`
  // from an effect would already have lost the trigger.
  const returnFocusRef = useRef(undefined);
  if (returnFocusRef.current === undefined) {
    returnFocusRef.current = typeof document !== "undefined" && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
  }

  const requestClose = useCallback(() => {
    if (closeDisabled || !dismissible) return;
    onClose?.();
  }, [closeDisabled, dismissible, onClose]);
  // A hardware back press closes this dialog before it can navigate the
  // archive away; a non-dismissible dialog swallows it, which is the point.
  useDismissLayer(true, requestClose);

  // Declared FIRST so its cleanup also runs first: the archive must stop being
  // inert before the next effect tries to return focus into it, otherwise the
  // trigger is still unfocusable when we reach for it.
  //
  // While open, everything outside the overlay is inert, so assistive
  // technology and pointer input cannot reach the archive behind the scrim.
  useEffect(() => {
    const scrim = panelRef.current?.closest('[data-reader-overlay="true"]');
    const surface = scrim?.parentElement;
    if (!surface) return undefined;
    // Only restore what this overlay itself silenced, so a stacked overlay can
    // never un-silence the archive for the overlay still underneath it.
    const silenced = [];
    const isolateFrame = Boolean(scrim.closest('.rd-ink, .rd-reader-phone, .rd-command-page'));
    let branch = scrim;
    do {
      for (const node of branch.parentElement?.children || []) {
        if (node === branch || node.hasAttribute('inert')) continue;
        silenced.push([node, node.getAttribute('aria-hidden')]);
        node.setAttribute('inert', '');
        node.setAttribute('aria-hidden', 'true');
      }
      branch = branch.parentElement;
    } while (isolateFrame && branch?.parentElement && branch !== document.body);
    return () => {
      for (const [node, ariaHidden] of silenced) {
        node.removeAttribute('inert');
        if (ariaHidden === null) node.removeAttribute('aria-hidden');
        else node.setAttribute('aria-hidden', ariaHidden);
      }
    }
  }, []);

  // Initial focus lands inside the overlay; on close it returns to the exact
  // trigger. A trigger that was legitimately removed (an archived work's own
  // button) falls back to the Reader main landmark.
  useEffect(() => {
    const panel = panelRef.current;
    const target = initialFocusRef?.current
      || panel?.querySelector("[data-reader-autofocus]")
      || focusableWithin(panel)[0]
      || panel;
    const frame = window.requestAnimationFrame(() => {
      if (target?.isConnected && typeof target.focus === "function") target.focus({ preventScroll: true });
    });
    return () => {
      window.cancelAnimationFrame(frame);
      const active = document.activeElement;
      if (active && active !== document.body && active !== target && !panel?.contains(active)) return;
      const trigger = returnFocusRef.current;
      if (trigger && document.contains(trigger) && typeof trigger.focus === "function") {
        trigger.focus({ preventScroll: true });
        if (document.activeElement === trigger) return;
      }
      const fallback = document.querySelector('[data-reader-surface="true"] #rd-main')
        || document.querySelector('[data-reader-surface="true"]');
      if (fallback && typeof fallback.focus === "function") fallback.focus({ preventScroll: true });
    };
    // The overlay owns focus for exactly one mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (panelRef.current?.closest('[inert]')) return;
      if (event.key === "Escape") {
        event.stopPropagation();
        requestClose();
        return;
      }
      if (event.key !== "Tab") return;
      const nodes = focusableWithin(panelRef.current);
      if (!nodes.length) {
        event.preventDefault();
        panelRef.current?.focus();
        return;
      }
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !panelRef.current?.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [requestClose]);

  return (
    <div
      className="rd-note-scrim"
      style={role === 'alertdialog' ? { zIndex: 1001 } : undefined}
      data-reader-overlay="true"
      onMouseDown={(event) => { if (event.target === event.currentTarget) requestClose(); }}
    >
      <div
        className={`rd-note${className ? ` ${className}` : ""}`}
        role={role}
        aria-modal="true"
        aria-labelledby={headingId}
        aria-describedby={describedById || undefined}
        ref={panelRef}
        tabIndex={-1}
      >
        <div className="rd-note-head">
          <h2 id={headingId}>{title}</h2>
          {dismissible ? (
            <button
              type="button"
              className="rd-iconbtn"
              onClick={requestClose}
              disabled={closeDisabled}
              aria-label={`Close ${title}`}
            >
              <X size={15} strokeWidth={1.8} />
            </button>
          ) : null}
        </div>
        <div className="rd-note-body">{children}</div>
      </div>
    </div>
  );
}
