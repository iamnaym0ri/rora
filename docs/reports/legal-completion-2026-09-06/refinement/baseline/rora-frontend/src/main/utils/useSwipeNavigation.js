import { useCallback, useRef } from "react";

export function useSwipeNavigation({
  enabled = true,
  onPrev,
  onNext,
  threshold = 30,
}) {
  const startRef = useRef(null);
  const activePointerIdRef = useRef(null);
  const pointerCaptureTargetRef = useRef(null);
  const wheelCooldownUntilRef = useRef(0);
  const wheelAccumRef = useRef(0);

  const begin = useCallback((x, y) => {
    startRef.current = { x, y };
  }, []);

  const end = useCallback((x, y) => {
    const start = startRef.current;
    startRef.current = null;
    if (!enabled || !start) return;

    const dx = x - start.x;
    const dy = y - start.y;
    if (Math.abs(dx) < threshold) return;
    if (Math.abs(dx) <= Math.abs(dy)) return;

    if (dx < 0) onNext?.();
    else onPrev?.();
  }, [enabled, onNext, onPrev, threshold]);

  const clear = useCallback(() => {
    startRef.current = null;
  }, []);

  const onTouchStart = useCallback((event) => {
    if (!enabled) return;
    const touch = event.touches?.[0];
    if (!touch) return;
    begin(touch.clientX, touch.clientY);
  }, [begin, enabled]);

  const onTouchEnd = useCallback((event) => {
    if (!enabled) return;
    const touch = event.changedTouches?.[0];
    if (!touch) return;
    end(touch.clientX, touch.clientY);
  }, [enabled, end]);

  const onPointerDown = useCallback((event) => {
    if (!enabled) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    activePointerIdRef.current = event.pointerId;
    const target = event.currentTarget;
    if (target && typeof target.setPointerCapture === "function") {
      try {
        target.setPointerCapture(event.pointerId);
        pointerCaptureTargetRef.current = target;
      } catch {
        pointerCaptureTargetRef.current = null;
      }
    } else {
      pointerCaptureTargetRef.current = null;
    }
    begin(event.clientX, event.clientY);
  }, [begin, enabled]);

  const onPointerUp = useCallback((event) => {
    if (!enabled) return;
    if (
      activePointerIdRef.current != null
      && event.pointerId != null
      && activePointerIdRef.current !== event.pointerId
    ) {
      return;
    }
    end(event.clientX, event.clientY);
    const captureTarget = pointerCaptureTargetRef.current;
    if (captureTarget && typeof captureTarget.releasePointerCapture === "function") {
      try {
        if (captureTarget.hasPointerCapture?.(event.pointerId)) {
          captureTarget.releasePointerCapture(event.pointerId);
        }
      } catch {
        // no-op
      }
    }
    pointerCaptureTargetRef.current = null;
    activePointerIdRef.current = null;
  }, [enabled, end]);

  const onPointerCancel = useCallback((event) => {
    clear();
    const captureTarget = pointerCaptureTargetRef.current;
    if (captureTarget && typeof captureTarget.releasePointerCapture === "function") {
      try {
        if (captureTarget.hasPointerCapture?.(event.pointerId)) {
          captureTarget.releasePointerCapture(event.pointerId);
        }
      } catch {
        // no-op
      }
    }
    pointerCaptureTargetRef.current = null;
    activePointerIdRef.current = null;
  }, [clear]);

  const onTouchCancel = clear;

  const onDragStart = useCallback((event) => {
    event.preventDefault();
  }, []);

  const onWheel = useCallback((event) => {
    if (!enabled) return;
    const dxRaw = Number(event.deltaX || 0);
    const dyRaw = Number(event.deltaY || 0);

    // Precision trackpads often emit tiny deltaX chunks across many events.
    // Accumulate them and only navigate when threshold is crossed.
    let effectiveDx = dxRaw;
    if (Math.abs(effectiveDx) < 0.5 && event.shiftKey) {
      // Shift+wheel is a common horizontal gesture fallback.
      effectiveDx = dyRaw;
    }
    if (Math.abs(effectiveDx) < 0.5) return;
    if (!event.shiftKey && Math.abs(effectiveDx) <= Math.abs(dyRaw)) return;

    const now = Date.now();
    if (now < wheelCooldownUntilRef.current) return;

    if (
      wheelAccumRef.current !== 0
      && Math.sign(wheelAccumRef.current) !== Math.sign(effectiveDx)
    ) {
      wheelAccumRef.current = effectiveDx;
    } else {
      wheelAccumRef.current += effectiveDx;
    }
    if (Math.abs(wheelAccumRef.current) < threshold) return;
    const direction = wheelAccumRef.current > 0 ? 1 : -1;
    wheelAccumRef.current = 0;
    wheelCooldownUntilRef.current = now + 160;
    event.preventDefault();
    if (direction > 0) onNext?.();
    else onPrev?.();
  }, [enabled, onNext, onPrev, threshold]);

  return {
    onTouchStart,
    onTouchEnd,
    onTouchCancel,
    onPointerDown,
    onPointerUp,
    onPointerCancel,
    onDragStart,
    onWheel,
  };
}
