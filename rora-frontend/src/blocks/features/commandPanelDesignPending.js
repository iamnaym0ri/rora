/**
 * The owner's view of a Verse design image that is not live yet (media-safety
 * contract): the server returns `pending[slot]` with the admission state while
 * the live image stays in place, and answers an upload with 202 {pending}.
 */
export function pendingLabel(view) {
  const state = view?.admission?.state;
  if (state === "checking") return "Checking image…";
  if (state === "awaiting_review") return "Waiting for review";
  if (state === "refused") return "Not approved";
  return null;
}

/** The notice after an upload: "updated" only when it is actually live. */
export function uploadNotice(label, response) {
  return response?.status === 202 || response?.data?.pending === true
    ? { tone: "info", message: `${label} uploaded. It appears once it has been checked.` }
    : { tone: "success", message: `${label} updated.` };
}
