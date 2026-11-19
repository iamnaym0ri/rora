// Release 2.2.19k (owner, H2): "add a automatic reload whenever posts are done getting screened and manual relaod as
// well by swiping down". The one place a Verse's open lists hear that one of its works changed, and the rules for
// telling a work that is still being checked.
//
//   notifyVerseWorkScreened(verseId, postId)  the server's "screening finished" event calls this (wire it when the
//                                             realtime event exists; nothing calls it yet).
//   notifyVerseWorkPosted(verseId, postId)    a composer calls this when a work it posted is confirmed.
//   subscribeVerseWorks(verseId, listener)    a mounted Verse runtime refreshes its list on either.
//
// Pure: no React and no DOM, so it runs under plain node.

const listeners = new Map();

const key = verseId => String(verseId ?? '').trim();

export function subscribeVerseWorks(verseId, listener) {
  const id = key(verseId);
  if (!id || typeof listener !== 'function') return () => {};
  if (!listeners.has(id)) listeners.set(id, new Set());
  const set = listeners.get(id);
  set.add(listener);
  return () => {
    set.delete(listener);
    if (!set.size && listeners.get(id) === set) listeners.delete(id);
  };
}

function notify(verseId, postId, reason) {
  const id = key(verseId);
  const set = listeners.get(id);
  if (!id || !set) return 0;
  const event = { verseId: id, postId: postId == null || postId === '' ? null : String(postId), reason };
  let reached = 0;
  for (const listener of [...set]) {
    try { listener(event); reached += 1; } catch { /* one listener's failure never stops the others */ }
  }
  return reached;
}

/** The server's event (H2c): a work in this Verse finished screening. Returns how many open lists heard it. */
export function notifyVerseWorkScreened(verseId, postId = null) {
  return notify(verseId, postId, 'screened');
}

/** A work this device posted in this Verse is confirmed (H2a). */
export function notifyVerseWorkPosted(verseId, postId = null) {
  return notify(verseId, postId, 'posted');
}

// A work being checked is re-read quietly: after 3 s, 5 s, 8 s, 13 s, 21 s, 34 s, then every 55 s, for about three
// minutes from when the watch began (or the app came back to the front).
export const VERSE_RECHECK_MS = Object.freeze([3000, 5000, 8000, 13000, 21000, 34000, 55000]);
export const VERSE_RECHECK_LIMIT_MS = 180_000;

/** The wait before re-read number `attempt` (0-based), or null once the watch is over. */
export function verseRecheckDelay(attempt, elapsedMs) {
  const delay = VERSE_RECHECK_MS[Math.min(Math.max(0, Math.floor(Number(attempt) || 0)), VERSE_RECHECK_MS.length - 1)];
  return Math.max(0, Number(elapsedMs) || 0) + delay > VERSE_RECHECK_LIMIT_MS ? null : delay;
}

// The owner's view of a work's screening, as the server projects it for the work's own author:
//   Showcase  work.image = { kind: 'unavailable', reason: 'media_held', _moderation: { admission: { state } } } while
//             its picture is checked, and the row's own _moderation (normalizeRuntimeWork keeps it in work.raw);
//   Reader    the post's _moderation (normalizeWork keeps it in work.rawPost).
// States: checking (automatic), awaiting_review (a person), refused, failed, released.
const PROCESSING = new Set(['checking', 'awaiting_review']);

export function workAdmissionState(work) {
  if (!work || typeof work !== 'object') return null;
  const image = work.image && typeof work.image === 'object' ? work.image : null;
  const sources = [
    image?.kind === 'unavailable' ? image._moderation : null,
    work.raw?._moderation, work.rawPost?._moderation, work._moderation,
  ];
  for (const moderation of sources) {
    const state = moderation?.admission?.state;
    if (typeof state === 'string' && state) return state;
  }
  return null;
}

/** Still being checked: it will change by itself, so it shows "Processing" and is re-read until it does. */
export function isWorkProcessing(work) {
  return PROCESSING.has(workAdmissionState(work));
}

/** The ids of the works in `works` that are still being checked, sorted and unique. */
export function processingWorkIds(works) {
  const ids = new Set();
  for (const work of works || []) if (isWorkProcessing(work) && work?.id != null && String(work.id)) ids.add(String(work.id));
  return [...ids].sort();
}
