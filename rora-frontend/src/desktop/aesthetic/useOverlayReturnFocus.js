import { useEffect, useRef } from 'react';

const labelOf = (element) => element.getAttribute('aria-label') || element.textContent.trim();

// Shared overlays can remount their trigger as tracker/profile data refreshes.
// Keep a desktop-only return target, without changing the shared focus trap.
export default function useOverlayReturnFocus(anchor, enabled, open) {
  const trigger = useRef(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    const root = anchor.current?.closest('.rora-verse-runtime');
    if (!enabled || !root) return undefined;
    const remember = (event) => {
      if (root.querySelector('.v-overlay-root')) return;
      const button = event.target.closest?.('button');
      if (!button || !root.contains(button)) return;
      trigger.current = {
        element: button, label: labelOf(button), className: button.className,
        pathname: window.location.pathname,
      };
    };
    root.addEventListener('click', remember, true);
    return () => root.removeEventListener('click', remember, true);
  }, [anchor, enabled]);

  useEffect(() => {
    if (!enabled) return undefined;
    const closing = wasOpen.current && !open;
    wasOpen.current = open;
    if (!closing) return undefined;
    const root = anchor.current?.closest('.rora-verse-runtime[data-aesthetic-large="desktop"]');
    if (!root) return undefined;
    let frame;
    let settledFrame;
    // The shared shell retains its exiting overlay until the animation ends.
    // Observe only this closing interval; don't move focus behind that shell.
    const restore = () => {
      if (root.querySelector('.v-overlay-root')) return;
      observer.disconnect();
      frame = requestAnimationFrame(() => {
        settledFrame = requestAnimationFrame(() => {
          const saved = trigger.current;
          if (!saved || !root.isConnected || root.querySelector('.v-overlay-root')) return;
          // Let shared focus restoration run first. Don't override the user's
          // next action when focus has already moved to another control.
          if (saved.pathname !== window.location.pathname || document.activeElement !== document.body) return;
          const button = saved.element.isConnected ? saved.element : [...root.querySelectorAll('button')]
            .find(candidate => candidate.className === saved.className && labelOf(candidate) === saved.label);
          if (button && !button.disabled && button.getClientRects().length) button.focus({ preventScroll: true });
          trigger.current = null;
        });
      });
    };
    const observer = new MutationObserver(restore);
    observer.observe(root, { childList: true, subtree: true });
    restore();
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
      if (settledFrame) cancelAnimationFrame(settledFrame);
    };
  }, [anchor, enabled, open]);
}
