// cs6-send-2026-10-31.3. These are owner projections, never delivery signals.
export const MEDIA_REMOVED_MESSAGE = 'This message was removed.';
export const ATTACHMENT_UNAVAILABLE_LABEL = 'Attachment unavailable';

export function admissionOf(message) {
  const moderation = message?._moderation;
  if (!moderation || typeof moderation !== 'object') return null;
  // Exhausted checks are a send failure, even with an older removed flag.
  if (moderation.admission?.state === 'failed') return { state: 'failed' };
  if (moderation.viewerVisibility === 'removed_notice') return { state: 'refused' };
  if (moderation.admission?.state) return { state: String(moderation.admission.state) };
  if (moderation.viewerVisibility === 'under_review_notice') return { state: 'awaiting_review' };
  return null;
}

export function senderMediaView(message) {
  const state = admissionOf(message)?.state;
  const removed = message?.mediaRemoved === true || state === 'refused';
  // Never echo provider/reason strings. Child-safety removals are generic,
  // even if a malformed response accidentally includes a private reason.
  const guidelines = removed && message?._moderation?.removalReasonCode === 'adult_policy_violation';
  return { removed, failed: state === 'failed',
    loadingOnError: state === 'checking' || state === 'awaiting_review', guidelines };
}

export function definiteMediaRemoval(error) {
  const data = error?.response?.data;
  return Number(error?.response?.status) === 400 && data?.code === 'invalid_media_bytes'
    && data.definite === true && data.operation?.state === 'not_committed';
}

// No timers, scan labels or per-message delivery markers.
export function admissionLabel(message) {
  const view = senderMediaView(message);
  return view.failed ? "Couldn't be sent" : view.removed ? MEDIA_REMOVED_MESSAGE : null;
}
