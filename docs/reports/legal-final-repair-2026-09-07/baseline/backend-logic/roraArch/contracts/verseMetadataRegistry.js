// SELF-VERSE REBUILD — Phase 1 Boundary Banner
// Owner: predefined-only
// Policy: 100% predefined-keyed metadata (browse/discover/featured catalog). Every function keys on `verse_key` (the predefined template key). No self-verse caller may use this as a data source.
// Future-phase repair: Phase 7 (main-system instance-aware logic) — main-hub consumers stop pretending this serves self verses. The registry itself stays predefined-only.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md

/**
 * Verse Metadata Registry
 *
 * Formal registry for verse identity, display, and capability metadata.
 * Backed by the `verse_metadata` DB table with an in-memory cache layer.
 *
 * Used by: Verse Hub, Browse Mode, Recommendation Widgets,
 * Joined-Verse Feed Renderer Selection, Look Into Widgets,
 * Subaccount Cockpit Identity Framing.
 */

import { supabase } from "../../shared/db.js";
import { resolvePublicStorageUrl, resolveVerseVisuals, appendCacheBuster } from "../../shared/storageUrl.js";
import { logger } from "../../shared/logger.js";

// --- In-memory cache ---
let _cache = null;
let _cacheBuiltAt = 0;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * @typedef {Object} VerseMetadataEntry
 * @property {string} verseKey           - Primary key (e.g., "aesthetics")
 * @property {string} displayName        - Human-readable name
 * @property {string} [description]      - Short description
 * @property {string} fontClass          - CSS font/style class
 * @property {string} [heroImageUrl]     - Hero image for hub/browse
 * @property {string} [heroBackgroundUrl] - Hero background
 * @property {string} [iconUrl]          - Small icon
 * @property {string} [accentColor]      - Primary accent color
 * @property {string} status             - "active" | "beta" | "coming_soon" | "archived"
 * @property {number} popularityScore    - Computed popularity
 * @property {number} memberCount        - Current member count
 * @property {number} likeCount          - Public likes count
 * @property {number} recommendationWeight - Weight in recommendation algorithm
 * @property {Object} browseMetadata     - Metadata for browse/discovery mode
 * @property {Object} joinedMetadata     - Metadata for joined-verse experiences
 * @property {Object} displayMetadata    - Display customization metadata
 * @property {Object} fallbackConfig     - Fallback assets if missing
 */

/**
 * Load all verse metadata from DB (with cache).
 * @returns {Promise<Map<string, VerseMetadataEntry>>}
 */
export async function getAllVerseMetadata() {
  const now = Date.now();
  if (_cache && now - _cacheBuiltAt < CACHE_TTL_MS) return _cache;

  const { data, error } = await supabase
    .from("verse_metadata")
    .select("*")
    .order("verse_key");

  if (error) {
    logger.error({ err: error, context: 'verseMetadataRegistry.fetch' }, 'Failed to fetch verse metadata');
    if (_cache) return _cache; // stale cache better than nothing
    return new Map();
  }

  _cache = new Map();
  for (const row of data) {
    _cache.set(row.verse_key, mapRow(row));
  }
  _cacheBuiltAt = now;
  return _cache;
}

/**
 * Get metadata for a single verse.
 * @param {string} verseKey
 * @returns {Promise<VerseMetadataEntry|null>}
 */
export async function getVerseMetadata(verseKey) {
  const all = await getAllVerseMetadata();
  return all.get(verseKey) || null;
}

/**
 * Get metadata for multiple verses.
 * @param {string[]} verseKeys
 * @returns {Promise<VerseMetadataEntry[]>}
 */
export async function getVerseMetadataBatch(verseKeys) {
  const all = await getAllVerseMetadata();
  return verseKeys.map((k) => all.get(k)).filter(Boolean);
}

/**
 * Get all active/beta verses for browse mode.
 * @returns {Promise<VerseMetadataEntry[]>}
 */
export async function getBrowsableVerses() {
  const all = await getAllVerseMetadata();
  return [...all.values()].filter(
    (v) => v.status === "active" || v.status === "beta"
  );
}

/**
 * Update verse metadata (admin-level).
 * @param {string} verseKey
 * @param {Partial<VerseMetadataEntry>} patch
 */
