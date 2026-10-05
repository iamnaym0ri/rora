import { filterPosts } from "../../moderationArch/moderationHooks.js";
export { getPostPublicationReview as getRecipePublicationReview } from "../../moderationArch/moderation/publicationReview.js";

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
