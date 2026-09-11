export const PROFILE_VERSE_CONTENT_MODEL = "profile_verse_library_v1";

const FRIEND_VISIBLE = Object.freeze(["public", "friends"]);

/**
 * Profile publication is separate from Verse lifecycle/access. `null` means
 * the owner can see every published audience state.
 */
export function profileVerseAudiencesForRelation(relation) {
  if (relation === "self") return null;
  if (relation === "friend") return [...FRIEND_VISIBLE];
  return ["public"];
}

export function canSurfaceProfileVerse(audience, relation) {
  const allowed = profileVerseAudiencesForRelation(relation);
  return allowed == null || allowed.includes(String(audience || "").trim().toLowerCase());
}

export function defaultProfileVerseAudience(visibility) {
  const normalized = String(visibility || "").trim().toLowerCase();
  if (normalized === "public") return "public";
  // This is a Main profile-post visibility tier, not a Verse-membership test.
  // Unlisted/invite-only Verses therefore inherit the narrower Rora-friends
  // profile audience; entering the Verse still uses Verse-native membership.
  if (normalized === "unlisted" || normalized === "invite_only") return "friends";
  return "self";
}
