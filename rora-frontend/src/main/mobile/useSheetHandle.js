import { useEffect, useLayoutEffect, useRef } from "react";
import { prefersReducedMotion } from "../../platform/motionPreference.js";
import { sheetRelease } from "./sheetGesture.js";

export default function useSheetHandle({ surfaceRef, enabled = true, direction = "down", onDismiss, onExpand, resizeDetents, tapToDismiss = false, clampToEdge = false }) {
  const gestureRef = useRef(null);
  const finish = (settle = true) => {
    const gesture = gestureRef.current;
    if (!gesture) return;
    gestureRef.current = null;
    gesture.observer?.disconnect();
    if (gesture.target.hasPointerCapture?.(gesture.id)) gesture.target.releasePointerCapture(gesture.id);
    const surface = gesture.surface;
    if (settle && surface) {
      surface.style.transition = "";
      // Closing React/CSS now owns the exit transform. An interrupted drag
      // must not erase that newer animation's target.
      if (!surface.classList.contains('is-closing')) surface.style.transform = "";
      if (gesture.resizing) surface.style.height = "";
    }
  };
  const reset = () => finish();
  useLayoutEffect(() => {
    if (!enabled || (gestureRef.current && gestureRef.current.surface !== surfaceRef.current)) reset();
  });
  // The captured surface, not the current ref, owns any unfinished gesture.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => () => reset(), []);
  return {
    onPointerDown(event) {
      if (!enabled || !event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
      const surface = surfaceRef.current;
      if (!surface?.isConnected) return;
      reset();
      event.preventDefault();
      const height = surface.getBoundingClientRect().height;
      const transform = getComputedStyle(surface).transform;
      const originY = transform && transform !== 'none' ? new DOMMatrixReadOnly(transform).m42 : 0;
      surface.style.transition = 'none';
      surface.style.transform = `translateY(${originY}px)`;
      // Cancel the entry animation through its lifecycle API. Writing
      // animation:none left an override behind on cancellation and replayed
      // entry when cleared. Other CSS animations retain their own ownership.
      for (const animation of surface.getAnimations()) {
        if (animation.effect?.target === surface && 'animationName' in animation) animation.cancel();
      }
      const parent = surface.parentElement;
      const bounds = parent?.getBoundingClientRect();
      const observer = new ResizeObserver(() => {
        const next = parent?.getBoundingClientRect();
        if (gestureRef.current?.surface === surface && (!surface.isConnected || Math.abs(next.height - bounds.height) > .5 || Math.abs(next.width - bounds.width) > .5)) reset();
      });
      if (parent) observer.observe(parent);
      gestureRef.current = { id: event.pointerId, target: event.currentTarget, surface, observer, resizing: Boolean(resizeDetents), x: event.clientX, y: event.clientY, dy: 0, travel: 0, startedAt: event.timeStamp, originY, height, samples: [[event.clientY, event.timeStamp]] };
      event.currentTarget.setPointerCapture?.(event.pointerId);
    },
    onPointerMove(event) {
      const gesture = gestureRef.current;
      const surface = surfaceRef.current;
      if (!gesture || gesture.id !== event.pointerId || !surface) return;
      const dy = event.clientY - gesture.y;
      gesture.travel = Math.max(gesture.travel, Math.hypot(event.clientX - gesture.x, dy));
      if (Math.abs(event.clientX - gesture.x) > Math.abs(dy) + 12) { reset(); return; }
      event.preventDefault();
      gesture.dy = dy;
      gesture.samples.push([event.clientY, event.timeStamp]);
      gesture.samples = gesture.samples.filter((sample) => event.timeStamp - sample[1] < 120).slice(-5);
      surface.style.transition = "none";
      const toward = direction === "up" ? -dy : dy;
      if (resizeDetents) {
        const { half, full } = resizeDetents();
        const requested = gesture.height - dy;
        surface.style.height = `${Math.max(half, Math.min(full, requested))}px`;
        surface.style.transform = `translateY(${prefersReducedMotion() ? 0 : gesture.originY + (requested < half ? half - requested : requested > full ? (full - requested) * .16 : 0)}px)`;
      } else {
        const offset = gesture.originY + (toward > 0 ? dy : clampToEdge ? 0 : dy * 0.16);
        const translation = clampToEdge ? (direction === 'down' ? Math.max(0, offset) : Math.min(0, offset)) : offset;
        surface.style.transform = `translateY(${prefersReducedMotion() ? 0 : translation}px)`;
      }
    },
    onPointerUp(event) {
      const gesture = gestureRef.current;
      if (!gesture || gesture.id !== event.pointerId) return;
      finish(false);
      const [first, last] = [gesture.samples[0], gesture.samples.at(-1)];
      const velocity = event.timeStamp - last[1] > 120 ? 0 : (last[0] - first[0]) / Math.max(1, last[1] - first[1]);
      const surface = surfaceRef.current;
      if (surface) surface.style.transition = "";
      if (tapToDismiss && gesture.travel < 6 && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 6 && event.timeStamp - gesture.startedAt < 350) {
        if (surface) surface.style.transform = "";
        onDismiss?.();
        return;
      }
      if (resizeDetents) {
        // Commit the dragged size before returning to a CSS detent. Height
        // animates from that size, including when a prior settle is interrupted.
        surface?.getBoundingClientRect();
        if (sheetRelease({ distance: gesture.dy, velocity, direction })) onDismiss?.();
        else if (onExpand && sheetRelease({ distance: gesture.dy, velocity, direction: "up" })) onExpand();
        if (surface) { surface.style.height = ""; surface.style.transform = ""; }
        return;
      }
      if (sheetRelease({ distance: gesture.dy, velocity, direction })) {
        if (surface && !prefersReducedMotion()) {
          // Commit the finger position before the exit target. Do not snap back.
          surface.getBoundingClientRect();
          surface.style.transform = direction === "up" ? "translateY(calc(-100% - var(--sheet-dismiss-offset, 16px)))" : "translateY(calc(100% + 32px))";
        }
        onDismiss?.();
      } else {
        if (surface) surface.style.transform = "";
        if (onExpand && sheetRelease({ distance: gesture.dy, velocity, direction: "up" })) onExpand();
      }
    },
    onPointerCancel: reset,
    onLostPointerCapture() { if (gestureRef.current) reset(); },
    onClick(event) { if (event.detail === 0 && enabled) onDismiss?.(); },
  };
}
