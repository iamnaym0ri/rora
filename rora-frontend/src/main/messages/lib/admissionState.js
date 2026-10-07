/**
 * What the sender sees while their media is being admitted (media-safety
 * contract §2). Only the server's own fields decide it: `_moderation.admission`
 * from the new server, or `_moderation.viewerVisibility` from an older one.
 * A recipient never receives a held message, so these labels are the
 * sender's alone. A bare media 404 is "unavailable", never "under review".
 */
export const CHECKING_LABEL_DELAY_MS = 2500;

export function admissionOf(message) {
  const moderation = message?._moderation;
  if (!moderation || typeof moderation !== "object") return null;
  const admission = moderation.admission && typeof moderation.admission === "object" ? moderation.admission : null;
  if (admission?.state) {
    return {
      state: String(admission.state),
      since: admission.since || null,
      reasonCode: admission.reasonCode || null,
      stage: moderation.review?.stage || null,
    };
  }
  // An older server says only how the viewer may see it.
  if (moderation.viewerVisibility === "under_review_notice") return { state: "awaiting_review", since: null, reasonCode: null, stage: "human" };
  if (moderation.viewerVisibility === "removed_notice") return { state: "refused", since: null, reasonCode: moderation.removalReasonCode || null, stage: null };
  return null;
}

/** The status line under the sender's own message, or null for a normal sent message. */
export function admissionLabel(message, now = Date.now()) {
  const admission = admissionOf(message);
  if (!admission) return null;
  if (admission.state === "checking") {
    const started = Date.parse(admission.since || message?.createdAt || "");
    // An ordinary short check reads like ordinary sending: no moderation wording.
    if (!Number.isFinite(started) || now - started < CHECKING_LABEL_DELAY_MS) return "Sending…";
    return "Checking media…";
  }
  if (admission.state === "awaiting_review") return "Awaiting review";
  if (admission.state === "refused") return "Not delivered";
  return null;
}

/** Whether the label should be re-evaluated later (checking, before the delay passes). */
export function admissionLabelRefreshMs(message, now = Date.now()) {
  const admission = admissionOf(message);
  if (admission?.state !== "checking") return null;
  const started = Date.parse(admission.since || message?.createdAt || "");
  if (!Number.isFinite(started)) return null;
  const remaining = CHECKING_LABEL_DELAY_MS - (now - started);
  return remaining > 0 ? remaining + 50 : null;
}

export const ATTACHMENT_UNAVAILABLE_LABEL = "Attachment unavailable";
