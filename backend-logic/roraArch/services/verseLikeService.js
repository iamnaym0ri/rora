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
import { readVerseLikeCount } from "./verseLikeCount.js";

/**
 * Toggle a verse like for a user.
 * @returns {{ liked: boolean, likeCount: number|null, countsUnavailable?: true }}
 */
export async function toggleVerseLike(req, res) {
  try {
    const userId = req.session.user.id;
    const { verseKey } = req.body;

    if (!verseKey) return res.status(400).json({ error: "verseKey required" });

    return res.json(await togglePredefinedVerseLike(userId, verseKey));
  } catch (err) {
    logger.error({ err, context: "toggleVerseLike" }, "Failed to toggle verse like");
    return res.status(500).json({ error: "Failed to toggle verse like" });
  }
}

/**
 * The toggle itself, shared by `POST /verses/like` and the Verse card's like on
 * Rora's own Verses (MAIN-B5 C5-2.08.2: their likes keep this store).
 * @returns {Promise<{ liked: boolean, likeCount: number|null, countsUnavailable?: true }>}
 */
export async function togglePredefinedVerseLike(userId, verseKey) {
  const { data: existing, error: lookupError } = await supabase
    .from("verse_likes")
    .select("user_id")
    .eq("user_id", userId)
    .eq("verse_key", verseKey)
    .maybeSingle();
  if (lookupError) throw lookupError;

  if (existing) {
    // Unlike
    const { error } = await supabase
      .from("verse_likes")
      .delete()
      .eq("user_id", userId)
      .eq("verse_key", verseKey);
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from("verse_likes")
      .insert({ user_id: userId, verse_key: verseKey });
    if (error) throw error;
  }
  const liked = !existing;
  // This metadata cache is advisory; the response counts the authoritative
  // like rows. Its failure cannot undo the committed insert/delete.
  try {
    await (liked ? incrementVerseLikeCount(verseKey) : decrementVerseLikeCount(verseKey));
  } catch {
    logger.warn({ context: "verseLike.metadata" }, "Verse like metadata update unavailable");
  }
  await recordEventSafe(userId, { verseKey, eventType: liked ? "like" : "unlike", surface: "verseLike" });
  const likeCount = await getLikeCount(verseKey);
  return { liked, likeCount, ...(likeCount === null ? { countsUnavailable: true } : {}) };
}

/**
 * Get user's liked verses.
 */
export async function getUserVerseLikes(req, res) {
  try {
    const userId = req.session.user.id;

    // One read hydrates the like state used across the Verse Hub and profile
    // Verse publications. Predefined Verses are keyed by `verse_key`; created
    // Verse instances are keyed by `verse_id`, so neither identity is folded
    // into the other.
    const [predefinedResult, instanceResult] = await Promise.all([
      supabase
        .from("verse_likes")
        .select("verse_key, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),
      supabase
        .from("profile_verse_likes")
        .select("verse_id, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),
    ]);

    if (predefinedResult.error) throw predefinedResult.error;
    if (instanceResult.error) throw instanceResult.error;

    const likes = [
      ...(predefinedResult.data || []).map((row) => ({ ...row, kind: "predefined" })),
      ...(instanceResult.data || []).map((row) => ({ ...row, kind: "instance" })),
    ].sort((left, right) => (
      new Date(right.created_at || 0).getTime() - new Date(left.created_at || 0).getTime()
    ));

    return res.json({ likes });
  } catch (err) {
    logger.error({ err, context: "getUserVerseLikes" }, "Failed to fetch verse likes");
    return res.status(500).json({ error: "Failed to fetch verse likes" });
  }
}

/**
 * Get like count for a verse (used by recommendation system).
 */
async function getLikeCount(verseKey) {
  return readVerseLikeCount(() => supabase
    .from("verse_likes")
    .select("*", { count: "exact", head: true })
    .eq("verse_key", verseKey), "verseLike.count");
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
 * @returns {Promise<Object<string, number|null>>}
 */
export async function getVerseLikeCounts(verseKeys) {
  const counts = {};
  for (const key of verseKeys) {
    counts[key] = await getLikeCount(key);
  }
  return counts;
}
