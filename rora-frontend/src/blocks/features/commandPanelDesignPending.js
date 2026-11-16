/**
 * The owner's view of a Verse design image that is not live yet (media-safety
 * contract): the server returns `pending[slot]` with the admission state while
 * the live image stays in place, and answers an upload with 202 {pending}.
 */
// Release 2.2.19g (server brief B7): `not_applied` is an image that passed its check but that the Verse could not
// take (the release was recorded but the config write was refused). The current image stays live, so the slot
// says so instead of reading as updated.
export function hasPendingUpload(view) {
  return ['checking', 'awaiting_review', 'refused', 'not_applied'].includes(view?.admission?.state);
}

export function pendingLabel(view) {
  const state = view?.admission?.state;
  return state === 'refused' ? 'Not approved' : state === 'not_applied' ? 'Not applied' : null;
}

/**
 * Release 2.2.19g (owner: "editing hero, background and verse banner doesnt work via command panel"; 13 Nov: an
 * image "checks and uploads, and refreshes by itself"). A replacement that is still being checked keeps the old
 * image live, so the slot says it is updating rather than "Set", and the panel watches until it is released.
 */
export function awaitingRelease(view) {
  return ['checking', 'awaiting_review'].includes(view?.admission?.state);
}

export function slotProgressLabel(view) {
  return awaitingRelease(view) ? 'Updating…' : pendingLabel(view);
}

/** Slots that were waiting and are now live (neither waiting, refused, nor released without being applied). */
export function releasedSlots(before = [], nextPending = {}) {
  return before.filter((slot) => !awaitingRelease(nextPending?.[slot])
    && !['refused', 'not_applied'].includes(nextPending?.[slot]?.admission?.state));
}

/** The notice after an upload: "updated" only when it is actually live. */
export function uploadNotice(label, response) {
  return response?.status === 202 || response?.data?.pending === true
    ? { tone: "success", message: `${label} uploaded.` }
    : { tone: "success", message: `${label} updated.` };
}
