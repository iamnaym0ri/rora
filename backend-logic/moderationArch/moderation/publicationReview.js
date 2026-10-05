import { getSubjectState } from "./repository.js";

/** Author mutation feedback describes the CURRENT canonical decision, including
 * on retries. Stored moderationGate blocks survive approval; the original
 * operation receipt proves persistence, not that publication is still held.
 * A failed state read propagates rather than implying publication succeeded.
 */
export async function getPostPublicationReview(postId) {
  const state = await getSubjectState("post", String(postId));
  if (state?.decision_state !== "pending_review"
      || !["soft_hidden", "quarantined"].includes(state.visibility_state)) return null;
  return {
    status: "in_review",
    reason: state.metadata?.publicationGate?.holdReason || "awaiting_human_review",
  };
}
