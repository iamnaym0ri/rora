/**
 * What Android's Back key does once no layer is left to close: step back
 * through history, or minimize Rora at the start of its history.
 *
 * React Router numbers its entries (`state.idx`; 0 is where the app started).
 * An entry written outside it carries no index: a self-Verse's back guard
 * (verseNav.jsx) parks one on top of the Verse. Reading "no index" as "nothing
 * behind" minimized Rora from inside every self-Verse (8B product readiness,
 * A16). With no index, whether anything is behind is the browser's own
 * history length; the step back then reaches the Verse's popstate guard, which
 * keeps the member in the Verse or returns them to a Main deep-link origin, as
 * a swipe back does.
 *
 * Pure (node --test runs it).
 */
export function historyBackAction(state, length) {
  const idx = state?.idx;
  const canGoBack = typeof idx === "number" ? idx > 0 : Number(length) > 1;
  return canGoBack ? "back" : "minimize";
}