export async function updateVerseMetadata(verseKey, patch) {
  const dbPatch = {};
  if (patch.displayName !== undefined) dbPatch.display_name = patch.displayName;
  if (patch.description !== undefined) dbPatch.description = patch.description;
  if (patch.fontClass !== undefined) dbPatch.font_class = patch.fontClass;
  if (patch.heroImageUrl !== undefined) dbPatch.hero_image_url = patch.heroImageUrl;
  if (patch.heroBackgroundUrl !== undefined) dbPatch.hero_background_url = patch.heroBackgroundUrl;
  if (patch.iconUrl !== undefined) dbPatch.icon_url = patch.iconUrl;
  if (patch.accentColor !== undefined) dbPatch.accent_color = patch.accentColor;
  if (patch.status !== undefined) dbPatch.status = patch.status;
  if (patch.browseMetadata !== undefined) dbPatch.browse_metadata = patch.browseMetadata;
  if (patch.joinedMetadata !== undefined) dbPatch.joined_metadata = patch.joinedMetadata;
  if (patch.displayMetadata !== undefined) dbPatch.display_metadata = patch.displayMetadata;
  if (patch.fallbackConfig !== undefined) dbPatch.fallback_config = patch.fallbackConfig;
  if (patch.assets !== undefined) dbPatch.assets = patch.assets;
  dbPatch.updated_at = new Date().toISOString();

  const { error } = await supabase
    .from("verse_metadata")
    .update(dbPatch)
    .eq("verse_key", verseKey);

  if (error) {
    logger.error({ err: error, context: 'verseMetadataRegistry.update' }, 'Failed to update verse metadata');
    throw error;
  }

  // Invalidate cache
  _cache = null;
}

/**
 * Invalidate the in-memory metadata cache.
 * Call after any mutation to verse_metadata that should be reflected immediately.
 */
export function invalidateMetadataCache() {
  _cache = null;
}

/**
 * Bump (or set) the cacheBuster value in a verse's assets JSONB.
 * @param {string} verseKey
 * @param {{ bump?: boolean, set?: number|string }} opts
 * @returns {Promise<{ cacheBuster: number, assets: Object }>}
 */
export async function bumpCacheBuster(verseKey, { bump, set } = {}) {
  const { data: row, error: fetchErr } = await supabase
    .from("verse_metadata")
    .select("assets")
    .eq("verse_key", verseKey)
    .maybeSingle();

  if (fetchErr) throw fetchErr;
  if (!row) throw new Error(`Verse not found: ${verseKey}`);

  const assets = row.assets && typeof row.assets === "object" ? row.assets : {};
  let newCb;

  if (set !== undefined && set !== null) {
    newCb = typeof set === "number" ? set : Number(set) || 1;
  } else {
    const current = Number(assets.cacheBuster) || 0;
    newCb = current + 1;
  }

  assets.cacheBuster = newCb;

  const { error: updateErr } = await supabase
    .from("verse_metadata")
    .update({ assets, updated_at: new Date().toISOString() })
    .eq("verse_key", verseKey);

  if (updateErr) throw updateErr;

  _cache = null; // invalidate immediately
  return { cacheBuster: newCb, assets };
}

/**
 * Increment like count for a verse (called after verse_likes insert).
 */
export async function incrementVerseLikeCount(verseKey) {
  // Use raw SQL via RPC or manual increment
  const meta = await getVerseMetadata(verseKey);
  if (!meta) return;
  await supabase
    .from("verse_metadata")
    .update({ like_count: (meta.likeCount || 0) + 1, updated_at: new Date().toISOString() })
    .eq("verse_key", verseKey);
  _cache = null;
}

/**
 * Decrement like count for a verse.
 */
export async function decrementVerseLikeCount(verseKey) {
  const meta = await getVerseMetadata(verseKey);
  if (!meta) return;
  await supabase
    .from("verse_metadata")
    .update({ like_count: Math.max(0, (meta.likeCount || 0) - 1), updated_at: new Date().toISOString() })
    .eq("verse_key", verseKey);
  _cache = null;
}

/**
 * Refresh member counts from verse_sub_accounts.
 */
export async function refreshMemberCounts() {
  const { data, error } = await supabase
    .from("verse_sub_accounts")
    .select("versetype")
    .is("deactivated_at", null);

  if (error) return;

  const counts = {};
  for (const row of data) {
    counts[row.versetype] = (counts[row.versetype] || 0) + 1;
  }

  for (const [key, count] of Object.entries(counts)) {
    await supabase
      .from("verse_metadata")
      .update({ member_count: count, updated_at: new Date().toISOString() })
      .eq("verse_key", key);
  }
  _cache = null;
}

