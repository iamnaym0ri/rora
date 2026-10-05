import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Touch gestures for a message row: swipe right to reply, long-press to open
 * the action menu.
 *
 * Touch surfaces have no hover, and the desktop pattern — reveal an ellipsis
 * on hover — leaves the menu permanently visible or permanently hidden on a
 * phone or tablet. These two gestures are what people already expect there,
 * so they are the primary interaction and the ellipsis becomes the fallback.
 *
 * Three things this has to get right, all of which break the feature if
 * missed:
 *
 *  1. A HORIZONTAL swipe must not steal a VERTICAL scroll. The axis is decided
 *     once, from the first movement past a small threshold, and never
 *     revisited for that gesture — otherwise a diagonal drag oscillates
 *     between scrolling and dragging.
 *  2. The long-press timer must die on ANY movement past a few pixels, or
 *     scrolling the thread fires a menu every time a finger rests briefly.
 *  3. The synthetic `click` a touch produces has to be suppressed after a
 *     gesture resolves, or the row's own tap handler fires on top of it.
 */

const SWIPE_TRIGGER_PX = 62;
const SWIPE_MAX_PX = 84;
const AXIS_LOCK_PX = 8;
// A swipe that starts this close to the left edge is the screen's swipe back
// (main/mobile/swipeGestures.js), never a reply, so the two can't both run.
const BACK_EDGE_PX = 32;
const LONG_PRESS_MS = 420;
const LONG_PRESS_MOVE_TOLERANCE_PX = 9;

export default function useMessageGestures({
  enabled = true,
  canReply = true,
  onReply,
  onLongPress,
  onTap,
  // Which way a message is swiped to reply. Rora's own DMs on a phone use
  // "left", because there a swipe right goes back from anywhere; elsewhere it
  // stays "right".
  direction = "right",
} = {}) {
  const state = useRef(null);
  const timerRef = useRef(null);
  const clickResetTimerRef = useRef(null);
  const suppressClickRef = useRef(false);
  const [offset, setOffset] = useState(0);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const suppressNextClick = useCallback(() => {
    suppressClickRef.current = true;
    if (clickResetTimerRef.current) window.clearTimeout(clickResetTimerRef.current);
    clickResetTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = false;
      clickResetTimerRef.current = null;
    }, 500);
  }, []);

  const consumeSyntheticClick = useCallback(() => {
    if (!suppressClickRef.current) return false;
    suppressClickRef.current = false;
    if (clickResetTimerRef.current) {
      window.clearTimeout(clickResetTimerRef.current);
      clickResetTimerRef.current = null;
    }
    return true;
  }, []);

  useEffect(() => () => {
    clearTimer();
    if (clickResetTimerRef.current) window.clearTimeout(clickResetTimerRef.current);
  }, [clearTimer]);

  const finish = useCallback(() => {
    clearTimer();
    state.current = null;
    setOffset(0);
  }, [clearTimer]);

  const onTouchStart = useCallback((event) => {
    if (!enabled || event.touches?.length !== 1) return;
    // Anything already interactive owns its own tap. In particular, the
    // action trigger is a native <summary>, not a <button>; treating that tap
    // as a row tap deselects the message just before <details> can open.
    if (event.target?.closest?.("button, a, input, textarea, select, summary, details, [role='button'], [contenteditable='true']")) return;

    const touch = event.touches[0];
    suppressClickRef.current = false;
    if (clickResetTimerRef.current) {
      window.clearTimeout(clickResetTimerRef.current);
      clickResetTimerRef.current = null;
    }
    state.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      axis: null,
      handled: false,
      fromBackEdge: touch.clientX <= BACK_EDGE_PX,
    };

    if (typeof onLongPress === "function") {
      timerRef.current = setTimeout(() => {
        const current = state.current;
        if (!current || current.axis === "y") return;
        current.handled = true;
        // A long press that produced a menu should feel like it did something
        // even before the menu paints.
        navigator.vibrate?.(8);
        onLongPress();
        setOffset(0);
      }, LONG_PRESS_MS);
    }
  }, [enabled, onLongPress]);

  const onTouchMove = useCallback((event) => {
    const current = state.current;
    if (!current || event.touches?.length !== 1) return;

    const touch = event.touches[0];
    const dx = touch.clientX - current.startX;
    const dy = touch.clientY - current.startY;

    if (Math.abs(dx) > LONG_PRESS_MOVE_TOLERANCE_PX || Math.abs(dy) > LONG_PRESS_MOVE_TOLERANCE_PX) {
      clearTimer();
    }

    if (current.axis === null) {
      if (Math.abs(dx) < AXIS_LOCK_PX && Math.abs(dy) < AXIS_LOCK_PX) return;
      // Locked once. A gesture that starts as a scroll stays a scroll.
      current.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    }

    if (current.axis !== "x" || current.handled) return;
    if (direction === "right" && current.fromBackEdge) return;
    if (!canReply || typeof onReply !== "function") return;
    const toward = direction === "left" ? -dx : dx;
    if (toward <= 0) {
      setOffset(0);
      return;
    }

    // Resistance past the trigger point: the row keeps responding without
    // sliding off, which is what tells a thumb the gesture has "caught".
    const eased = toward > SWIPE_TRIGGER_PX
      ? SWIPE_TRIGGER_PX + (toward - SWIPE_TRIGGER_PX) * 0.28
      : toward;
    setOffset(Math.min(SWIPE_MAX_PX, eased));
  }, [canReply, clearTimer, direction, onReply]);

  const onTouchEnd = useCallback(() => {
    const current = state.current;
    clearTimer();
    if (!current) {
      setOffset(0);
      return;
    }
    if (!current.handled && current.axis === "x" && offset >= SWIPE_TRIGGER_PX && canReply) {
      navigator.vibrate?.(6);
      onReply?.();
    } else if (!current.handled && current.axis === null && typeof onTap === "function") {
      // Select on touchend instead of waiting for the browser's later
      // synthetic click. This removes the perceptible phone-only tap lag.
      onTap();
    }
    if (current.handled || current.axis !== null || typeof onTap === "function") suppressNextClick();
    finish();
  }, [canReply, clearTimer, finish, offset, onReply, onTap, suppressNextClick]);

  const onTouchCancel = useCallback(() => finish(), [finish]);

  return {
    /** Spread onto the message row element. */
    handlers: enabled
      ? { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel }
      : {},
    /** Live horizontal displacement, for the row transform. */
    offset,
    /** True once the swipe has passed the point where releasing replies. */
    armed: offset >= SWIPE_TRIGGER_PX,
    /** Consume the delayed browser click after a touch gesture or fast tap. */
    consumeSyntheticClick,
  };
}
