import { supabase } from "./db.js";

function normalizeComment(row) {
  if (!row || typeof row !== "object") return null;
  return {
    id: row.id,
    post_id: row.post_id,
    user_id: row.user_id,
    verse_subaccount_id: row.verse_subaccount_id || null,
    text: row.text || "",
    parent_comment_id: row.parent_comment_id || null,
    created_at: row.created_at || null,
    edited_at: row.edited_at || null,
  };
}

const MISSING_FUNCTION = new Set(["PGRST202", "42883"]);

/**
 * MAIN-B5 C5-1.4: with `receipt` ({ id, requestHash } from requestOperation),
 * an edit runs through `mutate_owned_rora_comment_v2`, which writes the
 * operation receipt in the same transaction as the update and answers a replay
 * with outcome `receipt_exists` without changing anything. Without `receipt`
 * the call is exactly the v1 call every existing caller makes.
 */
export async function mutateOwnedComment({ commentId, postId, userId, operation, text = null, receipt = null }) {
  const args = {
    p_comment_id: Number(commentId),
    p_post_id: Number(postId),
    p_user_id: Number(userId),
    p_operation: operation,
    p_text: operation === "edit" ? String(text || "").trim() : null,
  };
  const { data, error } = receipt
    ? await supabase.rpc("mutate_owned_rora_comment_v2", { ...args, p_operation_id: receipt.id, p_request_hash: receipt.requestHash })
    : await supabase.rpc("mutate_owned_rora_comment_v1", args);
  if (error && receipt && MISSING_FUNCTION.has(String(error.code || "").toUpperCase())) {
    // A keyed edit is never silently downgraded to an unreceipted one.
    throw Object.assign(new Error("reliable_operation_unavailable"), { status: 503, code: "reliable_operation_unavailable" });
  }
  if (error) throw error;
  const semantic = Array.isArray(data) ? data[0] : data;
  return {
    outcome: semantic?.outcome || "not_found",
    result: normalizeComment(semantic?.result),
  };
}
