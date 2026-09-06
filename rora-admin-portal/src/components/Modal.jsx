import { useCallback, useEffect, useId, useRef } from "react";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * A dialog that behaves like one.
 *
 * R1 / F-12. `EmergencyOverlay` declared `role="dialog" aria-modal="true"` and
 * then did none of what that promises: Escape did not close it, focus was never
 * moved into it, and Tab reached the sidebar behind it — measured, focus landed
 * on `A.portal-nav__link`. Meanwhile the image lightbox in Content Detail DID
 * handle Escape, so the two overlays disagreed about their own contract.
 *
 * Follows the WAI-ARIA modal dialog pattern: initial focus inside, focus
 * contained while open, Escape closes, and focus returns to whatever opened it.
 *
 * `dismissable` exists because closing is not always safe. A dialog whose
 * request is IN FLIGHT must not be closeable by a stray Escape, because
 * dismissing the view would imply the operation was cancelled when it was not.
 */
export default function Modal({
  open,
  onClose,
  title,
  eyebrow = "",
  description = "",
  dismissable = true,
  busy = false,
  size = "default",
  children,
}) {
  const panelRef = useRef(null);
  const returnFocusRef = useRef(null);
  const titleId = useId();
  const descriptionId = useId();

  const requestClose = useCallback(() => {
    if (!dismissable || busy) return;
    onClose?.();
  }, [dismissable, busy, onClose]);

  // Remember where focus was, move it inside, and put it back on close.
  useEffect(() => {
    if (!open) return undefined;
    returnFocusRef.current = document.activeElement;

    const panel = panelRef.current;
    const first = panel?.querySelector(FOCUSABLE);
    (first || panel)?.focus?.();

    return () => {
      const target = returnFocusRef.current;
      if (target && typeof target.focus === "function" && document.contains(target)) target.focus();
    };
  }, [open]);

  // Escape closes; Tab cannot leave.
  useEffect(() => {
    if (!open) return undefined;

    function onKeyDown(event) {
      if (event.key === "Escape") {
        event.stopPropagation();
        requestClose();
        return;
      }
      if (event.key !== "Tab") return;

      const panel = panelRef.current;
      if (!panel) return;
      const focusable = Array.from(panel.querySelectorAll(FOCUSABLE)).filter((el) => el.offsetParent !== null);
      if (!focusable.length) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [open, requestClose]);

  // The page behind must not scroll under the dialog.
  useEffect(() => {
    if (!open) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="overlay-shell"
      onMouseDown={(event) => { if (event.target === event.currentTarget) requestClose(); }}
    >
      <div
        ref={panelRef}
        className={`overlay-panel${size === "wide" ? " overlay-panel--media" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
      >
        <div className="overlay-panel__header">
          <div>
            {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
            <h2 id={titleId}>{title}</h2>
            {description ? <p id={descriptionId}>{description}</p> : null}
          </div>
          {dismissable ? (
            <button
              type="button"
              className="button button--ghost"
              onClick={requestClose}
              disabled={busy}
              aria-label={busy ? "Cannot close while this request is in flight" : "Close"}
            >
              {busy ? "Working…" : "Close"}
            </button>
          ) : null}
        </div>
        {children}
        {busy ? (
          <p className="screen-note">
            This request is in flight. Closing the panel would not cancel it, so the panel stays open until the
            server answers.
          </p>
        ) : null}
      </div>
    </div>
  );
}
