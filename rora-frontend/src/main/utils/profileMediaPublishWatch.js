/**
 * Release 2.2.17 (owner item 21): a newly uploaded profile picture, banner or background is first a pending,
 * still-being-checked slot; the live URL changes only when the media worker publishes it. The owner's profile
 * re-reads on a short backoff while an automatic check is running, and swaps the new pictures in once published.
 */

// 1.5 s, 3 s, 5 s, then every 5 s, for up to about a minute.
const RECHECK_MS = Object.freeze([1500, 3000, 5000]);
export const PROFILE_MEDIA_WATCH_LIMIT_MS = 60_000;

/** Slots the automatic check is still working on. A human review, a refusal or a failure will not publish soon. */
export function checkingProfileSlots(pendingMedia) {
  if (!pendingMedia || typeof pendingMedia !== "object") return [];
  return Object.keys(pendingMedia).filter((slot) => pendingMedia[slot]?.admission?.state === "checking");
}

/** The wait before re-read number `attempt` (0-based), or null once the watch is over. */
export function profileMediaRecheckDelay(attempt, elapsedMs) {
  const delay = RECHECK_MS[Math.min(Math.max(0, attempt), RECHECK_MS.length - 1)];
  return elapsedMs + delay > PROFILE_MEDIA_WATCH_LIMIT_MS ? null : delay;
}

function visualSources(profile) {
  return {
    profilePicture: String(profile?.core?.profilePicture || "").trim(),
    bannerPicture: String(profile?.banner?.bannerPicture || "").trim(),
    backgroundImage: String(profile?.banner?.backgroundImage || "").trim(),
  };
}

/** The pictures a fresh read would change on screen (new, non-empty URLs only), to load before the swap. */
export function changedProfileVisuals(current, next) {
  const before = visualSources(current);
  const after = visualSources(next);
  return [...new Set(Object.keys(after).filter((key) => after[key] && after[key] !== before[key]).map((key) => after[key]))];
}

/**
 * The current profile with only its pictures (and the pending view) taken from a fresh read. Posts, saved items
 * and everything else stay as they are, so a list the owner has scrolled and extended is never cut.
 */
export function withPublishedProfileVisuals(current, next) {
  if (!current || !next) return current;
  const after = visualSources(next);
  const { pendingMedia: _previousPending, ...rest } = current;
  return {
    ...rest,
    core: { ...(current.core || {}), profilePicture: after.profilePicture },
    banner: { ...(current.banner || {}), bannerPicture: after.bannerPicture, backgroundImage: after.backgroundImage },
    ...(next.pendingMedia ? { pendingMedia: next.pendingMedia } : {}),
  };
}
