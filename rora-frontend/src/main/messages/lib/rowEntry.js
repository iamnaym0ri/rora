// How a new row comes into the conversation (refinement list 02 A4; owner: "not
// clean enough, still too abrupt"). The list makes room smoothly over 220 ms,
// ease-out: the messages above glide up instead of jumping, and the bubble
// fades and rises in (`enterRow`, compositor-driven; see there). Reduced
// motion: the row is there at once and only fades in.
//
// The typing line (TypingIndicator) comes and goes the same way (changeBottom,
// refinement list 03). `animateRowHeight` (a height grown from
// requestAnimationFrame) is kept for what is not at the list's bottom.

export const ROW_ENTER_MS = 220;
// Held at the bottom: within this of it when the row arrives (a reader up in
// the history is left where they are).
export const ROW_ENTER_PINNED_PX = 24;
const RISE_PX = 7;

// While an entry glide runs, the rows on screen are translated down by up to
// the new row's height, and a translated box counts in the list's scrollable
// height. The list's own stick-to-bottom paths (useMessageScroll) must not
// re-pin into that extra space nor take it for "away from the bottom": the
// list is already at its true bottom. They ask `gliding()`.
const glide = { until: 0 };
const clock = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
export const gliding = () => clock() < glide.until;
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

// Refinement list 03 (A1, A3; owner: "flaky … it might be connected to the
// typing indicator"). The list's bottom moves for three reasons: a row enters,
// the typing line shows, the typing line goes. They used to move it two ways at
// once: the row on the compositor (translate), the typing line from
// requestAnimationFrame (height, then scrollTop = scrollHeight every frame).
// After a send the A16's main thread runs long frames, so the typing line's
// steps fought the row's glide (a message from the typer arriving glided by
// its height minus the line's, often ~0, and jerked), and scrollHeight counts
// translated rows, so following it scrolled past the list's true end (a blank
// gap until the glide ended). Now every change at the bottom is laid out at
// once and the list held at its bottom is pinned to its LAYOUT bottom
// (`bottomGap`, which leaves out what translated rows add); what is on screen
// then glides from where it was to where it is, on the compositor
// (`glideScreen`). Two changes in one commit (the typer's message arriving
// as their typing line goes) add up into one glide, with nothing drawn between.

// How far translated (WAAPI `translate`) an element is drawn below its place.
export function translateYOf(el) {
  try {
    const value = typeof getComputedStyle === "function" ? getComputedStyle(el)?.translate : "";
    if (!value || value === "none") return 0;
    const parts = String(value).trim().split(/\s+/);
    return parts.length > 1 ? parseFloat(parts[1]) || 0 : 0;
  } catch {
    return 0;
  }
}

/**
 * How far the list's content goes on below what shows (0 at the bottom), from
 * layout: translated rows (a glide running) add nothing. Falls back to the
 * scroll metrics where there is no layout to read.
 */
export function bottomGap(scroller) {
  if (!scroller) return 0;
  const last = scroller.lastElementChild;
  if (!last || typeof last.getBoundingClientRect !== "function" || typeof scroller.getBoundingClientRect !== "function"
    || typeof getComputedStyle !== "function") {
    return scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
  }
  const view = scroller.getBoundingClientRect();
  const own = getComputedStyle(scroller);
  const lastStyle = getComputedStyle(last);
  const end = last.getBoundingClientRect().bottom - translateYOf(last)
    + (parseFloat(lastStyle.marginBottom) || 0) + (parseFloat(own.paddingBottom) || 0);
  return end - (view.top + (scroller.clientTop || 0) + scroller.clientHeight);
}

/** Holds the list at its layout bottom. */
export function pinToBottom(scroller) {
  if (!scroller) return;
  const gap = bottomGap(scroller);
  if (Math.abs(gap) >= 0.5) scroller.scrollTop = Math.max(0, scroller.scrollTop + gap);
}

// A row entering (or the typing line changing) in the commit now running; the
// typing line reads it in the same commit (rows' ref callbacks run first).
let changedThisCommit = false;
export const rowEnteringNow = () => changedThisCommit;
const markCommit = () => {
  if (changedThisCommit) return;
  changedThisCommit = true;
  const reset = () => { changedThisCommit = false; };
  if (typeof queueMicrotask === "function") queueMicrotask(reset); else Promise.resolve().then(reset);
};

export const ROW_ENTER_EASING = "cubic-bezier(.39, .575, .565, 1)";
const ENTRY_ANIMATION_ID = "rora-row-entry";
// Rows this far beyond the screen still glide (a long glide brings them in).
const GLIDE_REACH_PX = 120;

// A glide waits for the next frame; changes made before then (one commit, or
// two in one task) join it.
let pendingGlide = null;

/**
 * What is on screen glides from `offset` px lower (negative: higher) to where
 * it is now, on the compositor, carrying what an earlier glide has left.
 * Played from the next frame drawn (held at its first frame until then: right
 * after a send the A16's main thread can be busy ~40 ms before that frame).
 * `alsoPlay`: other animations held for the same frame (a bubble's fade).
 */
