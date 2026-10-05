/**
 * What saving an edit of something already posted came to (8B follow-up: the
 * publication gate now screens an edit as it screens a new post; server
 * `verseService.updateAestheticPost` for aesthetic posts, Collection Atlas and
 * Discovery Loop entries and their pin/feature re-saves, and
 * `readerRuntimeService.mutateReaderWork` for Reader works).
 *
 *  - VISIBLE: written, and showing as before.
 *  - HELD: written, but hidden from everyone else until it is checked: a 200
 *    whose body carries `review: { status: "in_review", reason }`. "Changes
 *    saved" reads as published there, so the person is told it is in review.
 *  - REFUSED: not written: a 422 with `code: "content_refused"`. The person's
 *    text stays where they wrote it, so they can change it and try again.
 *  - FAILED: anything else. Each surface keeps its own words for it.
 *
 * Only the server's own markers decide. A 422 for another reason (a field the
 * server could not accept) is an ordinary failure, not a refusal by the rules,
 * and a 200 without `review` is not held.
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
export const EDIT_REFUSED_NOTICE = "This wasn’t saved because it appears to break Rora’s rules. Change it and try again.";

/** A 200 from an edit route: visible, or held for review. */
export function editResponseOutcome(data) {
  return data?.review?.status === "in_review"
    ? { outcome: EDIT_OUTCOME.HELD, notice: EDIT_IN_REVIEW_NOTICE }
    : { outcome: EDIT_OUTCOME.VISIBLE, notice: null };
}

/**
 * A failed request to an edit route. Neither kind of failure wrote anything,
 * so the draft is always kept; only a refusal has its own words.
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
