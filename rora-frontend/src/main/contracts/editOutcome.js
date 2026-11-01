
// cs6-send-2026-11-01.5: accepted posts/edits always use normal author UI.
// The server owns other viewers' visibility. Refusal errors preserve drafts.
export const EDIT_OUTCOME = Object.freeze({
  VISIBLE: "visible",
  HELD: "held",
  REFUSED: "refused",
  FAILED: "failed",
});

export const EDIT_REFUSED_NOTICE = "This wasn’t saved because it appears to break Rora’s rules. Change it and try again.";

// Accepted saves are normal author-visible posts for every hold and stage.
// This does not claim that another viewer can read them.
export function editResponseOutcome() {
  return { outcome: EDIT_OUTCOME.VISIBLE, notice: null };
}
export function createResponseOutcome() {
  return { outcome: EDIT_OUTCOME.VISIBLE, notice: null };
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
