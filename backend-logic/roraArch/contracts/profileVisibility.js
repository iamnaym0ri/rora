import * as settingsModel from "../models/settingsModel.js";
import * as socialModel from "../models/socialModel.js";

/**
 * Check if viewerUserId can view targetUserId's profile.
 *
 * Rules:
 *   - "public": anyone can view
 *   - "friends": only friends + self
 *   - "private": only self
 *
 * Returns { allowed: boolean, visibility: string }
 */
export async function canViewUserProfile(viewerUserId, targetUserId) {
  // Self always allowed
  if (viewerUserId === targetUserId) {
    return { allowed: true, visibility: "self" };
  }

  let visibility = "public";
  try {
    const row = await settingsModel.getSettingsRow(targetUserId);
    const stored = row?.settings?.privacy?.profileVisibility;
    if (stored && typeof stored === "string") {
      visibility = stored.toLowerCase();
    }
  } catch {
    // Fail-open: treat as public if settings can't be read
    return { allowed: true, visibility: "public" };
  }

  if (visibility === "public") {
    return { allowed: true, visibility };
  }

  if (visibility === "private") {
    return { allowed: false, visibility };
  }

  // "friends" — check friendship
  if (visibility === "friends") {
    try {
      const friends = await socialModel.myFriends(targetUserId);
      const isFriend = (friends || []).some(
        (f) => Number(f.friend_id) === viewerUserId
      );
      return { allowed: isFriend, visibility };
    } catch {
      // Fail-closed for friends mode: if we can't verify, deny
      return { allowed: false, visibility };
    }
  }

  // Unknown visibility value — treat as public
  return { allowed: true, visibility };
}

/**
 * Build a redacted profile shape for when access is denied.
 */
export function buildRedactedProfile(targetUserId) {
  return {
    id: targetUserId,
    username: null,
    name: null,
    bio: null,
    profilePicture: null,
    bannerPicture: null,
    redacted: true,
    reason: "This profile is not available",
  };
}
