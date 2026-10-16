import { useEffect } from "react";

let activeScrollLocks = 0;
let originalDocumentStyles = null;

function acquireBodyScrollLock() {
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
  htmlNode.style.overflow = "hidden";
  bodyNode.style.overflow = "hidden";
  // Main already owns a fixed, non-scrolling root. Its internal scrollers
  // and text selection must retain native gestures while a dialog is open.
  if (!bodyNode.classList.contains("main-shell-viewport-lock")) bodyNode.style.touchAction = "none";

  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeScrollLocks = Math.max(0, activeScrollLocks - 1);
    if (activeScrollLocks !== 0) return;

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
