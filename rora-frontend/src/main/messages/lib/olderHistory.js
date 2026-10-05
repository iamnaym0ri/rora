/**
 * Older messages load by themselves (owner, 2026-10-05: no "Load older" button
 * in a conversation). When the reader scrolls to within about a screen of the
 * top of what is loaded, the next older page is asked for, so on a phone the
 * page usually lands before the top is reached; one page at a time, and never
 * while the view is being held after opening, a profile round trip or the
 * previous page (useMessageScroll's settle window, which the reader ends by
 * scrolling).
 *
 * The page lands above the reader. Chrome's scroll anchoring (Android) keeps
 * the message being read in place by itself; WebKit (the iPhone) has none, so
 * the list would jump by the page's height and, back at the top, ask for the
 * next one at once. The message being read is therefore put back where it was
 * (readingAnchor.js), and only when it actually moved, so where the browser
 * already anchored nothing is scrolled twice.
 */

/** At least this far from the top asks for older messages, or the view's height if that is more. */
export const NEAR_TOP_MIN_PX = 480;

export function nearTopDistance(clientHeight) {
  const height = Number(clientHeight);
  return Math.max(NEAR_TOP_MIN_PX, Number.isFinite(height) ? height : 0);
}

/**
 * Whether to ask for the next older page now: there is one to ask for and
 * nothing is being asked already, the view is not being held, and the reader
 * is within `nearTopDistance` of the top.
 */
export function shouldLoadOlder({ canLoadOlder, asking, settling, scrollTop, clientHeight }) {
  if (!canLoadOlder || asking || settling) return false;
  const top = Number(scrollTop);
  return Number.isFinite(top) && top <= nearTopDistance(clientHeight);
}

/** Whether the message being read has moved from where it sat (sub-pixel layout rounding moves nothing). */
export function anchorMoved(currentOffset, anchor) {
  if (currentOffset == null || !anchor || !Number.isFinite(Number(anchor.offset))) return false;
  return Math.abs(Number(currentOffset) - Number(anchor.offset)) >= 1;
}
