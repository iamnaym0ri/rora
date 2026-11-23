import { useCallback, useEffect, useRef } from "react";

const EMPTY_TAP = { time: 0, x: 0, y: 0 };
// List 04 item 5 (owner item 10, 23 Nov): a press held longer than this is a hold, not a tap (the hook's default).
export const LONG_PRESS_MS = 500;

export function useDoubleTapAction({
  enabled = true,
  onDoubleTap,
  onSingleTap,
  maxDelay = 280,
  maxDistance = 24,
  moveThreshold = 16,
  longPressMs = 500,
}) {
  const lastTapRef = useRef(EMPTY_TAP);
  const touchStartRef = useRef(null);
  const touchMovedRef = useRef(false);
  const singleTapTimerRef = useRef(null);
  const ignoreClickUntilRef = useRef(0);
  // Release 2.2.19n (iMac, N1/N22): when the touch path has just handled a double tap, iOS WebKit still sends its
  // own dblclick about 10-20 ms later (touch-action: manipulation lets it through), which ran the double tap a
  // second time: a like and then an unlike, so the like never showed. That dblclick is dropped.
  const touchDoubleTapUntilRef = useRef(0);

  const clearPendingSingleTap = useCallback(() => {
    if (singleTapTimerRef.current != null) {
      window.clearTimeout(singleTapTimerRef.current);
      singleTapTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearPendingSingleTap(), [clearPendingSingleTap]);

  const resetLastTap = useCallback(() => {
    lastTapRef.current = EMPTY_TAP;
  }, []);

  const scheduleSingleTap = useCallback(() => {
    if (typeof onSingleTap !== "function") return;

    clearPendingSingleTap();
    singleTapTimerRef.current = window.setTimeout(() => {
      singleTapTimerRef.current = null;
      onSingleTap();
    }, maxDelay);
  }, [clearPendingSingleTap, maxDelay, onSingleTap]);

  const fireDoubleTap = useCallback(() => {
    clearPendingSingleTap();
    resetLastTap();
    ignoreClickUntilRef.current = Date.now() + maxDelay + 80;
    onDoubleTap?.();
  }, [clearPendingSingleTap, maxDelay, onDoubleTap, resetLastTap]);

  const onTouchStart = useCallback((event) => {
    if (!enabled) return;
    if ((event.touches?.length || 0) !== 1) {
      touchStartRef.current = null;
      touchMovedRef.current = false;
      return;
    }
    const touch = event.touches?.[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
    touchMovedRef.current = false;
  }, [enabled]);

  const onTouchMove = useCallback((event) => {
    if (!enabled) return;
    const touch = event.touches?.[0];
    const start = touchStartRef.current;
    if (!touch || !start) return;
    if (
      Math.abs(touch.clientX - start.x) > moveThreshold
      || Math.abs(touch.clientY - start.y) > moveThreshold
    ) {
      touchMovedRef.current = true;
    }
  }, [enabled, moveThreshold]);

  const onTouchCancel = useCallback(() => {
    touchStartRef.current = null;
    touchMovedRef.current = false;
  }, []);

  const onTouchEnd = useCallback((event) => {
    if (!enabled) return;

    const touch = event.changedTouches?.[0];
    const start = touchStartRef.current;
    // Release 2.2.19 (owner item 17): judge the whole path, not only the moves this element saw. A pull to refresh
    // stops the touchmoves before they reach a tile, and its finger then lifted far from where it went down; that
    // was counted as a tap and opened the first post. A touch that moved is never a tap, nor is the click after it.
    const moved = touchMovedRef.current || Boolean(touch && start && (
      Math.abs(touch.clientX - start.x) > moveThreshold
      || Math.abs(touch.clientY - start.y) > moveThreshold
    ));
    // List 04 item 5 (owner item 10): a long hold is not a tap either (it opened the post, or counted toward a double
    // tap), nor is the click after it. A long-press menu the element opens itself is left to work as before.
    const held = Boolean(start && Date.now() - Number(start.time || 0) > longPressMs);

    touchStartRef.current = null;
    touchMovedRef.current = false;

    if (!touch || !start) return;
    // 2.2.19x A16 smoke: a press this touch path has judged (a hold, a move or a tap) also closes the dblclick path
    // for the double-tap window. After a long hold (Android: pointercancel and the long-press menu event at ~660 ms), the tap that
    // follows still gets a click and a dblclick from the WebView, and that dblclick starred. The touch path is the
    // authority for touches; a dblclick with no touch before it (a mouse) still runs.
    touchDoubleTapUntilRef.current = Date.now() + maxDelay + 80;
    if (moved || held) {
      ignoreClickUntilRef.current = Date.now() + maxDelay + 80;
      return;
    }

    ignoreClickUntilRef.current = Date.now() + maxDelay + 80;

    const now = Date.now();
    const lastTap = lastTapRef.current || EMPTY_TAP;
    const elapsed = now - Number(lastTap.time || 0);
    const dx = Math.abs(Number(lastTap.x || 0) - touch.clientX);
    const dy = Math.abs(Number(lastTap.y || 0) - touch.clientY);

    if (elapsed > 0 && elapsed < maxDelay && dx < maxDistance && dy < maxDistance) {
      event.preventDefault();
      touchDoubleTapUntilRef.current = now + maxDelay + 80;
      fireDoubleTap();
      return;
    }

    lastTapRef.current = {
      time: now,
      x: touch.clientX,
      y: touch.clientY,
    };
    scheduleSingleTap();
  }, [enabled, fireDoubleTap, longPressMs, maxDelay, maxDistance, moveThreshold, scheduleSingleTap]);

  const onClick = useCallback((event) => {
    if (typeof onSingleTap !== "function") return;

    if (!enabled) {
      onSingleTap();
      return;
    }

    if (Date.now() < ignoreClickUntilRef.current) {
      event.preventDefault();
      return;
    }

    scheduleSingleTap();
  }, [enabled, onSingleTap, scheduleSingleTap]);

  const onDoubleClick = useCallback((event) => {
    if (!enabled) return;
    event.preventDefault();
    if (Date.now() < touchDoubleTapUntilRef.current) return;
    fireDoubleTap();
  }, [enabled, fireDoubleTap]);

  return {
    onClick,
    onDoubleClick,
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    onTouchCancel,
    cancelPendingSingleTap: clearPendingSingleTap,
  };
}