export function glideScreen(scroller, offset, { duration = ROW_ENTER_MS, frame = (fn) => window.requestAnimationFrame(fn), alsoPlay = [] } = {}) {
  const held = alsoPlay.filter(Boolean);
  held.forEach((animation) => animation.pause?.());
  const joined = scroller && pendingGlide && pendingGlide.scroller === scroller ? pendingGlide : null;
  const animations = joined ? joined.animations : [];
  animations.push(...held);
  const moving = joined ? joined.moving : [];
  if (scroller && Number.isFinite(offset) && Math.abs(offset) >= 0.5) {
    const view = scroller.getBoundingClientRect();
    const reach = Math.abs(offset) + GLIDE_REACH_PX;
    for (const child of [...(scroller.children || [])]) {
      const running = (child.getAnimations?.() || []).filter((animation) => animation.id === ENTRY_ANIMATION_ID);
      const rect = child.getBoundingClientRect();
      if (!(rect.height > 0)) continue;
      const top = rect.top - (running.length ? translateYOf(child) : 0);
      if (!running.length && !(top + rect.height > view.top - reach && top < view.bottom + reach)) continue;
      // A row still gliding carries what it has left into this glide.
      let carried = 0;
      for (const animation of running) {
        const progress = animation.effect?.getComputedTiming?.().progress;
        carried += (Number(animation.entryOffset) || 0) * (1 - (Number.isFinite(progress) ? progress : 0));
        animation.cancel();
        // Still waiting in the glide this one joins: it must not be played.
        for (const list of [animations, moving]) {
          const at = list.indexOf(animation);
          if (at >= 0) list.splice(at, 1);
        }
      }
      const total = offset + carried;
      if (Math.abs(total) < 0.5) continue;
      // `replace` composite, so the compositor can run it (Chrome keeps additive
      // animations on the main thread, where the A16's long frames stall them).
      const animation = child.animate?.(
        [{ translate: `0 ${total}px` }, { translate: "0 0" }],
        { duration, easing: ROW_ENTER_EASING, id: ENTRY_ANIMATION_ID },
      );
      if (!animation) continue;
      animation.entryOffset = total;
      animation.pause?.();
      animations.push(animation);
      moving.push(animation);
    }
  }
  const cancel = () => animations.forEach((animation) => animation.cancel?.());
  if (joined || !animations.length) return cancel;
  const next = { scroller, animations, moving };
  if (scroller) pendingGlide = next;
  // From now until the glide has ended, the list's own re-pins stand down
  // (useMessageScroll asks `gliding()`). At the end the list is held at its
  // bottom once more (a picture in a row may have grown meanwhile), unless
  // the reader took it.
  let taken = false;
  const take = () => { taken = true; };
  const events = ["touchstart", "pointerdown", "wheel"];
  if (scroller) {
    glide.until = Math.max(glide.until, clock() + 1000);
    events.forEach((type) => scroller.addEventListener?.(type, take, { passive: true }));
  }
  frame(() => {
    if (pendingGlide === next) pendingGlide = null;
    animations.forEach((animation) => animation.play?.());
    if (!scroller) return;
    glide.until = Math.max(glide.until - 1000, clock() + duration + 50);
    Promise.all(moving.map((animation) => animation.finished?.catch?.(() => null))).then(() => {
      events.forEach((type) => scroller.removeEventListener?.(type, take));
      if (!taken && moving.length) pinToBottom(scroller);
    });
  });
  return cancel;
}

/**
 * Changes what is at the list's bottom (`apply`: the typing line's height),
 * keeping a list held at its bottom there; what is on screen glides from where
 * it was. Returns true when the list was held at its bottom.
 */
export function changeBottom(scroller, apply, { reduced = false, duration = ROW_ENTER_MS, frame } = {}) {
  const pinned = Boolean(scroller) && bottomGap(scroller) <= ROW_ENTER_PINNED_PX;
  const before = scroller ? scroller.scrollTop : 0;
  apply();
  if (!pinned) return false;
  pinToBottom(scroller);
  if (!reduced) glideScreen(scroller, scroller.scrollTop - before, { duration, ...(frame ? { frame } : {}) });
  return true;
}

/**
 * A new row enters. Call it once per row, before the first paint of the row
 * (a ref callback during the commit).
 *
 * The row is laid out at its full height at once and a list held at its
 * bottom is set to its new layout bottom in the same commit; then what is on
 * screen (the new row included) slides from where it was to where it is
 * (glideScreen). To the eye this is the row's height growing from 0: the
 * messages above glide up and the new row is uncovered from the list's bottom
 * edge. A list that does not fill its screen does not scroll, so only the new
 * row comes in. The bubble fades and rises 7 px over the same 220 ms.
 * Reduced motion: the row is there at once and only fades in.
 */
export function enterRow(el, { scroller = null, reduced = false, duration = ROW_ENTER_MS,
  frame = (fn) => window.requestAnimationFrame(fn) } = {}) {
  if (!el) return () => {};
  const bubble = el.querySelector(":scope > .main-chat-row") || el.lastElementChild;
  const height = el.getBoundingClientRect().height;
  const pinned = Boolean(scroller) && bottomGap(scroller) - height <= ROW_ENTER_PINNED_PX;
  markCommit();
  if (reduced) {
    bubble?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration, easing: "ease-out" });
    if (pinned) pinToBottom(scroller);
    return () => {};
  }
  const rise = bubble?.animate?.(
    [{ opacity: 0, translate: `0 ${RISE_PX}px` }, { opacity: 1, translate: "0 0" }],
    { duration, easing: ROW_ENTER_EASING },
  );
  // A reader up in the history: the row arrives below, out of sight; nothing moves.
  if (!pinned || !(height > 0)) return glideScreen(null, 0, { duration, frame, alsoPlay: [rise] });
  const before = scroller.scrollTop;
  pinToBottom(scroller);
  return glideScreen(scroller, scroller.scrollTop - before, { duration, frame, alsoPlay: [rise] });
}
