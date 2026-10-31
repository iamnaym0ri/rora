// cs6-send-2026-10-31.3: only an explicit machine publication hold is quiet.
// A person's hold, a text decision or an older/unknown projection stays held.
export function isAutomaticPostCheck(review) {
  return review?.status === 'in_review' && review.stage === 'automated'
    && review.admission?.state === 'checking';
}

export function isAutomaticPostHold(moderation) {
  return moderation?.moderationState === 'soft_hidden'
    && moderation.viewerVisibility === 'under_review_notice'
    && moderation.review?.stage === 'automated'
    && moderation.admission?.state === 'checking';
}

// Packet readers and Verse row readers carry the same server projection under
// different keys. Never infer a machine hold from an upload URL or local owner ID.
export function postMediaView(post) {
  const moderation = post?.moderation || post?._moderation;
  const removed = moderation?.moderationState === 'removed'
    || ['removed_notice', 'stripped'].includes(moderation?.viewerVisibility)
    || moderation?.admission?.state === 'refused';
  const loadingOnError = !removed && isAutomaticPostHold(moderation);
  return {
    removed,
    loadingOnError,
    unavailable: !loadingOnError && (removed || moderation?.moderationState === 'quarantined'
      || moderation?.viewerVisibility === 'under_review_notice'),
    guidelines: removed && moderation?.removalReasonCode === 'adult_policy_violation',
  };
}
