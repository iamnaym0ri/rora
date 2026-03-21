/**
 * Verse Like Service
 *
 * Public verse likes as popularity signal + recommendation signal.
 * Verse likes are user-level (not subaccount-level) since they
 * represent platform-wide verse appreciation.
 */

import { supabase } from "../../shared/db.js";
import { incrementVerseLikeCount, decrementVerseLikeCount } from "../contracts/verseMetadataRegistry.js";
import { recordEventSafe } from "./verseEventService.js";
import { logger } from "../../shared/logger.js";

/**
 * Toggle a verse like for a user.
 * @returns {{ liked: boolean, likeCount: number }}
 */
export async function toggleVerseLike(req, res) {
  try {
    const userId = req.session.user.id;
    const { verseKey } = req.body;

    if (!verseKey) return res.status(400).json({ error: "verseKey required" });

    // Check existing like
    const { data: existing } = await supabase
      .from("verse_likes")
      .select("user_id")
      .eq("user_id", userId)
      .eq("verse_key", verseKey)
      .maybeSingle();

    if (existing) {
      // Unlike
      await supabase
        .from("verse_likes")
        .delete()
        .eq("user_id", userId)
        .eq("verse_key", verseKey);
      await decrementVerseLikeCount(verseKey);
      recordEventSafe(userId, { verseKey, eventType: "unlike", surface: "verseLike" });

      const count = await getLikeCount(verseKey);
      return res.json({ liked: false, likeCount: count });
    } else {
      // Like
      await supabase
        .from("verse_likes")
        .insert({ user_id: userId, verse_key: verseKey });
      await incrementVerseLikeCount(verseKey);
      recordEventSafe(userId, { verseKey, eventType: "like", surface: "verseLike" });

      const count = await getLikeCount(verseKey);
      return res.json({ liked: true, likeCount: count });
    }
  } catch (err) {
    logger.error({ err, context: "toggleVerseLike" }, "Failed to toggle verse like");
    return res.status(500).json({ error: "Failed to toggle verse like" });
  }
}

/**
 * Get user's liked verses.
 */
export async function getUserVerseLikes(req, res) {
  try {
    const userId = req.session.user.id;

    const { data, error } = await supabase
      .from("verse_likes")
      .select("verse_key, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return res.json({ likes: data || [] });
  } catch (err) {
    logger.error({ err, context: "getUserVerseLikes" }, "Failed to fetch verse likes");
    return res.status(500).json({ error: "Failed to fetch verse likes" });
  }
}

/**
 * Get like count for a verse (used by recommendation system).
 */
async function getLikeCount(verseKey) {
  const { count, error } = await supabase
    .from("verse_likes")
    .select("*", { count: "exact", head: true })
    .eq("verse_key", verseKey);

  if (error) return 0;
  return count || 0;
}

/**
 * Check if user has liked a verse.
 */
export async function hasLiked(userId, verseKey) {
  const { data } = await supabase
    .from("verse_likes")
    .select("user_id")
    .eq("user_id", userId)
    .eq("verse_key", verseKey)
    .maybeSingle();

  return !!data;
}

/**
 * Get verse like counts for multiple verses (for hub/browse display).
 * @param {string[]} verseKeys
 * @returns {Promise<Object<string, number>>}
 */
export async function getVerseLikeCounts(verseKeys) {
  const counts = {};
  for (const key of verseKeys) {
    counts[key] = await getLikeCount(key);
  }
  return counts;
}
