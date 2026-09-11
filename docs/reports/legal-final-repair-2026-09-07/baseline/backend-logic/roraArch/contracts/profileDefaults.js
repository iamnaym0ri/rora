/**
 * Profile visual defaults shared across backend contracts/services.
 *
 * Keep this independent to avoid circular imports between profile/privacy
 * and new-account bootstrap modules.
 */

import { projectMediaUrl } from "../../mediaArch/mediaProjection.js";

const ENFORCED_DEFAULT_PFP_URL = "https://i.pinimg.com/1200x/d9/9b/34/d99b34f5cdc46e1f8c1fa9166e17d341.jpg";

function normalizeUrl(value) {
  const next = String(value || "").trim();
  if (!next) return "";
  const lowered = next.toLowerCase();
  if (lowered === "null" || lowered === "undefined") return "";
  return next;
}

export const DEFAULT_PROFILE_PICTURE_URL = ENFORCED_DEFAULT_PFP_URL;

/**
 * The one place a profile picture becomes a browser value.
 *
 * Every caller shapes an API response, so the projection belongs here rather
 * than at fifteen call sites. It also puts the Media Gateway in front of the
 * single highest-fanout URL in Rora: `user_profiles.profile_picture` is copied
 * by value into notifications.pfp, inbox_events.actor_pfp, saved_content
 * .author_pfp and friend_activity_events.payload, and none of those rows keeps
 * an object key to re-derive it from.
 *
 * The enforced default is a provider URL and is classified as one, so it passes
 * through untouched — as does any other provider or user link that ever lands
 * in this column.
 */
export function resolveProfilePicture(value) {
  return projectMediaUrl(normalizeUrl(value)) || DEFAULT_PROFILE_PICTURE_URL;
}

/**
 * Banner and background live in the same URL-only contract and reach browsers
 * through the same kind of projection. Separate function because they have no
 * enforced default: absent means absent.
 */
export function resolveProfileVisual(value) {
  return projectMediaUrl(normalizeUrl(value)) || null;
}
