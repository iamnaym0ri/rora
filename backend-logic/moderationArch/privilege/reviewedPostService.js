/** A reviewer approves the atomic snapshot returned to their detail screen. */
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { minimizeAuditPayload } from "../../shared/minimizeAuditPayload.js";
import { minimizeStoredAddress } from "../../shared/ipMinimization.js";
import { normalizeMainPost, normalizeVersePost } from "../moderation/subjectNormalizer.js";

const REFUSALS = {
  review_precondition_required: 428, review_conflict: 409, post_not_found: 404,
  appeal_not_found: 404, restore_scope_forbidden: 403, moderator_required: 403,
  moderator_session_required: 401, classification_lowering_requires_admin: 403,
  invalid_classification: 400, invalid_review_action: 400, account_pending_deletion: 409,
  // Media safety (DB migration 09): a restricted child-safety post is never
  // cleared on this ordinary path, for any tier; an open admission is released
  // only through media_safety_release_v1, which may refuse.
  restricted_review_required: 403, media_admission_release_refused: 409,
  // PS-FUNC-API-729 (migration 27): a Reader work is not made readable before every work file it claims has
  // cleared its own media review; that review decides the file, and the work follows it.
  reader_work_file_release_required: 409,
};
export function reviewError(error) {
  const code = Object.keys(REFUSALS).find((value) => String(error?.message || "").includes(value));
  if (!code) logger.error({ code: "review_unavailable", context: "reviewedPostService" }, "Reviewed decision storage is unavailable");
  return Object.assign(new Error(code === "review_conflict"
    ? "Content or its moderation decision changed. Reload and review it before trying again."
    : code === "review_precondition_required" ? "Open the current content detail before approving it."
      : code === "reader_work_file_release_required"
        ? "A file attached to this work has not cleared its own media review yet. Decide the file first; the work follows it."
        : code || "Review state is unavailable."), { code: code || "review_unavailable", status: REFUSALS[code] || 503 });
}

export async function getPostReviewSnapshot(postId, { db = supabase } = {}) {
  const { data, error } = await db.rpc("get_post_moderation_review_v1", { p_post_id: postId });
  if (error) throw reviewError(error);
  if (!data) throw reviewError({ message: "post_not_found" });
  return {
    modState: data.modState,
    rawContent: data.post.verse_type ? normalizeVersePost(data.post) : normalizeMainPost(data.post),
    reviewVersion: data.reviewVersion,
  };
}

export async function decideReviewedPost({
  postId, action, expectedReviewVersion, actor, sessionId, ipAddress = null,
  reasonCodes = [], note = null, classification = null, appealId = null,
}, { db = supabase } = {}) {
  if (typeof expectedReviewVersion !== "string" || !/^[0-9a-f]{64}$/.test(expectedReviewVersion)) {
    throw reviewError({ message: "review_precondition_required" });
  }
  const { data, error } = await db.rpc("decide_reviewed_post_v1", {
    p_post_id: postId, p_action: action, p_expected_review_version: expectedReviewVersion,
    p_actor: actor.id, p_session: sessionId, p_ip_address: minimizeStoredAddress(ipAddress),
    p_reason_codes: reasonCodes, p_payload: minimizeAuditPayload({ reasonCodes, note: note || null }),
    p_classification: classification, p_appeal_id: appealId,
  });
  if (error) throw reviewError(error);
  return data;
}
