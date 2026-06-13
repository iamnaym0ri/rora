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

/**
 * Default capabilities granted to any verse that uses the standard
 * dm_threads / dm_members / dm_messages tables. Verses that truly
 * don't support DM must explicitly opt out below.
 */
const DM_STANDARD_DEFAULTS = {
  "verse.messaging.summary": "full",
  "verse.messaging.reply": "full",
  "verse.thread.preview": "full",
};

// PHASE-2-NOTE: this map currently hardcodes capabilities for the four
// founder verse types. Phase 2 will make this template-driven.
// Until then, user-created verses will fall through to the
// default/fallback capability tier (DM_STANDARD_DEFAULTS + "unavailable").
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
    "verse.messaging.summary": "full",
    "verse.activity.recent": "partial",
    "verse.boards.list": "unavailable",
    "verse.watchlist.summary": "unavailable",
    "verse.art.recent": "unavailable",
    "verse.messaging.reply": "full",
    "verse.thread.preview": "full",
  },
  tech: {
    "verse.feed.recent": "partial",
    "verse.messaging.summary": "full",
    "verse.activity.recent": "partial",
    "verse.boards.list": "unavailable",
    "verse.projects.list": "unavailable",
    "verse.discussions.recent": "unavailable",
    "verse.messaging.reply": "full",
    "verse.thread.preview": "full",
  },
  car: {
    "verse.feed.recent": "partial",
    "verse.messaging.summary": "full",
    "verse.activity.recent": "partial",
    "verse.boards.list": "unavailable",
    "verse.discovery.featured": "unavailable",
    "verse.spotlight.current": "unavailable",
    "verse.messaging.reply": "full",
    "verse.thread.preview": "full",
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
  if (!verse) {
    // Unknown verse: grant standard DM defaults (opt-in by default)
    return DM_STANDARD_DEFAULTS[dataSourceKey] || "unavailable";
  }
  return verse[dataSourceKey] || DM_STANDARD_DEFAULTS[dataSourceKey] || "unavailable";
}

/**
 * Check if a verse has at least partial capability for a data source.
 *
 * NOTE (Phase 5 — self-verse instance identity): this gate is keyed by the
 * verse TEMPLATE key. For self-verses every instance shares
 * `template_key = aesthetic_club`, so `isCapable("aesthetic_club", …)` answers
 * only "does the self-verse template support this feature?" (the DM tier). It is
 * NOT sufficient to grant/deny a SPECIFIC self-verse instance, because two
 * self-verses share the key. The per-instance grant is bound at the service layer
 * by resolving the viewer's subaccount/membership by `verse_id` and passing the
 * canonical instance ref through `resolveLookIntoCapabilities`
 * (see services/lookIntoInstanceContext.js). Never treat this gate's result as a
 * per-instance authorization for a self-verse.
 *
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
