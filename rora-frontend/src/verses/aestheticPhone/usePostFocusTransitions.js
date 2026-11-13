import { useCallback, useEffect, useRef } from "react";
import { prefersReducedMotion } from "../../platform/motionPreference.js";
import { pullDownDecision } from "./postFocusPull.js";

// Release 2.2.17, owner item 5: "Improve going back animation in aesthetic verse, it's too abrupt, add sliding
// animation just like in the self made verses, and swiping down after going into many posts (like checking more
// like this over and over) should return you to main feed, like Pinterest's UX, add the same smoothness."
//
//  - closeBack(): the Back button / Android Back slide the post away to the right (as a finished edge swipe does),
//    then close it. The post it returns to arrives from the left (data-direction="back", CSS).
//  - pull down from the top of a post: the post follows the finger, and past the threshold it drops away and the
//    whole "more like this" chain closes back to where it began (the feed, its scroll restored).
// Reduced motion: no movement, the same outcomes.
const EASE = "cubic-bezier(.32, .72, 0, 1)";
const EXIT_MS = 240;

export default function usePostFocusTransitions({ rootRef, pullEnabled, onBack, onDismissStack }) {
  const leavingRef = useRef(false);
  const latest = useRef({ onBack, onDismissStack });
  latest.current = { onBack, onDismissStack };

  const leave = useCallback((keyframes, run) => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    const node = rootRef.current;
    if (!node || prefersReducedMotion() || typeof node.animate !== "function") {
      run();
      return;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      run();
    };
    const animation = node.animate(keyframes, { duration: EXIT_MS, easing: EASE, fill: "forwards" });
    animation.onfinish = finish;
    animation.oncancel = finish;
    window.setTimeout(finish, EXIT_MS + 120);
  }, [rootRef]);

  const closeBack = useCallback(() => {
    leave(
      [{ transform: "translate3d(0, 0, 0)", opacity: 1 }, { transform: "translate3d(100%, 0, 0)", opacity: 0.9 }],
      () => latest.current.onBack?.(),
    );
  }, [leave]);

  useEffect(() => {
    const node = rootRef.current;
    if (!pullEnabled || !node) return undefined;
    let start = null;
    let dragging = false;
    const reset = (animate) => {
      const from = node.style.transform;
      node.style.transform = "";
      node.style.opacity = "";
      node.style.transition = "";
      if (animate && from && !prefersReducedMotion() && typeof node.animate === "function") {
        node.animate([{ transform: from }, { transform: "translate3d(0, 0, 0)" }], { duration: 220, easing: EASE });
      }
    };
    const onStart = (event) => {
      const touch = event.touches?.[0];
      if (!touch || event.touches.length > 1 || leavingRef.current) return;
      // Only from the very top of the post (the picture included, as on Pinterest: a sideways drag there is the
      // gallery's, and it cancels this before anything moves), never in a text field.
      if (node.scrollTop > 0 || event.target?.closest?.("input, textarea, [contenteditable='true']")) return;
      start = { x: touch.clientX, y: touch.clientY, at: performance.now() };
      dragging = false;
    };
    const onMove = (event) => {
      if (!start) return;
      const touch = event.touches?.[0];
      if (!touch) return;
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (!dragging) {
        if (dy < 10 || Math.abs(dy) < Math.abs(dx) * 1.2 || node.scrollTop > 0) {
          if (Math.abs(dx) > 12 || dy < -4) start = null;
          return;
        }
        dragging = true;
      }
      if (prefersReducedMotion()) return;
      const pull = Math.max(0, dy) * 0.7;
      node.style.transition = "none";
      node.style.transform = `translate3d(0, ${pull}px, 0) scale(${Math.max(0.9, 1 - pull / 2400)})`;
      node.style.opacity = String(Math.max(0.6, 1 - pull / 900));
    };
    const onEnd = (event) => {
      if (!start) return;
      const touch = event.changedTouches?.[0];
      const began = start;
      start = null;
      if (!dragging || !touch) return;
      dragging = false;
      const dy = touch.clientY - began.y;
      const speed = dy / Math.max(1, performance.now() - began.at);
      if (pullDownDecision(dy, speed, window.innerHeight) === "dismiss") {
        const from = node.style.transform || "translate3d(0, 0, 0)";
        node.style.transition = "";
        leave(
          [{ transform: from, opacity: Number(node.style.opacity || 1) }, { transform: "translate3d(0, 60%, 0) scale(.88)", opacity: 0 }],
          () => latest.current.onDismissStack?.(),
        );
      } else {
        reset(true);
      }
    };
    const onCancel = () => {
      start = null;
      if (dragging) reset(true);
      dragging = false;
    };
    node.addEventListener("touchstart", onStart, { passive: true });
    node.addEventListener("touchmove", onMove, { passive: true });
    node.addEventListener("touchend", onEnd, { passive: true });
    node.addEventListener("touchcancel", onCancel, { passive: true });
    return () => {
      node.removeEventListener("touchstart", onStart);
      node.removeEventListener("touchmove", onMove);
      node.removeEventListener("touchend", onEnd);
      node.removeEventListener("touchcancel", onCancel);
    };
  }, [leave, pullEnabled, rootRef]);

  return { closeBack };
}
