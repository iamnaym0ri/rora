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

export async function mutateOwnedComment({ commentId, postId, userId, operation, text = null }) {
  const { data, error } = await supabase.rpc("mutate_owned_rora_comment_v1", {
    p_comment_id: Number(commentId),
    p_post_id: Number(postId),
    p_user_id: Number(userId),
    p_operation: operation,
    p_text: operation === "edit" ? String(text || "").trim() : null,
  });
  if (error) throw error;
  const semantic = Array.isArray(data) ? data[0] : data;
  return {
    outcome: semantic?.outcome || "not_found",
    result: normalizeComment(semantic?.result),
  };
}
