import { engagementOf } from "../../../main/feed/recipeStats.js";

// Refinement list 03 (owner, I1: "double tap on showcase works within showcase to star them").
//
// A double tap on a work (the wall, the reel, the work view) stars it with the golden burst, and never takes a star
// away: the like route toggles, so a work this device already knows is starred, or whose star a press is still
// settling, only answers with the burst. A work whose star state nobody has told this device is never sent at all
// (the route would toggle it blind). A single tap still opens the work once the double-tap window has passed.

export const SHOWCASE_DOUBLE_TAP_MS = 250;

/** What one double tap does: "star" (send it, with the burst), "burst" (the burst only) or "none". */
export function doubleTapStarAction({ canStar = false, known = false, reacted = false, pending = false } = {}) {
  if (!canStar || !known) return "none";
  if (reacted || pending) return "burst";
  return "star";
}

/** Whether the work itself says if this viewer starred it (contract S1.1 engagement, or an older projection's flag). */
export function workStarKnown(work) {
  const engagement = engagementOf(work?.engagement) || engagementOf(work?.raw?.engagement);
  if (engagement?.stars && typeof engagement.stars === "object") return typeof engagement.stars.byMe === "boolean";
  const raw = work?.raw && typeof work.raw === "object" ? work.raw : {};
  return typeof raw.starredByMe === "boolean" || typeof raw.likedByMe === "boolean";
}

const count = (value) => (typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : null);

/**
 * A runtime work with a published star (postStatsLink's vocabulary: reacted, reactionCount) written into the fields
 * recipeStats.workRecipeStats reads, so every surface of this Showcase (the wall, the reel, a work opened later) shows
 * the same star. The same work object comes back when nothing changes; the server's next read replaces it anyway.
 */
export function patchWorkStar(work, patch) {
  if (!work || !patch) return work;
  const reactionCount = count(patch.reactionCount);
  const reacted = typeof patch.reacted === "boolean" ? patch.reacted : null;
  if (reactionCount === null && reacted === null) return work;
  const raw = work.raw && typeof work.raw === "object" ? work.raw : {};
  const ownEngagement = engagementOf(work.engagement);
  const engagement = ownEngagement || engagementOf(raw.engagement);
  if (engagement?.stars && typeof engagement.stars === "object") {
    const stars = engagement.stars;
    const next = {
      ...stars,
      ...(reactionCount === null ? null : { count: reactionCount }),
      ...(reacted === null ? null : { byMe: reacted }),
    };
    if (next.count === stars.count && next.byMe === stars.byMe) return work;
    const nextEngagement = { ...engagement, stars: next };
    return ownEngagement ? { ...work, engagement: nextEngagement } : { ...work, raw: { ...raw, engagement: nextEngagement } };
  }
  // An older projection (no engagement): its own star flag and count.
  const stats = raw.stats && typeof raw.stats === "object" ? raw.stats : {};
  const nextRaw = { ...raw };
  let changed = false;
  if (reacted !== null && raw.starredByMe !== reacted) { nextRaw.starredByMe = reacted; changed = true; }
  if (reactionCount !== null && stats.starCount !== reactionCount) { nextRaw.stats = { ...stats, starCount: reactionCount }; changed = true; }
  return changed ? { ...work, raw: nextRaw } : work;
}
