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
