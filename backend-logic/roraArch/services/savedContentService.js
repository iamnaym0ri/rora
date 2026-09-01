/**
 * Saved Content Service
 *
 * Save/unsave Main-native and verse-origin content.
 * Stores normalized content identity + display metadata snapshot
 * so the saved list renders without re-fetching the original source.
 */

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import {
  canonicalizeMediaDeep,
  canonicalizeMediaUrl,
  projectMediaDeep,
  projectMediaItem,
  projectMediaUrl,
} from "../../mediaArch/mediaProjection.js";

export function projectSavedMediaSnapshot(value, depth = 0) {
  if (depth > 10 || value == null) return value;
  if (Array.isArray(value)) {
    return value.map((entry) => projectSavedMediaSnapshot(entry, depth + 1));
  }
  if (typeof value !== "object") return projectMediaDeep(value);

  const provider = String(value.storageProvider || value.storage_provider || "").trim().toLowerCase();
  const projected = provider && provider !== "supabase" ? value : projectMediaItem(value);
  const out = {};
  for (const [key, entry] of Object.entries(projected)) {
    out[key] = projectSavedMediaSnapshot(entry, depth + 1);
  }
  return projectMediaDeep(out);
}

/**
 * POST /rora/main/saved/toggle
 * Toggle save/unsave for a content item.
 *
 * Body: {
 *   contentId: string,       // post ID or packet ID
 *   contentType: string,     // "main_post" | "main_tweet" | "verse_post" | "verse_media" | etc.
 *   sourceVerseKey?: string, // null for Main-native
 *   sourceSubaccountId?: number,
 *   titleSnapshot?: string,
 *   mediaSnapshot?: object,
 *   authorUsername?: string,
 *   authorPfp?: string,
 *   navTarget?: object       // { verseKey, surface, params } or { surface, params }
 * }
 */
export async function toggleSave(req, res) {
  try {
    const userId = req.session.user.id;
    const { contentId, contentType } = req.body;

    if (!contentId || !contentType) {
      return res.status(400).json({ error: "contentId and contentType required" });
    }

    // Check if already saved
    const { data: existing } = await supabase
      .from("saved_content")
      .select("id")
      .eq("user_id", userId)
      .eq("content_id", String(contentId))
      .eq("content_type", contentType)
      .maybeSingle();

    if (existing) {
      // Unsave
      await supabase
        .from("saved_content")
        .delete()
        .eq("id", existing.id);

      return res.json({ saved: false });
    }

    // Save
    const row = {
      user_id: userId,
      content_id: String(contentId),
      content_type: contentType,
      source_verse_key: req.body.sourceVerseKey || null,
      source_subaccount_id: req.body.sourceSubaccountId || null,
      title_snapshot: req.body.titleSnapshot || null,
      media_snapshot: canonicalizeMediaDeep(req.body.mediaSnapshot || null),
      author_username: req.body.authorUsername || null,
      author_pfp: canonicalizeMediaUrl(req.body.authorPfp || null),
      nav_target: req.body.navTarget || null,
    };

    const { error } = await supabase.from("saved_content").insert(row);
    if (error) throw error;

    return res.json({ saved: true });
  } catch (err) {
    logger.error({ err, context: 'toggleSave' }, 'Failed to toggle save');
    return res.status(500).json({ error: "Failed to toggle save" });
  }
}

/**
 * GET /rora/main/saved
 * Fetch saved content for the current user.
 * Query params: limit (default 30), before (cursor: saved_at ISO timestamp)
 */
export async function getSavedContent(req, res) {
  try {
    const userId = req.session.user.id;
    const limit = parseInt(req.query.limit) || 30;
    const before = req.query.before || null;

    let query = supabase
      .from("saved_content")
      .select("*")
      .eq("user_id", userId)
      .order("saved_at", { ascending: false })
      .limit(limit + 1);

    if (before) {
      query = query.lt("saved_at", before);
    }

    const { data, error } = await query;
    if (error) throw error;

    const hasMore = (data || []).length > limit;
    const items = (data || []).slice(0, limit).map(mapSavedRow);

    return res.json({ items, hasMore });
  } catch (err) {
    logger.error({ err, context: 'getSavedContent' }, 'Failed to fetch saved content');
    return res.status(500).json({ error: "Failed to fetch saved content" });
  }
}

/**
 * GET /rora/main/saved/check
 * Check if specific content items are saved.
 * Query params: ids (comma-separated contentId:contentType pairs)
 * Example: ?ids=123:main_post,aesthetics:verse_post:456
 */
export async function checkSaved(req, res) {
  try {
    const userId = req.session.user.id;
    const idsParam = req.query.ids || "";
    if (!idsParam) return res.json({ saved: {} });

    const pairs = idsParam.split(",").map((p) => {
      const parts = p.split(":");
      return { contentId: parts[0], contentType: parts[1] || "main_post" };
    });

    const contentIds = pairs.map((p) => String(p.contentId));
    const { data, error } = await supabase
      .from("saved_content")
      .select("content_id, content_type")
      .eq("user_id", userId)
      .in("content_id", contentIds);

    if (error) throw error;

    const savedSet = new Set((data || []).map((r) => `${r.content_id}:${r.content_type}`));
    const result = {};
    for (const p of pairs) {
      result[`${p.contentId}:${p.contentType}`] = savedSet.has(`${p.contentId}:${p.contentType}`);
    }

    return res.json({ saved: result });
  } catch (err) {
    logger.error({ err, context: 'checkSaved' }, 'Failed to check saved status');
    return res.status(500).json({ error: "Failed to check saved status" });
  }
}

/**
 * Get saved content for a user visible to a viewer (for profile).
 * Respects privacy: caller must verify visibility before calling.
 */
export async function getSavedContentForProfile(userId, { limit = 20, before = null } = {}) {
  let query = supabase
    .from("saved_content")
    .select("*")
    .eq("user_id", userId)
    .order("saved_at", { ascending: false })
    .limit(limit + 1);

  if (before) query = query.lt("saved_at", before);

  const { data, error } = await query;
  if (error) return { items: [], hasMore: false };

  const hasMore = (data || []).length > limit;
  const items = (data || []).slice(0, limit).map(mapSavedRow);
  return { items, hasMore };
}

/**
 * Check saved status for a batch of content IDs (used by content delivery service).
 * @param {number} userId
 * @param {Array<{contentId: string, contentType: string}>} items
 * @returns {Promise<Set<string>>} Set of "contentId:contentType" keys that are saved
 */
export async function checkSavedBatch(userId, items) {
  if (!items.length) return new Set();

  const contentIds = items.map((i) => String(i.contentId));

  const { data, error } = await supabase
    .from("saved_content")
    .select("content_id, content_type")
    .eq("user_id", userId)
    .in("content_id", contentIds);

  if (error) return new Set();
  return new Set((data || []).map((r) => `${r.content_id}:${r.content_type}`));
}

function mapSavedRow(row) {
  return {
    id: row.id,
    contentId: row.content_id,
    contentType: row.content_type,
    sourceVerseKey: row.source_verse_key,
    sourceSubaccountId: row.source_subaccount_id,
    titleSnapshot: row.title_snapshot,
    mediaSnapshot: projectSavedMediaSnapshot(row.media_snapshot),
    authorUsername: row.author_username,
    authorPfp: projectMediaUrl(row.author_pfp),
    navTarget: row.nav_target,
    savedAt: row.saved_at,
  };
}
