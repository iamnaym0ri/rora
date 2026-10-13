import { useRef } from "react";
import { prefersReducedMotion } from "../../platform/motionPreference.js";
import { sheetRelease } from "./sheetGesture.js";

export default function useSheetHandle({ surfaceRef, enabled = true, direction = "down", onDismiss, onExpand }) {
  const gestureRef = useRef(null);
  const reset = () => {
    const surface = surfaceRef.current;
    if (surface) {
      surface.style.transition = "";
      surface.style.transform = "";
    }
    gestureRef.current = null;
  };
  return {
    onPointerDown(event) {
      if (!enabled || !event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
      event.preventDefault();
      gestureRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, dy: 0, samples: [[event.clientY, event.timeStamp]] };
      event.currentTarget.setPointerCapture?.(event.pointerId);
    },
    onPointerMove(event) {
      const gesture = gestureRef.current;
      const surface = surfaceRef.current;
      if (!gesture || gesture.id !== event.pointerId || !surface) return;
      const dy = event.clientY - gesture.y;
      if (Math.abs(event.clientX - gesture.x) > Math.abs(dy) + 12) { reset(); return; }
      event.preventDefault();
      gesture.dy = dy;
      gesture.samples.push([event.clientY, event.timeStamp]);
      gesture.samples = gesture.samples.filter((sample) => event.timeStamp - sample[1] < 120).slice(-5);
      surface.style.transition = "none";
      surface.style.animation = "none";
      const toward = direction === "up" ? -dy : dy;
      surface.style.transform = `translateY(${prefersReducedMotion() ? 0 : toward > 0 ? dy : dy * 0.16}px)`;
    },
    onPointerUp(event) {
      const gesture = gestureRef.current;
      if (!gesture || gesture.id !== event.pointerId) return;
      gestureRef.current = null;
      const [first, last] = [gesture.samples[0], gesture.samples.at(-1)];
      const velocity = event.timeStamp - last[1] > 120 ? 0 : (last[0] - first[0]) / Math.max(1, last[1] - first[1]);
      const surface = surfaceRef.current;
      if (surface) surface.style.transition = "";
      if (sheetRelease({ distance: gesture.dy, velocity, direction })) {
        if (surface && !prefersReducedMotion()) {
          // Commit the finger position before the exit target. Do not snap back.
          surface.getBoundingClientRect();
          surface.style.transform = direction === "up" ? "translateY(calc(-100% - 32px))" : "translateY(calc(100% + 32px))";
        }
        onDismiss?.();
      } else {
        reset();
        if (onExpand && sheetRelease({ distance: gesture.dy, velocity, direction: "up" })) onExpand();
      }
    },
    onPointerCancel: reset,
    onLostPointerCapture() { if (gestureRef.current) reset(); },
    onClick(event) { if (event.detail === 0 && enabled) onDismiss?.(); },
  };
}
