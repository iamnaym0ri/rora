import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "./motionPreference.js";

/**
 * Swipe a bottom sheet down to close it, from anywhere on the sheet, like the
 * app's own sheets (MobileBottomSheet). For sheets outside the main shell:
 * the attachment chooser and the export sheet.
 *
 * A drag that starts on a text field, or inside something that is scrolled
 * away from its top, or that sets off sideways, is left alone. The sheet
 * follows the finger by writing its transform directly; a long enough or quick
 * enough drag closes it from where the finger left it.
 */
export function useSwipeDownToClose(ref, onClose, enabled = true) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const sheet = ref.current;
    if (!sheet || !enabled) return undefined;
    let gesture = null;
    const scrolledFromTop = (target) => {
      for (let node = target; node && node !== sheet.parentElement; node = node.parentElement) {
        if (node.scrollTop > 0) return true;
      }
      return false;
    };
    const start = (event) => {
      gesture = null;
      if (event.touches.length !== 1) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]') || scrolledFromTop(target)) return;
      const touch = event.touches[0];
      gesture = { x: touch.clientX, y: touch.clientY, dy: 0, dragging: false, samples: [[touch.clientY, event.timeStamp]] };
    };
    const move = (event) => {
      if (!gesture || event.touches.length !== 1) return;
      const touch = event.touches[0];
      const dx = touch.clientX - gesture.x;
      const dy = touch.clientY - gesture.y;
      if (!gesture.dragging) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        if (Math.abs(dx) >= Math.abs(dy) || dy < 0) { gesture = null; return; }
        gesture.dragging = true;
        sheet.style.transition = "none";
      }
      if (event.cancelable) event.preventDefault();
      gesture.dy = dy;
      gesture.samples.push([touch.clientY, event.timeStamp]);
      if (gesture.samples.length > 5) gesture.samples.shift();
      sheet.style.transform = `translateY(${dy > 0 ? dy : dy * 0.16}px)`;
    };
    const end = () => {
      const done = gesture;
      gesture = null;
      if (!done?.dragging) return;
      const [first, last] = [done.samples[0], done.samples[done.samples.length - 1]];
      const speed = (last[0] - first[0]) / Math.max(1, last[1] - first[1]);
      sheet.style.transition = "";
      if (done.dy > 72 || (done.dy > 24 && speed > 0.45)) {
        // With motion reduced it closes from where the finger left it, at once.
        if (prefersReducedMotion()) {
          closeRef.current?.();
          return;
        }
        sheet.style.transform = "translateY(calc(100% + 24px))";
        window.setTimeout(() => closeRef.current?.(), 200);
        return;
      }
      sheet.style.transform = "";
    };
    const cancel = () => {
      gesture = null;
      sheet.style.transition = "";
      sheet.style.transform = "";
    };
    sheet.addEventListener("touchstart", start, { passive: true });
    sheet.addEventListener("touchmove", move, { passive: false });
    sheet.addEventListener("touchend", end, { passive: true });
    sheet.addEventListener("touchcancel", cancel, { passive: true });
    return () => {
      sheet.removeEventListener("touchstart", start);
      sheet.removeEventListener("touchmove", move);
      sheet.removeEventListener("touchend", end);
      sheet.removeEventListener("touchcancel", cancel);
    };
  }, [ref, enabled]);
}

export default useSwipeDownToClose;
