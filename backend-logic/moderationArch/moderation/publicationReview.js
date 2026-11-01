import { getSubjectState } from "./repository.js";
import { describeAdmission } from "./readFilter.js";

/**
 * The author's view of a held post (contract §4.3; CS-6 item 2, cs6-send .3):
 *   { status: "in_review", reason, stage: automated | human, admission: { state, since, reasonCode? } }
 * `status` stays "in_review" for existing clients (editOutcome.js). The additive
 * `stage` / `admission` say WHICH wait this is: a machine check that has not
 * answered yet ("automated" / "checking"), or a person's queue ("human" /
 * "awaiting_review"). Only the author ever receives it, so the admission is the
 * OWNER view: a restricted child-safety code is never named (MAIN-B5 C5-6.7).
 * Anything uncertain stays "human": a missing or unreadable view never says
 * "automated".
 */
export function publicationReviewFromState(state) {
  if (state?.decision_state !== "pending_review"
      || !["soft_hidden", "quarantined"].includes(state.visibility_state)) return null;
  const described = describeAdmission(state, { privileged: false });
  return {
    status: "in_review",
    reason: state.metadata?.publicationGate?.holdReason || "awaiting_human_review",
    stage: described?.review?.stage || "human",
    admission: described?.admission || { state: "awaiting_review", since: state.updated_at || null },
  };
}

/**
 * PS-FUNC-API-065: the review a create answers for the gate block it just
 * wrote. It describes exactly the state the publication-gate insert trigger
 * materialises for that block (TRACK_B_2026-09-23_publication_gate.sql:
 * soft_hidden / pending_review, reason_codes = the block's, metadata.publicationGate
 * = the block), so the create response and every later read agree. Computed
 * from the block, not read back: a committed create never turns into a failure
 * because a follow-up read failed. No hold (approved, or observe mode) -> null.
 */
export function publicationReviewForHeldBlock(block) {
  if (!block?.hold) return null;
  return publicationReviewFromState({
    visibility_state: "soft_hidden",
    decision_state: "pending_review",
    reason_codes: Array.isArray(block.reasonCodes) ? block.reasonCodes : [],
    metadata: { publicationGate: block },
    updated_at: block.heldAt || null,
  });
}

/** Author mutation feedback describes the CURRENT canonical decision, including
 * on retries. Stored moderationGate blocks survive approval; the original
 * operation receipt proves persistence, not that publication is still held.
 * A failed state read propagates rather than implying publication succeeded.
 */
export async function getPostPublicationReview(postId) {
  return publicationReviewFromState(await getSubjectState("post", String(postId)));
}