/**
 * Get browse-mode stats for a verse.
 * Computes real-time stats from available data sources.
 *
 * @typedef {Object} BrowseStats
 * @property {number} likeCount          - Public verse likes
 * @property {number} memberCount        - Active members
 * @property {number} recentPostCount    - Posts in the last 7 days
 * @property {number} activeUserCount    - Users with activity in the last 7 days
 * @property {string} description        - Verse description
 * @property {string} tagline            - Browse tagline
 * @property {string} category           - Browse category
 * @property {string} status             - Verse status
 * @property {Object} fallbackConfig     - Fallback asset config
 */
export async function getBrowseStats(verseKey) {
  const meta = await getVerseMetadata(verseKey);
  if (!meta) return null;

  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();

  // Recent posts count (verse posts in last 7 days)
  const { count: recentPostCount } = await supabase
    .from("rora_posts")
    .select("*", { count: "exact", head: true })
    .eq("verse_type", verseKey)
    .gte("created_at", weekAgo);

  // Active users count (unique subaccounts with feed events in last 7 days)
  const { data: recentEvents } = await supabase
    .from("verse_feed_events")
    .select("subaccount_id")
    .eq("verse_type", verseKey)
    .gte("created_at", weekAgo);

  const activeUserCount = recentEvents
    ? new Set(recentEvents.map((e) => e.subaccount_id)).size
    : 0;

  return {
    verseKey: meta.verseKey,
    displayName: meta.displayName,
    description: meta.description || "No description available",
    tagline: meta.browseMetadata?.tagline || meta.description || "",
    category: meta.browseMetadata?.category || "general",
    status: meta.status,
    likeCount: meta.likeCount || 0,
    memberCount: meta.memberCount || 0,
    recentPostCount: recentPostCount || 0,
    activeUserCount,
    heroImageUrl: meta.heroImageUrl || meta.fallbackConfig?.hero_image || null,
    heroBackgroundUrl: meta.heroBackgroundUrl || meta.fallbackConfig?.hero_background || null,
    iconUrl: meta.iconUrl || meta.fallbackConfig?.icon || null,
    fontClass: meta.fontClass,
    accentColor: meta.accentColor,
    fallbackConfig: meta.fallbackConfig,
  };
}

/**
 * Get browse stats for all browsable verses.
 * @returns {Promise<BrowseStats[]>}
 */
export async function getAllBrowseStats() {
  const browsable = await getBrowsableVerses();
  const stats = [];
  for (const v of browsable) {
    const s = await getBrowseStats(v.verseKey);
    if (s) stats.push(s);
  }
  return stats;
}

/**
 * Resolve asset URL with fallback.
 */
export function resolveAsset(entry, assetKey) {
  const direct = entry[assetKey];
  if (direct) return direct;
  const fallbackMap = entry.fallbackConfig || {};
  const fallbackKey = assetKey
    .replace("Url", "")
    .replace(/([A-Z])/g, "_$1")
    .toLowerCase()
    .replace(/^_/, "");
  return fallbackMap[fallbackKey] || null;
}

// --- Internal ---

function mapRow(row) {
  const assets = row.assets && typeof row.assets === "object" ? row.assets : {};
  const visuals = resolveVerseVisuals(assets);
  const cb = assets.cacheBuster;

  // Resolve hero/background URLs: assets-resolved (already cache-busted) > scalar column (cache-bust if storage URL) > fallback
  const heroImageUrl = visuals.heroUrl || maybeBust(row.hero_image_url, cb) || null;
  const heroBackgroundUrl = visuals.backgroundUrl || maybeBust(row.hero_background_url, cb) || null;

  return {
    verseKey: row.verse_key,
    displayName: row.display_name,
    description: row.description,
    fontClass: row.font_class || "default",
    heroImageUrl,
    heroBackgroundUrl,
    iconUrl: row.icon_url,
    accentColor: row.accent_color,
    status: row.status,
    isPublic: row.is_public !== false,
    isEnabled: row.is_enabled !== false,
    tags: Array.isArray(row.tags) ? row.tags : [],
    popularityScore: Number(row.popularity_score || 0),
    memberCount: row.member_count || 0,
    likeCount: row.like_count || 0,
    recommendationWeight: Number(row.recommendation_weight || 1),
    browseMetadata: row.browse_metadata || {},
    joinedMetadata: row.joined_metadata || {},
    displayMetadata: row.display_metadata || {},
    fallbackConfig: row.fallback_config || {},
    assets,
    visuals,
  };
}

/** Apply cache-buster to a URL only if it looks like a Supabase storage URL */
function maybeBust(url, cb) {
  if (!url) return null;
  if (url.includes("/storage/v1/object/public/")) return appendCacheBuster(url, cb);
  return url;
}
