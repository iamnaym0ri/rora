/**
 * Profile visual defaults shared across backend contracts/services.
 *
 * Keep this independent to avoid circular imports between profile/privacy
 * and new-account bootstrap modules.
 */

const ENFORCED_DEFAULT_PFP_URL = "https://i.pinimg.com/1200x/d9/9b/34/d99b34f5cdc46e1f8c1fa9166e17d341.jpg";

function normalizeUrl(value) {
  const next = String(value || "").trim();
  if (!next) return "";
  const lowered = next.toLowerCase();
  if (lowered === "null" || lowered === "undefined") return "";
  return next;
}

export const DEFAULT_PROFILE_PICTURE_URL = ENFORCED_DEFAULT_PFP_URL;

export function resolveProfilePicture(value) {
  return normalizeUrl(value) || DEFAULT_PROFILE_PICTURE_URL;
}
