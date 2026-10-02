/**
 * Folds bursts of a content-free signal into spaced calls.
 *
 * A realtime doorbell says only "reread", so rings that arrive together need
 * one reread. The first ring is answered at once; while answers are kept
 * `spacingMs` apart, any further rings fold into one trailing call, made with
 * the latest ring's arguments. No ring is dropped, only merged, and a quiet
 * period resets it, so a single ring is never delayed.
 *
 * `cancel()` forgets a trailing call that has not been made, for a
 * subscription that is going away.
 */
export function coalesceRings(ring, {
  spacingMs,
  now = () => Date.now(),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
} = {}) {
  let lastAt = -Infinity;
  let timer = null;
  let pending = null;

  const answer = () => {
    timer = null;
    lastAt = now();
    const args = pending;
    pending = null;
    ring(...args);
  };

  const call = (...args) => {
    pending = args;
    if (timer !== null) return;
    const wait = lastAt + spacingMs - now();
    if (wait <= 0) answer();
    else timer = setTimer(answer, wait);
  };

  call.cancel = () => {
    if (timer !== null) clearTimer(timer);
    timer = null;
    pending = null;
  };

  return call;
}
