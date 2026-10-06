import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { trackSidewaysSwipe } from "../mobile/swipeGestures.js";
import { sectionSwipeDecision } from "../inbox/inboxSectionSwipe.js";

/**
 * The sideways tracker when the element under the finger is replaced (8B,
 * Galaxy A16, candidate C5): a sideways swipe on the inbox list, made while
 * the section's first rows were still loading, was lost when they landed.
 * React took the loading row under the finger off the page, and a browser
 * sends the rest of a touch to the element it began on, connected or not, so
 * nothing more reached the list's surface. Every gesture tracker in the app
 * shares trackSidewaysSwipe (inbox sections, swipe-back, profile and Verses).
 *
 * The nodes below are only what the tracker touches. `dispatch` delivers an
 * event as a browser does: to the element the touch began on, then up through
 * that element's ancestors as they are at that moment (none, once it is gone).
 * A 384 px wide list, the A16's layout width; the swipes are the device test's
 * (80 % to 20 % of the width in 180 ms).
 *
 * Run: node --test src/main/contracts/sidewaysSwipeTracker.test.mjs
 */

class Node {
  constructor(name, parent = null) {
    this.name = name;
    this.parentNode = null;
    this.listeners = new Map();
    parent?.append(this);
  }
  append(child) {
    child.parentNode = this;
    return child;
  }
  remove() {
    this.parentNode = null;
  }
  contains(node) {
    for (let at = node; at; at = at.parentNode) if (at === this) return true;
    return false;
  }
  addEventListener(type, handler) {
    const list = this.listeners.get(type) || [];
    if (!list.includes(handler)) list.push(handler);
    this.listeners.set(type, list);
  }
  removeEventListener(type, handler) {
    this.listeners.set(type, (this.listeners.get(type) || []).filter((entry) => entry !== handler));
  }
  listenerCount() {
    return [...this.listeners.values()].reduce((sum, list) => sum + list.length, 0);
  }
}

function dispatch(origin, type, { x = 0, y = 0, at = 0, fingers = 1 } = {}) {
  const lifted = type === "touchend" || type === "touchcancel";
  const event = {
    type,
    target: origin,
    timeStamp: at,
    cancelable: true,
    defaultPrevented: false,
    stopped: false,
    touches: lifted ? [] : Array.from({ length: fingers }, () => ({ clientX: x, clientY: y })),
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() { this.stopped = true; },
  };
  for (let node = origin; node && !event.stopped; node = node.parentNode) {
    for (const handler of [...(node.listeners.get(type) || [])]) handler(event);
  }
  return event;
}

const WIDTH = 384;

// One finger from `from` to `to` in `ms`; `during(step)` runs after the start
// (step 0) and after each move, where a test lands the rows.
function swipe(origin, { from = Math.round(WIDTH * 0.8), to = Math.round(WIDTH * 0.2), y = 300, toY = y, ms = 180, steps = 10, during = () => {} } = {}) {
  dispatch(origin, "touchstart", { x: from, y, at: 0 });
  during(0);
  for (let step = 1; step <= steps; step += 1) {
    const share = step / steps;
    dispatch(origin, "touchmove", { x: Math.round(from + (to - from) * share), y: Math.round(y + (toY - y) * share), at: Math.round(ms * share) });
    during(step);
  }
  dispatch(origin, "touchend", { at: ms });
}

// The inbox: a surface holding the list, the list showing the loading rows.
function inbox() {
  const surface = new Node("surface");
  const list = new Node("list", surface);
  const loading = new Node("loading rows", list);
  const loadingRow = new Node("loading row", loading);
  const seen = { drags: [], releases: [] };
  const stop = trackSidewaysSwipe(surface, {
    canStart: (target, touch) => list.contains(target) && touch.clientX > 32 && touch.clientX < WIDTH - 32,
    onDrag: (dx) => seen.drags.push(dx),
    onRelease: (dx, speed) => seen.releases.push({ dx, speed }),
  });
  // The section's first answer: React takes the loading rows off the page and
  // puts the section's rows in their place.
  const land = () => {
    loading.remove();
    return new Node("row", list);
  };
  return { surface, list, loadingRow, seen, stop, land };
}

test("a sideways swipe on the list is followed to its release (unchanged)", () => {
  const { loadingRow, seen } = inbox();
  swipe(loadingRow);
  assert.equal(seen.releases.length, 1);
  assert.equal(seen.releases[0].dx, Math.round(WIDTH * 0.2) - Math.round(WIDTH * 0.8));
  assert.ok(seen.drags.length > 0);
  assert.deepEqual(sectionSwipeDecision({ ...seen.releases[0], index: 1, count: 6, width: WIDTH }), { action: "next", index: 2 });
});

