// AESTHETIC DESKTOP/TABLET refinement — tablet layer dismissal (L-18, L-19),
// 2026-10-10.
//
// The tablet feed's discovery drawer and long-press hide menu had no Escape,
// no focus handling and (for the menu) no outside-tap dismissal. These two
// components replace that markup ONLY when the new tablet presentation is
// active (`aestheticLargeScreen === "tablet"`). The feed block keeps R2's
// markup for every other case, including a phone held in landscape, so the
// listeners and focus moves below never attach to a protected path.
import { useEffect, useRef } from "react";

const FOCUSABLE_SELECTOR = [
  "button:not([disabled])",
  "[href]",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(", ");

// A long press opens the hide menu while the finger is still down. Its
// release must not count as an outside tap.
const OUTSIDE_TAP_GRACE_MS = 300;

function focusableWithin(container) {
  if (!container) return [];
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
    (element) => element.getAttribute("aria-hidden") !== "true" && element.getClientRects().length > 0
  );
}

// Escape closes the layer (and only the layer), Tab stays inside it when
// `trapFocus` is set, focus moves in on open and returns on close when it
// would otherwise be lost to <body>.
function useLayerDismissal({ containerRef, onDismiss, trapFocus = false, initialFocusSelector = null, returnFocusRef = null }) {
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    const container = containerRef.current;
    const previouslyFocused = typeof document !== "undefined" ? document.activeElement : null;
    // The opener may remount while the layer is open, so its ref is read when
    // focus is returned, not when the layer opens.
    const opener = returnFocusRef;
    const initial = (initialFocusSelector && container?.querySelector(initialFocusSelector)) || focusableWithin(container)[0];
    initial?.focus?.({ preventScroll: true });

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        onDismissRef.current?.();
        return;
      }
      if (!trapFocus || event.key !== "Tab" || !container) return;
      const items = focusableWithin(container);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !container.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !container.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      const active = document.activeElement;
      const focusLost = !active || active === document.body || (container && container.contains(active));
      if (!focusLost) return;
      // The control that opened the layer may remount in the same commit
      // (the discovery button does), so return focus after it exists.
      window.requestAnimationFrame(() => {
        const target = opener?.current
          || (previouslyFocused && document.contains(previouslyFocused) ? previouslyFocused : null);
        target?.focus?.({ preventScroll: true });
      });
    };
    // Mount/unmount only: the layer is created when it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

export function AestheticLargeDiscoveryDrawer({ onClose, closeIcon, returnFocusRef, children }) {
  const drawerRef = useRef(null);
  useLayerDismissal({ containerRef: drawerRef, onDismiss: onClose, trapFocus: true, returnFocusRef });

  return (
    <div
      ref={drawerRef}
      className="aest-tablet-drawer-left is-open"
      role="dialog"
      aria-modal="true"
      aria-label="Discovery"
    >
      <button
        type="button"
        className="aest-tablet-drawer-close"
        onClick={onClose}
        aria-label="Close discovery"
      >
        {closeIcon}
      </button>
      {children}
    </div>
  );
}

export function AestheticLargeHideMenu({ style, onHide, onClose, hideIcon }) {
  const menuRef = useRef(null);
  const openedAtRef = useRef(typeof performance !== "undefined" ? performance.now() : 0);
  useLayerDismissal({ containerRef: menuRef, onDismiss: onClose, initialFocusSelector: "[role='menuitem']" });

  return (
    <>
      <div
        className="aest-tablet-hideMenu-backdrop"
        aria-hidden="true"
        onClick={() => {
          const now = typeof performance !== "undefined" ? performance.now() : OUTSIDE_TAP_GRACE_MS;
          if (now - openedAtRef.current < OUTSIDE_TAP_GRACE_MS) return;
          onClose();
        }}
      />
      <div ref={menuRef} className="aest-tablet-hideMenu" style={style} role="menu" aria-label="Post actions">
        <button
          type="button"
          role="menuitem"
          className="aest-tablet-hideMenu__action"
          onClick={onHide}
        >
          {hideIcon}
          <span>Hide</span>
        </button>
      </div>
    </>
  );
}
