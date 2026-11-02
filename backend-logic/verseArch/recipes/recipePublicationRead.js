import { filterPosts } from "../../moderationArch/moderationHooks.js";
export { getPostPublicationReview as getRecipePublicationReview } from "../../moderationArch/moderation/publicationReview.js";

// The read filter's OWNER views of a held work (its author's own row, content intact).
const OWNER_HELD_VIEWS = new Set(["under_review_notice", "own_content"]);

/** Apply the shared publication disposition before projecting recipe prose.
 * Removed shells still carry metadata in the generic filter; recipes must not
 * project that metadata as a title, facet or saved-work preview. Held authors
 * retain their management view under the existing read-filter policy.
 *
 * PS-FUNC-API-736 (release 2.2.3, owner rule #286): a quarantined work (a
 * person's review) used to be dropped for its AUTHOR too, after the read filter
 * had already given the author the owner view. Now the author keeps their own
 * held or quarantined work, rendered as posted; everyone else still gets nothing
 * (the read filter returns no row to a normal viewer of a held work), and a
 * removed work stays absent for everyone, its author included.
 */
export async function filterRecipePublicationRows(rows, userId) {
  return (await filterPosts(rows || [], userId)).filter((row) => {
    const state = row._moderation?.moderationState;
    const seen = row._moderation?.viewerVisibility;
    if (state === "removed" || seen === "removed_notice" || seen === "stripped") return false;
    if (state === "quarantined") return OWNER_HELD_VIEWS.has(seen);
    return true;
  });
}
