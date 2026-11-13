/**
 * Reduced motion (Android "Remove animations", iOS "Reduce Motion": the page's
 * `prefers-reduced-motion: reduce`). With it on, Rora's sheets, overlays and
 * swipe-back do not slide or zoom: they appear and leave at once or with a
 * short fade, and a drag still follows the finger (8B Main closure; the iMac
 * found bottom sheets still rising and sliding with Reduce Motion on). The
 * CSS half is the `prefers-reduced-motion` block at the end of main.css; this
 * is the half that JavaScript moves itself.
 *
 * Android's WebView reads the setting when its process starts, so a change
 * applies from the next launch (8B round 2, measured).
 */
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
// How long an overlay takes to fade out when motion is reduced (main.css uses
// the same .16s for the fade).
export const REDUCED_FADE_MS = 160;

// A Verse's own "Reduce motion" setting (release 2.2.18, owner item 12): the Aesthetic phone shell turns this on
// while it shows with the setting on, and the page carries `data-verse-reduce-motion` for the CSS half.
let verseReducedMotion = false;
export function setVerseReducedMotion(on) {
  verseReducedMotion = Boolean(on);
  try {
    if (typeof document === "undefined") return;
    if (verseReducedMotion) document.documentElement.dataset.verseReduceMotion = "true";
    else delete document.documentElement.dataset.verseReduceMotion;
  } catch { /* no document: nothing to mark */ }
}

export function prefersReducedMotion(target = typeof window !== "undefined" ? window : null) {
  if (verseReducedMotion && (typeof window === "undefined" || target === window)) return true;
  try {
    return Boolean(target?.matchMedia?.(REDUCED_MOTION_QUERY)?.matches);
  } catch {
    return false;
  }
}

/** A slide's duration, or 0 (no slide at all) when motion is reduced. */
export function slideMs(defaultMs, reduced = prefersReducedMotion()) {
  return reduced ? 0 : defaultMs;
}

/** How long an overlay stays mounted while it leaves: its slide, or the short fade. */
export function exitMs(defaultMs, reduced = prefersReducedMotion()) {
  return reduced ? Math.min(defaultMs, REDUCED_FADE_MS) : defaultMs;
}
