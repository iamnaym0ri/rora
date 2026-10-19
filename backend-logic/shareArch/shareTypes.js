/**
 * Share Type Constants — Public Share Backend Contract
 *
 * The shareable object types in scope for the desktop-first public share
 * system. Any new shareable object type must be added here AND given a
 * resolver, shareability rule, and public payload builder in shareService.
 */

export const SHARE_TYPES = {
  POST: "post",                // Main / tweet-like content (rora_posts where verse_type IS NULL)
  VERSE_POST: "verse-post",    // Aesthetic Verse posts (rora_posts where verse_type IS NOT NULL)
  BOARD: "board",              // Aesthetic Verse boards (verse_boards)
  PROFILE: "profile",          // Rora Main profile pages (user_profiles + rora)
  TRACKER: "tracker",          // Aesthetic Tracker snapshot for one verse seat
                               // (verse_sub_accounts.acc_settings.aesthetic_tracker, keyed by subaccount id)
  VERSE: "verse",              // MAIN-B5 C5-2.04: a Verse, as its card (verses.verse_id)
};

export const SHARE_TYPE_VALUES = new Set(Object.values(SHARE_TYPES));

export function isValidShareType(value) {
  return SHARE_TYPE_VALUES.has(String(value || "").trim().toLowerCase());
}

/**
 * Stable, URL-safe slug from any human string. The slug is purely SEO/cosmetic;
 * the resolver always uses the canonical id.
 */
export function buildSlug(value) {
  const raw = String(value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "");
  const slug = raw
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return slug || "rora";
}
