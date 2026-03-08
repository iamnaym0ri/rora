import { supabase } from "../../shared/db.js";

/**
 * Check if a block exists in either direction between two users.
 * Returns true if either user has blocked the other.
 */
export async function isBlocked(userIdA, userIdB) {
  const { data, error } = await supabase
    .from("user_blocks")
    .select("id")
    .or(
      `and(user_id.eq.${userIdA},blocked_user_id.eq.${userIdB}),and(user_id.eq.${userIdB},blocked_user_id.eq.${userIdA})`
    )
    .limit(1);

  if (error) throw error;
  return (data || []).length > 0;
}

/**
 * Check if userA has blocked userB (one-directional).
 */
export async function hasBlocked(blockerId, targetId) {
  const { data, error } = await supabase
    .from("user_blocks")
    .select("id")
    .eq("user_id", blockerId)
    .eq("blocked_user_id", targetId)
    .maybeSingle();

  if (error) throw error;
  return !!data;
}

/**
 * Get all user IDs blocked by a given user.
 */
export async function getBlockedUserIds(userId) {
  const { data, error } = await supabase
    .from("user_blocks")
    .select("blocked_user_id")
    .eq("user_id", userId);

  if (error) throw error;
  return (data || []).map((r) => Number(r.blocked_user_id));
}

/**
 * Get all user IDs that have blocked the given user (reverse lookup).
 */
export async function getBlockedByUserIds(userId) {
  const { data, error } = await supabase
    .from("user_blocks")
    .select("user_id")
    .eq("blocked_user_id", userId);

  if (error) throw error;
  return (data || []).map((r) => Number(r.user_id));
}

/**
 * Get the full block list for a user (with timestamps).
 */
export async function getBlockList(userId) {
  const { data, error } = await supabase
    .from("user_blocks")
    .select("id, blocked_user_id, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data || [];
}

/**
 * Block a user. Returns the created row.
 */
export async function blockUser(userId, targetUserId) {
  const { data, error } = await supabase
    .from("user_blocks")
    .upsert(
      { user_id: userId, blocked_user_id: targetUserId },
      { onConflict: "user_id,blocked_user_id" }
    )
    .select("id, user_id, blocked_user_id, created_at")
    .single();

  if (error) throw error;
  return data;
}

/**
 * Unblock a user.
 */
export async function unblockUser(userId, targetUserId) {
  const { error } = await supabase
    .from("user_blocks")
    .delete()
    .eq("user_id", userId)
    .eq("blocked_user_id", targetUserId);

  if (error) throw error;
}

/**
 * Get all user IDs that are blocked in either direction for a given user.
 * Useful for filtering: "don't show anyone I blocked or who blocked me".
 */
export async function getBidirectionalBlockedIds(userId) {
  const [blocked, blockedBy] = await Promise.all([
    getBlockedUserIds(userId),
    getBlockedByUserIds(userId),
  ]);
  return [...new Set([...blocked, ...blockedBy])];
}
