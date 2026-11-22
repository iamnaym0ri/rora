// Refinement list 03 part 2 (owner, 22 Nov 2026): "GET /rora/main/content/counts is a 30 s poll: 2,122 a day, 98%
// unchanged". While a Verse's live stats subscription (verse.stats:<verseId>, verses/useVerseLiveStats.js) is open,
// that Verse's counts arrive as events, so the count store's timer is only a fallback: it reads on subscribe, on a
// resync and on resume, and otherwise at most every COVERED_COUNTS_POLL_MS. Where no subscription covers what is shown,
// the 30 s poll stays.
//
// This is the one place the count store asks; the live stats hub registers itself here (no import cycle).

export const COVERED_COUNTS_POLL_MS = 120_000;

let covering = () => false;

export function setVerseStatsCoverage(fn) {
  covering = typeof fn === "function" ? fn : () => false;
}

/** Whether an open Verse's live stats subscription is confirmed and its stream is connected now. */
export function verseStatsCovering() {
  try { return covering() === true; } catch { return false; }
}
