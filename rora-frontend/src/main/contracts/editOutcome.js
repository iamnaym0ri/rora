import { isAutomaticPostCheck } from './postAdmission.js';

/**
 * What saving something through the publication gate came to (8B follow-up:
 * the gate screens an edit as it screens a new post; server checkpoint S also
 * screens public recipe metadata and reports held creates). Routes:
 * `verseService.createAestheticPost` / `updateAestheticPost` for aesthetic
 * posts, Reader works (create), Collection Atlas and Discovery Loop entries and
 * their pin/feature re-saves; `readerRuntimeService.mutateReaderWork` for
 * Reader work edits; `showcaseRuntimeService.createShowcaseWork` /
 * `mutateShowcaseWork` for Showcase works.
 *
 *  - VISIBLE: written, and showing (or showing as before).
 *  - HELD: written, but hidden from everyone else until it is checked: a 200
 *    whose body carries `review: { status: "in_review", reason }`. "Changes
 *    in review. CS-6 keeps a machine publication check quiet; a human or
 *    unknown hold still uses the review notice.
 *  - REFUSED: not written: a 422 with `code: "content_refused"`. The person's
 *    text stays where they wrote it, so they can change it and try again.
 *  - FAILED: anything else. Each surface keeps its own words for it.
 *
 * Only the server's own markers decide. A 422 for another reason (a field the
 * server could not accept) is an ordinary failure, not a refusal by the rules,
 * and a 200 without `review` is not held. Main creates use the same review
 * projection in their 201 response. VISIBLE is the author's display outcome,
 * never evidence of publication to another person.
 */
export const EDIT_OUTCOME = Object.freeze({
  VISIBLE: "visible",
  HELD: "held",
  REFUSED: "refused",
  FAILED: "failed",
});

export const EDIT_IN_REVIEW = "Your edit is in review";
export const EDIT_IN_REVIEW_DETAIL = "Only you can see it until it’s checked.";
export const EDIT_IN_REVIEW_NOTICE = `${EDIT_IN_REVIEW}. ${EDIT_IN_REVIEW_DETAIL}`;
// A new post held for review: not an edit, so not "your edit".
export const CREATE_IN_REVIEW = "Your post is in review";
export const CREATE_IN_REVIEW_NOTICE = `${CREATE_IN_REVIEW}. ${EDIT_IN_REVIEW_DETAIL}`;
export const EDIT_REFUSED_NOTICE = "This wasn’t saved because it appears to break Rora’s rules. Change it and try again.";

const heldResponse = (data) => data?.review?.status === "in_review" && !isAutomaticPostCheck(data.review);

/** A 200 from an edit route: visible, or held for review. */
export function editResponseOutcome(data) {
  return heldResponse(data)
    ? { outcome: EDIT_OUTCOME.HELD, notice: EDIT_IN_REVIEW_NOTICE }
    : { outcome: EDIT_OUTCOME.VISIBLE, notice: null };
}

/** A 200 from a create route: published, or held for review. */
export function createResponseOutcome(data) {
  return heldResponse(data)
    ? { outcome: EDIT_OUTCOME.HELD, notice: CREATE_IN_REVIEW_NOTICE }
    : { outcome: EDIT_OUTCOME.VISIBLE, notice: null };
}

/**
 * A failed request to a create or edit route (a refusal is the same 422 on
 * both). Neither kind of failure wrote anything, so the draft is always kept;
 * only a refusal has its own words.
 */
export function editErrorOutcome(error) {
  const refused = Number(error?.response?.status) === 422
    && String(error?.response?.data?.code || "") === "content_refused";
  return refused
    ? { outcome: EDIT_OUTCOME.REFUSED, notice: EDIT_REFUSED_NOTICE, keepDraft: true }
    : { outcome: EDIT_OUTCOME.FAILED, notice: null, keepDraft: true };
}

/**
 * The text a post is stored with, for a re-save that changes nothing it shows
 * (a pin, a feature). The update route stores the caption it is sent, and an
 * empty one is a changed caption to the gate (screened, and for a picture post
 * held for a re-scan), so such a re-save sends back exactly what is stored.
 */
export function storedPostText(post) {
  for (const key of ["text_content", "textContent", "caption", "text", "content"]) {
    if (typeof post?.[key] === "string") return post[key].trim();
  }
  return "";
}
