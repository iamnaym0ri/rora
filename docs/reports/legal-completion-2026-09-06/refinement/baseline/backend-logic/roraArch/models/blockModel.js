import { supabase } from "../../shared/db.js";

/**
 * `user_blocks` holds TWO directed relations, told apart by `kind`:
 *
 *   block    — severs the relationship both ways. Enforced at every send,
 *              thread creation and friendship edge.
 *   restrict — silent. Delivery is unchanged and the restricted person is
 *              never told; the row only suppresses the restrictor's unread
 *              signal, badge and presence read.
 *
 * Every block-check reader here filters `kind = 'block'` explicitly. A reader
 * that forgets would treat a restrict as a block and silently kill a
 * conversation the user deliberately chose to keep open.
 */

export const RELATION_KINDS = { BLOCK: "block", RESTRICT: "restrict" };

/**
 * Check if a BLOCK exists in either direction between two users.
 * Restrictions are deliberately invisible here — they never gate delivery.
 */
export async function isBlocked(userIdA, userIdB) {
  const { data, error } = await supabase
    .from("user_blocks")
    .select("id")
    .eq("kind", RELATION_KINDS.BLOCK)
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
    .eq("kind", RELATION_KINDS.BLOCK)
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
    .eq("user_id", userId)
    .eq("kind", RELATION_KINDS.BLOCK);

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
    .eq("blocked_user_id", userId)
    .eq("kind", RELATION_KINDS.BLOCK);

  if (error) throw error;
  return (data || []).map((r) => Number(r.user_id));
}

/**
 * Get the full relation list for a user (blocks and restrictions).
 * `kind` filters to one relation; omit it for both.
 */
export async function getBlockList(userId, { kind = null } = {}) {
  let query = supabase
    .from("user_blocks")
    .select("id, blocked_user_id, kind, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (kind) query = query.eq("kind", kind);

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

/**
 * Record a relation. The pair is UNIQUE, so restricting someone you had
 * blocked (or the reverse) rewrites the same row rather than stacking two.
 */
export async function setRelation(userId, targetUserId, kind = RELATION_KINDS.BLOCK) {
  const { data, error } = await supabase
    .from("user_blocks")
    .upsert(
      { user_id: userId, blocked_user_id: targetUserId, kind },
      { onConflict: "user_id,blocked_user_id" }
    )
    .select("id, user_id, blocked_user_id, kind, created_at")
    .single();

  if (error) throw error;
  return data;
}

/** Block a user. Returns the created row. */
export async function blockUser(userId, targetUserId) {
  return setRelation(userId, targetUserId, RELATION_KINDS.BLOCK);
}

/** Restrict a user — silent, delivery-preserving. Returns the created row. */
export async function restrictUser(userId, targetUserId) {
  return setRelation(userId, targetUserId, RELATION_KINDS.RESTRICT);
}

/**
 * Drop the relation entirely (unblock or un-restrict).
 * `kind` narrows the delete; omit it to clear whichever relation exists.
 */
export async function unblockUser(userId, targetUserId, { kind = null } = {}) {
  let query = supabase
    .from("user_blocks")
    .delete()
    .eq("user_id", userId)
    .eq("blocked_user_id", targetUserId);
  if (kind) query = query.eq("kind", kind);

  const { error } = await query;
  if (error) throw error;
}

/**
 * User IDs this user has RESTRICTED. Only the restrictor's own view is
 * affected, so there is deliberately no reverse lookup: being restricted
 * changes nothing for the restricted party, by design.
 */
export async function getRestrictedUserIds(userId) {
  const { data, error } = await supabase
    .from("user_blocks")
    .select("blocked_user_id")
    .eq("user_id", userId)
    .eq("kind", RELATION_KINDS.RESTRICT);

  if (error) throw error;
  return (data || []).map((r) => Number(r.blocked_user_id));
}

/**
 * Of `candidateIds`, which have restricted `userId`.
 *
 * Used at SEND time, where the question is inverted: "does the recipient
 * restrict the sender?" decides whether to ring their badge. Batched because
 * a group send asks it once per recipient.
 */
export async function filterRestrictorsOf(userId, candidateIds = []) {
  const ids = [...new Set((candidateIds || []).map(Number).filter((n) => Number.isFinite(n) && n > 0))];
  if (ids.length === 0) return [];

  const { data, error } = await supabase
    .from("user_blocks")
    .select("user_id")
    .eq("blocked_user_id", Number(userId))
    .eq("kind", RELATION_KINDS.RESTRICT)
    .in("user_id", ids);

  if (error) throw error;
  return (data || []).map((r) => Number(r.user_id));
}

/**
 * The relation between two users in both directions, for a profile surface
 * that has to render "Blocked" / "Restricted" state.
 */
export async function getRelationBetween(userId, targetUserId) {
  const { data, error } = await supabase
    .from("user_blocks")
    .select("user_id, blocked_user_id, kind")
    .or(
      `and(user_id.eq.${userId},blocked_user_id.eq.${targetUserId}),and(user_id.eq.${targetUserId},blocked_user_id.eq.${userId})`
    );

  if (error) throw error;
  const rows = data || [];
  const outgoing = rows.find((r) => Number(r.user_id) === Number(userId)) || null;
  const incoming = rows.find((r) => Number(r.user_id) === Number(targetUserId)) || null;
  return {
    outgoing: outgoing?.kind || null,
    // Only a BLOCK is reportable back to the other side; a restriction placed
    // ON you must never surface, or the silence stops being silent.
    incomingBlocked: incoming?.kind === RELATION_KINDS.BLOCK,
  };
}

/**
 * Get all user IDs that are BLOCKED in either direction for a given user.
 * Useful for filtering: "don't show anyone I blocked or who blocked me".
 */
export async function getBidirectionalBlockedIds(userId) {
  const [blocked, blockedBy] = await Promise.all([
    getBlockedUserIds(userId),
    getBlockedByUserIds(userId),
  ]);
  return [...new Set([...blocked, ...blockedBy])];
}
