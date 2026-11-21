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
// Refinement list 01 (owner, 21 Nov 2026): a hold shows itself. After a short pause (so a tap or the start of a
// scroll shows nothing) the row eases down and brightens until the menu opens, then settles back (MessageRow).
export const HOLD_FEEDBACK_DELAY_MS = 120;
export const HOLD_SETTLE_MS = 220;
// Everything that owns its own tap. A row's shared-post card is one of these (it opens the post), but it is marked
// `data-row-gesture="card"`: a swipe or a hold started on it is still the row's (refinement list 01, item 6).
const OWN_TAP_SELECTOR = "button, a, input, textarea, select, summary, details, [role='button'], [contenteditable='true']";

/** Whether a touch that starts on `target` may start the row's swipe and hold: null (no), "row" or "card". */
export function rowGestureOrigin(target) {
  if (!target || typeof target.closest !== "function") return "row";
  const control = target.closest(OWN_TAP_SELECTOR);
  if (!control) return "row";
  // A card's own carousel keeps its sideways swipe, and a control inside the card keeps its tap.
  if (control.matches('[data-row-gesture="card"]') && !target.closest("[data-message-carousel]")) return "card";
  return null;
}

// Refinement list 01 (owner, 21 Nov 2026): while a hold builds, the row eases to 97% and brightens a little; as the
// menu opens it settles back. Reduced motion keeps the brighten only. Inline, because a surface's own row rules
// (Rora's phone DM rows) set the row's transition at a weight a shared stylesheet should not outbid. Lifted above
// its neighbours while it moves, so the opening menu is never painted under the next row.
const HOLD_EASE = "cubic-bezier(.2, .7, .2, 1)";
export function holdRowStyle(hold, reducedMotion) {
  if (hold === "press") {
    return {
      ...(reducedMotion ? {} : { transform: "scale(.97)" }),
      filter: "brightness(1.15)",
      transition: `transform .3s ${HOLD_EASE}, filter .3s ease, background-color .16s ease`,
      zIndex: 30,
    };
  }
  if (hold === "settle") {
    return { transition: `transform .2s ${HOLD_EASE}, filter .2s ease, background-color .16s ease`, zIndex: 30 };
  }
  return null;
}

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
  const blockCardClickRef = useRef(false);
  const holdTimerRef = useRef(null);
  const lastTouchRef = useRef(0);
  const [offset, setOffset] = useState(0);
  const [hold, setHold] = useState(null);

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const holdRef = useRef(null);
  const setHoldState = useCallback((next) => {
    holdRef.current = next;
    setHold(next);
  }, []);

  // Ends the hold feedback: a row that was pressed settles back, then lets go of the settle.
  const releaseHold = useCallback(() => {
    clearHoldTimer();
    if (holdRef.current === null) return;
    setHoldState("settle");
    holdTimerRef.current = setTimeout(() => {
      holdTimerRef.current = null;
      setHoldState(null);
    }, HOLD_SETTLE_MS);
  }, [clearHoldTimer, setHoldState]);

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

  // A card's own click (it opens the shared post) is swallowed once after a swipe or a hold that started on it.
  const consumeCardClick = useCallback(() => {
    if (!blockCardClickRef.current) return false;
    blockCardClickRef.current = false;
    return true;
  }, []);

  // A touch is under way, or ended a moment ago (Android's long-press contextmenu can arrive around touchend).
  const touchRecently = useCallback(() => state.current !== null || Date.now() - lastTouchRef.current < 1200, []);

  useEffect(() => () => {
    clearTimer();
    clearHoldTimer();
    if (clickResetTimerRef.current) window.clearTimeout(clickResetTimerRef.current);
  }, [clearHoldTimer, clearTimer]);

  const finish = useCallback(() => {
    clearTimer();
    releaseHold();
    state.current = null;
    setOffset(0);
  }, [clearTimer, releaseHold]);

  const onTouchStart = useCallback((event) => {
    if (!enabled || event.touches?.length !== 1) return;
    lastTouchRef.current = Date.now();
    // Anything already interactive owns its own tap. In particular, the
    // action trigger is a native <summary>, not a <button>; treating that tap
    // as a row tap deselects the message just before <details> can open.
    // A shared-post card is the exception: its tap stays the card's (it opens
    // the post), but a swipe or hold started on it is the row's.
    const origin = rowGestureOrigin(event.target);
    if (!origin) return;

    const touch = event.touches[0];
    suppressClickRef.current = false;
    blockCardClickRef.current = false;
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
      fromCard: origin === "card",
    };

    if (typeof onLongPress === "function") {
      clearHoldTimer();
      holdTimerRef.current = setTimeout(() => {
        holdTimerRef.current = null;
        const current = state.current;
        if (current && !current.handled && current.axis === null) setHoldState("press");
      }, HOLD_FEEDBACK_DELAY_MS);
      timerRef.current = setTimeout(() => {
        const current = state.current;
        if (!current || current.axis === "y") return;
        current.handled = true;
        // A long press that produced a menu should feel like it did something
        // even before the menu paints.
        navigator.vibrate?.(8);
        releaseHold();
        onLongPress();
        setOffset(0);
      }, LONG_PRESS_MS);
    }
  }, [clearHoldTimer, enabled, onLongPress, releaseHold, setHoldState]);

  const onTouchMove = useCallback((event) => {
    const current = state.current;
    if (!current || event.touches?.length !== 1) return;

    const touch = event.touches[0];
    const dx = touch.clientX - current.startX;
    const dy = touch.clientY - current.startY;

    if (Math.abs(dx) > LONG_PRESS_MOVE_TOLERANCE_PX || Math.abs(dy) > LONG_PRESS_MOVE_TOLERANCE_PX) {
      clearTimer();
      if (!current.handled) releaseHold();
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
  }, [canReply, clearTimer, direction, onReply, releaseHold]);

  const onTouchEnd = useCallback(() => {
    const current = state.current;
    clearTimer();
    lastTouchRef.current = Date.now();
    if (!current) {
      setOffset(0);
      return;
    }
    if (!current.handled && current.axis === "x" && offset >= SWIPE_TRIGGER_PX && canReply) {
      navigator.vibrate?.(6);
      onReply?.();
    } else if (!current.handled && current.axis === null && !current.fromCard && typeof onTap === "function") {
      // Select on touchend instead of waiting for the browser's later
      // synthetic click. This removes the perceptible phone-only tap lag.
      // A tap on a shared-post card is left to the card: it opens the post.
      onTap();
    }
    if (current.fromCard) {
      if (current.handled || current.axis !== null) {
        blockCardClickRef.current = true;
        window.setTimeout(() => { blockCardClickRef.current = false; }, 500);
      }
    } else if (current.handled || current.axis !== null || typeof onTap === "function") suppressNextClick();
    finish();
  }, [canReply, clearTimer, finish, offset, onReply, onTap, suppressNextClick]);

  const onTouchCancel = useCallback(() => { lastTouchRef.current = Date.now(); finish(); }, [finish]);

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
    /** Consume a shared-post card's click after a swipe or hold that started on it. */
    consumeCardClick,
    /** "press" while a hold is building, "settle" as it lets go (the menu opening), else null. */
    hold,
    /** Whether a touch is under way or just ended (a touch's contextmenu is the OS hold menu). */
    touchRecently,
  };
}
