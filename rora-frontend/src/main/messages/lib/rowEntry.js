// How a new row comes into the conversation (refinement list 02 A4; owner: "not
// clean enough, still too abrupt"). The list makes room smoothly: the row's
// height grows from 0 over 220 ms, ease-out, so the messages above glide up
// instead of jumping, while the bubble fades and rises in. A list held at its
// bottom follows the growth in the same frame (height set, then scrollTop), so
// the newest line never trails the edge and nothing jitters. Reduced motion:
// the row is there at once and only fades in.
//
// Driven from requestAnimationFrame rather than a CSS height transition: the
// height of each frame has to be known before that frame's scroll is set, and
// a CSS or Web Animations height is only applied after rAF callbacks run (the
// view would trail the growth by one frame). The bubble's fade and rise is a
// Web Animation (compositor only).
//
// The typing line (TypingIndicator) uses the same growth to come and go.

export const ROW_ENTER_MS = 220;
// Held at the bottom: within this of it when the row arrives (a reader up in
// the history is left where they are).
export const ROW_ENTER_PINNED_PX = 24;
const RISE_PX = 7;
const MAX_STEP_MS = 25;

// Ease-out sine: the gentlest ease-out (its steepest point is π/2 times the
// average), so the largest per-frame step of the messages above stays small.
export const easeOutSine = (t) => Math.sin((Math.min(1, Math.max(0, t)) * Math.PI) / 2);

// `extra`: the height of what was just added below and is not counted yet.
const pinnedTo = (scroller, extra = 0) => Boolean(scroller)
  && scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight - extra <= ROW_ENTER_PINNED_PX;

/**
 * Grows (or shrinks) `el` between two heights, keeping `scroller` at its bottom
 * when it was there. The reader touching the list stops the following. Returns
 * a cancel function; `onDone` runs once, also after a cancel.
 */
export function animateRowHeight(el, {
  from,
  to,
  scroller = null,
  duration = ROW_ENTER_MS,
  frame = (fn) => window.requestAnimationFrame(fn),
  cancelFrame = (id) => window.cancelAnimationFrame(id),
  onDone = null,
} = {}) {
  // Held at the bottom is read with the row at its starting height (a row
  // that just arrived is already laid out at its full height).
  el.style.height = `${from}px`;
  let pinned = pinnedTo(scroller);
  let id = 0;
  let last = null;
  let elapsed = 0;
  let done = false;
  const follow = () => { if (pinned && scroller) scroller.scrollTop = scroller.scrollHeight; };
  const release = () => { pinned = false; };
  const events = ["touchstart", "pointerdown", "wheel"];
  events.forEach((type) => scroller?.addEventListener?.(type, release, { passive: true }));
  const finish = () => {
    if (done) return;
    done = true;
    if (id) cancelFrame(id);
    events.forEach((type) => scroller?.removeEventListener?.(type, release));
    el.style.height = "";
    follow();
    onDone?.();
  };
  follow();
  const step = (time) => {
    id = 0;
    if (done) return;
    // The clock moves at most a frame and a half per frame: a main thread
    // busy with the send (a long frame on the A16) delays the growth instead
    // of skipping most of it in one step.
    if (last != null) elapsed += Math.min(Math.max(0, time - last), MAX_STEP_MS);
    last = time;
    const progress = duration > 0 ? elapsed / duration : 1;
    if (progress >= 1) { finish(); return; }
    el.style.height = `${from + (to - from) * easeOutSine(progress)}px`;
    follow();
    id = frame(step);
  };
  id = frame(step);
  return finish;
}

/**
 * A new row enters. Call it once per row, before the first paint of the row
 * (a ref callback during the commit): it measures the row at its full height,
 * then starts it at 0.
 */
export function enterRow(el, { scroller = null, reduced = false, duration = ROW_ENTER_MS, ...timing } = {}) {
  if (!el) return () => {};
  const bubble = el.querySelector(":scope > .main-chat-row") || el.lastElementChild;
  const height = el.getBoundingClientRect().height;
  if (reduced) {
    const keep = pinnedTo(scroller, height);
    bubble?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration, easing: "ease-out" });
    if (keep) scroller.scrollTop = scroller.scrollHeight;
    return () => {};
  }
  bubble?.animate?.(
    [{ opacity: 0, translate: `0 ${RISE_PX}px` }, { opacity: 1, translate: "0 0" }],
    { duration, easing: "cubic-bezier(.39, .575, .565, 1)" },
  );
  if (!(height > 0)) return () => {};
  return animateRowHeight(el, { from: 0, to: height, scroller, duration, ...timing });
}
