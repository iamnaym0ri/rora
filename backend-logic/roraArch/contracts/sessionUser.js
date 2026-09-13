import { validateBirthDate } from "./birthdayPolicy.js";
/**
 * Session User Contract — Shared helper to build the session user object.
 *
 * Used by both register and login to ensure identical session payloads.
 * This is the single source of truth for what lives in req.session.user.
 */

/**
 * Build the session user object from a user row and profile row.
 *
 * @param {{ userRow: Object, profileRow: Object }} params
 * @returns {{ id, username, email, role, pfp, banner, bio, name }}
 */
import { resolveProfilePicture } from "./profileDefaults.js";
import { readAgeStatus } from "./ageRepresentation.js";
import { resolveEmail } from "./protectedFields.js";
import { normalizeBackerBadgeEntitlement } from "./backerBadge.js";
import { readBackerAdsDisabled } from "./backerAdsPreference.js";

export function buildSessionUser({ userRow, profileRow }) {
  const badge = normalizeBackerBadgeEntitlement(userRow || {});
  return {
    id: userRow.id,
    username: userRow.username,
    email: resolveEmail({ row: userRow }),
    role: userRow.role,
    pfp: resolveProfilePicture(profileRow?.profile_picture),
    banner: profileRow?.banner_picture || null,
    bio: profileRow?.bio || "",
    name: userRow.name || null,
    birthdayRequired: !readAgeStatus(userRow).valid || userRow.eligibility_review_required === true,
    eligibilityReviewRequired: userRow.eligibility_review_required === true,
    isBacker: badge.isBacker,
    backerBadgeTier: badge.backerBadgeTier,
    backerAdsDisabled: readBackerAdsDisabled(userRow || {}),
  };
}
