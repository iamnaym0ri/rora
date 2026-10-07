import { getSubjectState } from "./repository.js";
import { describeAdmission } from "./readFilter.js";

/** Author mutation feedback describes the CURRENT canonical decision, including
 * on retries. Stored moderationGate blocks survive approval; the original
 * operation receipt proves persistence, not that publication is still held.
 * A failed state read propagates rather than implying publication succeeded.
 */
export async function getPostPublicationReview(postId) {
  const state = await getSubjectState("post", String(postId));
  if (state?.decision_state !== "pending_review"
      || !["soft_hidden", "quarantined"].includes(state.visibility_state)) return null;
  // `status` stays "in_review" for existing clients (editOutcome.js). The
  // additive `stage` / `admission` say WHICH wait this is (contract §4.3):
  // a machine check that has not answered yet, or a person's queue.
  const described = describeAdmission(state);
  return {
    status: "in_review",
    reason: state.metadata?.publicationGate?.holdReason || "awaiting_human_review",
    stage: described?.review?.stage || "human",
    admission: described?.admission || { state: "awaiting_review", since: state.updated_at || null },
  };
}
