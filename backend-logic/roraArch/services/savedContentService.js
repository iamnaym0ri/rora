import { accessiblePostReference, filterPostReferences, visiblePostReferences, savedPostId } from "./mainPostAccess.js";
import { readerSavedReferences } from "../../verseArch/recipes/readerSavedProjection.js";
import { signalVersePostStats } from "../../realtimeArch/verseStatsSignal.js";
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

    const sourceId = savedPostId({ content_id: contentId, content_type: contentType });
    const source = sourceId ? await accessiblePostReference(sourceId, userId) : null;
    if (sourceId && !source) return res.status(404).json({ error: 'Content not found' });

    // Check if already saved
    const { data: existing, error: lookupError } = await supabase
      .from("saved_content")
      .select("id")
      .eq("user_id", userId)
      .eq("content_id", String(contentId))
      .eq("content_type", contentType)
      .maybeSingle();
    if (lookupError) throw lookupError;

    if (existing) {
      // Unsave
      const { error: deleteError } = await supabase
        .from("saved_content")
        .delete()
        .eq("id", existing.id)
        .eq("user_id", userId);
      if (deleteError) throw deleteError;

      // A Reader work's save count is these rows (List 02 S1).
      if (contentType === "reader_work") signalVersePostStats(contentId);
      return res.json({ saved: false });
    }

    // Existing Main Saved controls may remove an owned native bookmark. New
    // native saves must use Reader's desired-state API and canonical metadata.
    if (contentType === "reader_work") {
      return res.status(409).json({ code: "native_save_required", error: "Use this Reader work's save endpoint." });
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

    if (source?.verse_type == null && source) {
      row.source_verse_key = null; row.source_subaccount_id = null;
      row.title_snapshot = source.text_content || source.media?.caption || null;
      row.media_snapshot = canonicalizeMediaDeep(source.media);
      row.author_username = null; row.author_pfp = null;
      row.nav_target = { surface: 'post', params: { postId: source.id } };
      // Serialize insertion with author deletion on the canonical parent row.
      // Authorization above still governs which source may be saved; the RPC
      // prevents a delayed insert from retaining a snapshot after it disappears.
      const { data: saved, error } = await supabase.rpc("save_main_content_v1", {
        p_user_id: userId,
        p_post_id: source.id,
        p_content_type: contentType,
        p_title_snapshot: row.title_snapshot,
        p_media_snapshot: row.media_snapshot,
        p_nav_target: row.nav_target,
      });
      if (error) throw error;
      if (!saved) return res.status(404).json({ error: 'Content not found' });
    } else {
      const { error } = await supabase.from("saved_content").insert(row);
      if (error) throw error;
    }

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

    const { items, hasMore } = await savedPage(userId, userId, { limit, before });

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

    const visible = await filterPostReferences(data || [], userId, savedPostId);
    const savedSet = new Set(visible.map((r) => `${r.content_id}:${r.content_type}`));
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
export async function getSavedContentForProfile(userId, { limit = 20, before = null, viewerUserId = null } = {}) {
  return savedPage(userId, viewerUserId, { limit, before });
}

// Scan persisted bookmarks until a full authorized page (plus lookahead) or
// exhaustion. Hidden references must not truncate a page or influence hasMore.
async function savedPage(ownerId, viewerId, { limit, before }) {
  limit = Math.min(100, Math.max(1, Number(limit) || 30));
  const visible = [];
  for (let offset = 0; visible.length <= limit; offset += 100) {
    let query = supabase.from('saved_content').select('*').eq('user_id', ownerId)
      .order('saved_at', { ascending: false }).order('id', { ascending: false }).range(offset, offset + 99);
    if (before) query = query.lt('saved_at', before);
    const { data, error } = await query;
    if (error) throw error;
    const rows = data || [];
    const sources = await visiblePostReferences(rows.map(savedPostId).filter(Boolean), viewerId);
    const readerRows = rows.filter(row => row.content_type === 'reader_work')
      .map(row => sources.get(String(savedPostId(row)))).filter(Boolean);
    const readerReferences = await readerSavedReferences(readerRows, viewerId);
    for (const row of rows) {
      const id = savedPostId(row);
      const post = id ? sources.get(String(id)) : null;
      if (id && !post) continue;
      if (row.content_type === 'reader_work') {
        const reference = readerReferences.get(String(id));
        if (reference && row.source_verse_key === reference.source_verse_key) visible.push({ ...row, ...reference });
        continue;
      }
      const saved = post && post.verse_type == null ? { ...row,
        title_snapshot: post.text_content || post.media?.caption || null,
        media_snapshot: post.media, author_username: null, author_pfp: null,
        source_verse_key: null, source_subaccount_id: null,
        nav_target: { surface: 'post', params: { postId: post.id } },
      } : row;
      // Release 2.2.18 (owner item 5): the post's current counts (the same counters the joined feed shows), so a
      // saved post's likes, comments and shares are today's, not the save-time snapshot's.
      visible.push(post ? { ...saved, live_stats: liveStatsOf(post) } : saved);
    }
    if (rows.length < 100) break;
  }
  return { items: visible.slice(0, limit).map(mapSavedRow), hasMore: visible.length > limit };
}

/**
 * Check saved status for a batch of content IDs (used by content delivery service).
 * @param {number} userId
 * @param {Array<{contentId: string, contentType: string, sourceVerseKey?: string}>} items
 * @returns {Promise<Set<string>>} Set of "contentId:contentType" keys that are saved
 */
export async function checkSavedBatch(userId, items) {
  if (!items.length) return new Set();

  const contentIds = items.map((i) => String(i.contentId));

  const { data, error } = await supabase
    .from("saved_content")
    .select("content_id, content_type, source_verse_key")
    .eq("user_id", userId)
    .in("content_id", contentIds);

  if (error) throw error;
  return new Set((data || []).filter(row => items.some(item => String(item.contentId) === String(row.content_id)
    && item.contentType === row.content_type && (item.sourceVerseKey === undefined || item.sourceVerseKey === row.source_verse_key)))
    .map((r) => `${r.content_id}:${r.content_type}`));
}

function liveStatsOf(post) {
  const count = (value) => { const n = Number(value); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0; };
  return { likeCount: count(post?.like_count), commentCount: count(post?.comment_count), shareCount: count(post?.share_count) };
}

/** 2.2.18 item 5: the snapshot's packet with the post's current counts (the packet the app reads stats from). */
export function withLiveSavedStats(snapshot, live) {
  if (!live || !snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return snapshot;
  const payload = snapshot.packet?.payload;
  if (!payload || typeof payload !== "object") return snapshot;
  return { ...snapshot, packet: { ...snapshot.packet, payload: { ...payload, stats: { ...(payload.stats || {}), ...live } } } };
}

function mapSavedRow(row) {
  return {
    id: row.id,
    contentId: row.content_id,
    contentType: row.content_type,
    sourceVerseKey: row.source_verse_key,
    sourceSubaccountId: row.source_subaccount_id,
    titleSnapshot: row.title_snapshot,
    mediaSnapshot: withLiveSavedStats(projectSavedMediaSnapshot(row.media_snapshot), row.live_stats),
    authorUsername: row.author_username,
    authorPfp: projectMediaUrl(row.author_pfp),
    navTarget: row.nav_target,
    savedAt: row.saved_at,
  };
}
