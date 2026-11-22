// How a new row comes into the conversation (refinement list 02 A4; owner: "not
// clean enough, still too abrupt"). The list makes room smoothly over 220 ms,
// ease-out: the messages above glide up instead of jumping, and the bubble
// fades and rises in (`enterRow`, compositor-driven; see there). Reduced
// motion: the row is there at once and only fades in.
//
// The typing line (TypingIndicator) comes and goes with `animateRowHeight`: its
// height grows (or shrinks) from requestAnimationFrame, and a list held at its
// bottom follows in the same frame (height set, then scrollTop).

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
 * (a ref callback during the commit).
 *
 * The A16 showed why the room is made on the compositor: right after a send
 * its main thread runs frames of 50-120 ms, so any growth driven from it moves
 * the list 12-16 px a painted frame. Here the row is laid out at its full
 * height at once and a list held at its bottom is set to its new bottom in
 * the same commit; then the rows on screen (the new one included) slide up
 * from where they were (+height) to 0 with a Web Animations `translate`, which
 * runs on the compositor at the display's rate whatever the main thread does.
 * To the eye this is the row's height growing from 0: the messages above glide
 * up and the new row is uncovered from the list's bottom edge. `composite:
 * "add"` lets two quick entries add up instead of cutting each other short.
 * The bubble fades and rises 7 px over the same 220 ms. Reduced motion: the
 * row is there at once and only fades in.
 */
export const ROW_ENTER_EASING = "cubic-bezier(.39, .575, .565, 1)";

export function enterRow(el, { scroller = null, reduced = false, duration = ROW_ENTER_MS,
  frame = (fn) => window.requestAnimationFrame(fn) } = {}) {
  if (!el) return () => {};
  const bubble = el.querySelector(":scope > .main-chat-row") || el.lastElementChild;
  const height = el.getBoundingClientRect().height;
  const pinned = pinnedTo(scroller, height);
  if (reduced) {
    bubble?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration, easing: "ease-out" });
    if (pinned) scroller.scrollTop = scroller.scrollHeight;
    return () => {};
  }
  // Held at their first frame until the next frame is drawn: after a send the
  // A16's main thread can be busy ~40 ms between this commit and that frame,
  // and a running animation would already be a fifth of the way on when first
  // seen. Played from the first frame drawn, nothing moves before it is seen.
  const animations = [];
  const held = (animation) => { if (animation) { animation.pause?.(); animations.push(animation); } };
  held(bubble?.animate?.(
    [{ opacity: 0, translate: `0 ${RISE_PX}px` }, { opacity: 1, translate: "0 0" }],
    { duration, easing: ROW_ENTER_EASING },
  ));
  const play = () => { if (animations.length) frame(() => animations.forEach((animation) => animation.play?.())); };
  // A reader up in the history: the row arrives below, out of sight; nothing moves.
  if (!pinned || !(height > 0)) { play(); return () => animations.forEach((animation) => animation.cancel?.()); }
  scroller.scrollTop = scroller.scrollHeight;
  const view = scroller.getBoundingClientRect();
  const movers = [...scroller.children].filter((child) => {
    const rect = child.getBoundingClientRect();
    return rect.height > 0 && rect.bottom > view.top - height && rect.top < view.bottom + height;
  });
  movers.forEach((child) => held(child.animate?.(
    [{ translate: `0 ${height}px` }, { translate: "0 0" }],
    { duration, easing: ROW_ENTER_EASING, composite: "add" },
  )));
  play();
  return () => animations.forEach((animation) => animation.cancel?.());
}
