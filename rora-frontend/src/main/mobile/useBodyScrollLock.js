import { useEffect } from "react";

// One counted lock for the page's own scrolling. Every overlay that stops the page scrolling behind it goes through
// here (release 2.2.17, owner item 9): overlays that saved and restored `body.style.overflow` themselves could close
// in the wrong order and write a stale "hidden" back, leaving the page unable to scroll until the app restarted.
let activeScrollLocks = 0;
let activeTouchLocks = 0;
let originalDocumentStyles = null;

/**
 * @param {{ touchAction?: boolean }} [options] touchAction: also stop native panning on <body> while held
 *   (the default, as before). An overlay that runs its own swipe handling inside a dialog can opt out.
 */
function acquireBodyScrollLock({ touchAction = true } = {}) {
  if (typeof document === "undefined") return () => {};

  const htmlNode = document.documentElement;
  const bodyNode = document.body;

  if (activeScrollLocks === 0) {
    originalDocumentStyles = {
      htmlOverflow: htmlNode.style.overflow,
      bodyOverflow: bodyNode.style.overflow,
      bodyTouchAction: bodyNode.style.touchAction,
    };
  }

  activeScrollLocks += 1;
  if (touchAction) activeTouchLocks += 1;
  htmlNode.style.overflow = "hidden";
  bodyNode.style.overflow = "hidden";
  // Main already owns a fixed, non-scrolling root. Its internal scrollers
  // and text selection must retain native gestures while a dialog is open.
  if (touchAction && !bodyNode.classList.contains("main-shell-viewport-lock")) bodyNode.style.touchAction = "none";

  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeScrollLocks = Math.max(0, activeScrollLocks - 1);
    if (touchAction) activeTouchLocks = Math.max(0, activeTouchLocks - 1);
    if (activeScrollLocks !== 0) {
      if (activeTouchLocks === 0) bodyNode.style.touchAction = originalDocumentStyles?.bodyTouchAction || "";
      return;
    }

    htmlNode.style.overflow = originalDocumentStyles?.htmlOverflow || "";
    bodyNode.style.overflow = originalDocumentStyles?.bodyOverflow || "";
    bodyNode.style.touchAction = originalDocumentStyles?.bodyTouchAction || "";
    originalDocumentStyles = null;
  };
}

export default function useBodyScrollLock(active) {
  useEffect(() => {
    if (!active || typeof document === "undefined") return undefined;
    return acquireBodyScrollLock();
  }, [active]);
}

export { acquireBodyScrollLock };
