/**
 * Swiping between the inbox overlay's sections (8B Main acceptance §2A).
 *
 * Left goes to the next section, right to the previous one, in the order of
 * the tabs; the first and last sections stop (no wrap). The list follows the
 * finger, then settles on the next section or back where it was. With Reduce
 * Motion nothing slides: a long enough swipe just switches. The tabs stay the
 * way to get anywhere without swiping (keyboard, TalkBack, VoiceOver).
 *
 * Which gestures are sideways at all (the 10 px direction lock, vertical
 * scrolling let go) is `trackSidewaysSwipe` in main/mobile/swipeGestures.js,
 * shared with swipe-back. This file only decides, so it runs in node.
 */
export const SECTION_SWIPE = Object.freeze({
  // A swipe starting this close to either edge of the screen belongs to the
  // phone's back gesture and to the app's own swipe-back (BACK_EDGE_PX there).
  EDGE_GUARD_PX: 32,
  // How far the list must travel to change section, as a share of its width,
  // and never less than this many pixels.
  COMMIT_FRACTION: 0.22,
  COMMIT_MIN_PX: 56,
  // A quick flick changes section with less travel.
  FLICK_SPEED: 0.45,
  FLICK_MIN_PX: 24,
  // Past the first or last section the list moves only this share of the finger.
  BOUNDARY_RESISTANCE: 0.18,
  MAX_OFFSET_FRACTION: 0.9,
});

/** The section a swipe would bring: next for a left swipe, previous for a right one; null at an end. */
export function adjacentSection(index, count, dx) {
  if (!Number.isInteger(index) || count <= 0 || !dx) return null;
  const target = dx < 0 ? index + 1 : index - 1;
  return target >= 0 && target < count ? target : null;
}

/** Whether a touch at `clientX` may start a section swipe. */
export function canStartSectionSwipe({ clientX, viewportWidth, count = 2 } = {}) {
  if (!(count > 1)) return false;
  const x = Number(clientX);
  const width = Number(viewportWidth);
  if (!Number.isFinite(x) || !Number.isFinite(width) || width <= 0) return false;
  return x > SECTION_SWIPE.EDGE_GUARD_PX && x < width - SECTION_SWIPE.EDGE_GUARD_PX;
}

/** How far the list sits under the finger, in px. Zero with Reduce Motion. */
export function sectionSwipeOffset({ dx, index, count, width, reducedMotion = false } = {}) {
  const travel = Number(dx) || 0;
  if (reducedMotion || !travel) return 0;
  const limit = Math.max(1, Number(width) || 0) * SECTION_SWIPE.MAX_OFFSET_FRACTION;
  if (adjacentSection(index, count, travel) == null) return travel * SECTION_SWIPE.BOUNDARY_RESISTANCE;
  return Math.max(-limit, Math.min(limit, travel));
}

/**
 * What a released swipe does: `{ action: "next" | "previous" | "cancel", index }`
 * (`index` is the section to show). `speed` is the finger's speed at release,
 * px/ms, as trackSidewaysSwipe reports it.
 */
export function sectionSwipeDecision({ dx, speed = 0, index, count, width } = {}) {
  const travel = Number(dx) || 0;
  const target = adjacentSection(index, count, travel);
  if (target == null) return { action: "cancel", index };
  const distance = Math.abs(travel);
  const far = distance >= Math.max(SECTION_SWIPE.COMMIT_MIN_PX, (Number(width) || 0) * SECTION_SWIPE.COMMIT_FRACTION);
  const flick = Number(speed) >= SECTION_SWIPE.FLICK_SPEED && distance >= SECTION_SWIPE.FLICK_MIN_PX;
  if (!far && !flick) return { action: "cancel", index };
  return { action: travel < 0 ? "next" : "previous", index: target };
}

/** The section a keyboard key selects (the tabs pattern): arrows step, Home/End jump; null otherwise. */
export function sectionForKey(key, index, count) {
  if (count <= 0) return null;
  if (key === "ArrowRight") return Math.min(count - 1, index + 1);
  if (key === "ArrowLeft") return Math.max(0, index - 1);
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return null;
}
