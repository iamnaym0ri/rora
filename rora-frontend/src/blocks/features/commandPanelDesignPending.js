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

/** The notice after an upload: "updated" only when it is actually live. */
export function uploadNotice(label, response) {
  return response?.status === 202 || response?.data?.pending === true
    ? { tone: "success", message: `${label} uploaded.` }
    : { tone: "success", message: `${label} updated.` };
}
