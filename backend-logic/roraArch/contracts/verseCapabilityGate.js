/**
 * Verse Capability Gate
 *
 * Static declaration of which verses have which capabilities implemented
 * when accessed from Main. Gates panel data loading and bridge operations
 * to prevent false data for unimplemented verses.
 *
 * Capability levels:
 *   "full"        — Data path fully wired, real data returned
 *   "partial"     — Query executes but data may be sparse
 *   "unavailable" — Feature not yet wired for this verse
 */

const CAPABILITIES = {
  aesthetics: {
    "verse.feed.recent": "full",
    "verse.messaging.summary": "full",
    "verse.activity.recent": "full",
    "verse.boards.list": "full",
    "verse.tracker.summary": "unavailable",
    "verse.messaging.reply": "full",
    "verse.thread.preview": "full",
  },
  anime: {
    "verse.feed.recent": "partial",
    "verse.messaging.summary": "partial",
    "verse.activity.recent": "partial",
    "verse.boards.list": "unavailable",
    "verse.watchlist.summary": "unavailable",
    "verse.art.recent": "unavailable",
    "verse.messaging.reply": "unavailable",
    "verse.thread.preview": "unavailable",
  },
  tech: {
    "verse.feed.recent": "partial",
    "verse.messaging.summary": "partial",
    "verse.activity.recent": "partial",
    "verse.boards.list": "unavailable",
    "verse.projects.list": "unavailable",
    "verse.discussions.recent": "unavailable",
    "verse.messaging.reply": "unavailable",
    "verse.thread.preview": "unavailable",
  },
  car: {
    "verse.feed.recent": "partial",
    "verse.messaging.summary": "partial",
    "verse.activity.recent": "partial",
    "verse.boards.list": "unavailable",
    "verse.discovery.featured": "unavailable",
    "verse.spotlight.current": "unavailable",
    "verse.messaging.reply": "unavailable",
    "verse.thread.preview": "unavailable",
  },
};

/**
 * Get the capability level for a verse + dataSourceKey combination.
 * @param {string} verseKey
 * @param {string} dataSourceKey
 * @returns {"full"|"partial"|"unavailable"}
 */
export function getCapability(verseKey, dataSourceKey) {
  const verse = CAPABILITIES[verseKey];
  if (!verse) return "unavailable";
  return verse[dataSourceKey] || "unavailable";
}

/**
 * Check if a verse has at least partial capability for a data source.
 * @param {string} verseKey
 * @param {string} dataSourceKey
 * @returns {boolean}
 */
export function isCapable(verseKey, dataSourceKey) {
  const level = getCapability(verseKey, dataSourceKey);
  return level === "full" || level === "partial";
}

/**
 * Get all verses that have at least partial capability for a data source.
 * @param {string} dataSourceKey
 * @returns {string[]}
 */
export function getCapableVerses(dataSourceKey) {
  return Object.keys(CAPABILITIES).filter((vk) => isCapable(vk, dataSourceKey));
}

/**
 * Get all registered verse keys in the capability gate.
 * @returns {string[]}
 */
export function getRegisteredVerses() {
  return Object.keys(CAPABILITIES);
}
