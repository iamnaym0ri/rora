/**
 * The owner's view of a Verse design image that is not live yet (media-safety
 * contract): the server returns `pending[slot]` with the admission state while
 * the live image stays in place, and answers an upload with 202 {pending}.
 */
export function hasPendingUpload(view) {
  return ['checking', 'awaiting_review', 'refused'].includes(view?.admission?.state);
}

export function pendingLabel(view) {
  return view?.admission?.state === 'refused' ? 'Not approved' : null;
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

/** Slots that were waiting and are now live (neither waiting nor refused). */
export function releasedSlots(before = [], nextPending = {}) {
  return before.filter((slot) => !awaitingRelease(nextPending?.[slot]) && nextPending?.[slot]?.admission?.state !== 'refused');
}

/** The notice after an upload: "updated" only when it is actually live. */
export function uploadNotice(label, response) {
  return response?.status === 202 || response?.data?.pending === true
    ? { tone: "success", message: `${label} uploaded.` }
    : { tone: "success", message: `${label} updated.` };
}
