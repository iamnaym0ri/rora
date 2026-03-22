/**
 * Verse Metadata — Frontend Config
 *
 * Static fallback metadata for verses. Used when the API hasn't been
 * fetched yet, or as defaults merged with server data.
 *
 * The API endpoint GET /rora/main/verses/metadata returns the live version.
 */

import { VERSE_READINESS } from "../utils/verseAvailability.js";

export const VERSE_METADATA = {
  aesthetics: {
    verseKey: "aesthetics",
    displayName: "Aesthetic Verse",
    fontClass: "verse-font-aesthetics",
    accentColor: null,
    iconUrl: null,
    description: "Visual aesthetics, style curation, and creative expression",
    readiness: VERSE_READINESS.aesthetics,
    status: "beta",
    browseMetadata: { tagline: "Curate your visual identity", category: "creative" },
  },
  tech: {
    verseKey: "tech",
    displayName: "Tech Verse",
    fontClass: "verse-font-tech",
    accentColor: null,
    iconUrl: null,
    description: "Technology discussions, projects, and knowledge sharing",
    readiness: VERSE_READINESS.tech,
    status: "coming_soon",
    browseMetadata: { tagline: "Build and share knowledge", category: "knowledge" },
  },
  anime: {
    verseKey: "anime",
    displayName: "Anime Verse",
    fontClass: "verse-font-anime",
    accentColor: null,
    iconUrl: null,
    description: "Anime community, watchlists, and fan content",
    readiness: VERSE_READINESS.anime,
    status: "coming_soon",
    browseMetadata: { tagline: "Your anime universe", category: "entertainment" },
  },
  car: {
    verseKey: "car",
    displayName: "Car Verse",
    fontClass: "verse-font-car",
    accentColor: null,
    iconUrl: null,
    description: "Automotive culture, builds, and community",
    readiness: VERSE_READINESS.car,
    status: "coming_soon",
    browseMetadata: { tagline: "Drive the culture", category: "lifestyle" },
  },
};

/**
 * Get metadata for a verse, with fallback to static config.
 * @param {string} verseKey
 * @param {Object} [serverMetadata] - Server-fetched metadata map
 */
export function getVerseDisplayMeta(verseKey, serverMetadata = null) {
  const server = serverMetadata?.[verseKey];
  const fallback = VERSE_METADATA[verseKey];
  if (server) return { ...fallback, ...server };
  return fallback || { verseKey, displayName: verseKey, fontClass: "default" };
}

/**
 * Resolve an asset URL with fallback.
 */
export function resolveVerseAsset(metadata, assetKey, fallbackUrl = null) {
  return metadata?.[assetKey] || fallbackUrl;
}
