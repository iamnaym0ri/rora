import { getSubjectState } from "../../moderationArch/moderation/repository.js";
import { filterPosts } from "../../moderationArch/moderationHooks.js";

/** Apply the shared publication disposition before projecting recipe prose.
 * Removed shells still carry metadata in the generic filter; recipes must not
 * project that metadata as a title, facet or saved-work preview. Held authors
 * retain their management view under the existing read-filter policy.
 */
export async function filterRecipePublicationRows(rows, userId) {
  return (await filterPosts(rows || [], userId)).filter((row) =>
    !["removed", "quarantined"].includes(row._moderation?.moderationState)
    && !["removed_notice", "stripped"].includes(row._moderation?.viewerVisibility));
}

/** A retry's publication feedback follows the CURRENT decision. Stored gate
 * blocks survive human clear/worker release, so their hold flag is not enough.
 * An unreadable required state propagates an error rather than reporting a
 * successful publication with missing review feedback.
 */
export async function getRecipePublicationReview(postId) {
  const state = await getSubjectState("post", String(postId));
  if (state?.decision_state !== "pending_review"
      || !["soft_hidden", "quarantined"].includes(state.visibility_state)) return null;
  return {
    status: "in_review",
    reason: state.metadata?.publicationGate?.holdReason || "awaiting_human_review",
  };
}