test("the section's rows landing under the finger mid-swipe no longer lose it", () => {
  const steady = inbox();
  swipe(steady.loadingRow);

  const landing = inbox();
  let landedAt = -1;
  swipe(landing.loadingRow, { during: (step) => { if (step === 3) { landing.land(); landedAt = step; } } });

  assert.equal(landedAt, 3);
  assert.equal(landing.list.contains(landing.loadingRow), false, "the row the touch began on is off the page");
  assert.deepEqual(landing.seen.releases, steady.seen.releases, "the same release as a swipe nothing landed under");
  assert.deepEqual(landing.seen.drags, steady.seen.drags, "the list kept following the finger");
  assert.deepEqual(sectionSwipeDecision({ ...landing.seen.releases[0], index: 1, count: 6, width: WIDTH }), { action: "next", index: 2 });
});

test("rows landing before the direction is known still leave a sideways swipe", () => {
  const { loadingRow, seen, land } = inbox();
  swipe(loadingRow, { during: (step) => { if (step === 0) land(); } });
  assert.equal(seen.releases.length, 1);
  assert.ok(seen.releases[0].dx < -200);
});

test("a vertical start is still let go, rows landing or not, and nothing stays attached", () => {
  const { loadingRow, seen, land } = inbox();
  swipe(loadingRow, { from: 200, to: 204, y: 400, toY: 150, during: (step) => { if (step === 2) land(); } });
  assert.deepEqual(seen, { drags: [], releases: [] });
  assert.equal(loadingRow.listenerCount(), 0);
});

test("each event is handled once, and where it always was while its element is on the page", () => {
  const { surface, loadingRow, seen } = inbox();
  let surfaceMoves = 0;
  surface.addEventListener("touchmove", () => { surfaceMoves += 1; });
  swipe(loadingRow, { steps: 10 });
  assert.equal(surfaceMoves, 10, "every move reached the surface");
  assert.equal(seen.drags.length, 10, "no move was handled twice");

  // Something below the surface that keeps a touch to itself still does.
  const kept = inbox();
  const shield = (event) => event.stopPropagation();
  kept.list.addEventListener("touchmove", shield);
  kept.list.addEventListener("touchend", shield);
  swipe(kept.loadingRow);
  assert.deepEqual(kept.seen, { drags: [], releases: [] });
});

test("a touch is followed only while it lasts", () => {
  const { loadingRow, seen, land } = inbox();
  swipe(loadingRow, { during: (step) => { if (step === 3) land(); } });
  assert.equal(loadingRow.listenerCount(), 0, "nothing left on the row after the release");
  dispatch(loadingRow, "touchend", { at: 400 });
  assert.equal(seen.releases.length, 1, "a stray event on the old row does nothing");

  // The overlay closing mid-swipe (the effect's cleanup) lets go of the row too.
  const closing = inbox();
  dispatch(closing.loadingRow, "touchstart", { x: 300, y: 300, at: 0 });
  dispatch(closing.loadingRow, "touchmove", { x: 260, y: 300, at: 20 });
  closing.land();
  closing.stop();
  assert.equal(closing.loadingRow.listenerCount(), 0);
  dispatch(closing.loadingRow, "touchend", { at: 180 });
  assert.equal(closing.seen.releases.length, 0);
});

test("a touch that may not start a swipe is never followed", () => {
  const { loadingRow, seen } = inbox();
  swipe(loadingRow, { from: 12, to: 200 });
  assert.equal(loadingRow.listenerCount(), 0);
  assert.deepEqual(seen, { drags: [], releases: [] });
});

test("a second finger or a cancelled touch after the rows landed settles the list back", () => {
  const twoFingers = inbox();
  dispatch(twoFingers.loadingRow, "touchstart", { x: 300, y: 300, at: 0 });
  dispatch(twoFingers.loadingRow, "touchmove", { x: 250, y: 300, at: 30 });
  twoFingers.land();
  dispatch(twoFingers.loadingRow, "touchmove", { x: 230, y: 300, at: 45, fingers: 2 });
  assert.deepEqual(twoFingers.seen.releases, [{ dx: 0, speed: 0 }]);
  assert.equal(twoFingers.loadingRow.listenerCount(), 0);

  const cancelled = inbox();
  dispatch(cancelled.loadingRow, "touchstart", { x: 300, y: 300, at: 0 });
  dispatch(cancelled.loadingRow, "touchmove", { x: 250, y: 300, at: 30 });
  cancelled.land();
  dispatch(cancelled.loadingRow, "touchcancel", { at: 60 });
  assert.deepEqual(cancelled.seen.releases, [{ dx: 0, speed: 0 }]);
  assert.deepEqual(sectionSwipeDecision({ dx: 0, speed: 0, index: 1, count: 6, width: WIDTH }), { action: "cancel", index: 1 });
});

// Swipe-back shares the tracker: a page that leaves while the finger is down
// now gets its release, which must not take the user back from somewhere else.
test("swipe-back never goes back from a page that has already left", () => {
  const swipes = readFileSync(new URL("../mobile/swipeGestures.js", import.meta.url), "utf8");
  assert.match(swipes, /const \{ page, element, width, left \} = active;\s*active = null;[\s\S]{0,200}?if \(!element\.isConnected\) \{\s*endSwipe\(element\);\s*return;\s*\}\s*if \(dx > Math\.min\(120/);
});
