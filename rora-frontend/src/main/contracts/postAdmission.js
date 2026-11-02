// cs6-send-2026-11-01.5: every server-projected author hold is quiet.
// This is display policy, never audience authority. Other viewers receive no row.
export function isAutomaticPostCheck(review) {
  return review?.status === 'in_review';
}
export function isAutomaticPostHold(moderation) {
  return ['soft_hidden', 'quarantined'].includes(moderation?.moderationState)
    && !['removed_notice', 'stripped'].includes(moderation?.viewerVisibility)
    && moderation?.admission?.state !== 'refused';
}
export function postMediaView(post) {
  const moderation = post?.moderation || post?._moderation;
  const removed = moderation?.moderationState === 'removed'
    || ['removed_notice', 'stripped'].includes(moderation?.viewerVisibility)
    || moderation?.admission?.state === 'refused';
  return { removed, loadingOnError: !removed && isAutomaticPostHold(moderation),
    unavailable: removed, guidelines: removed && moderation?.removalReasonCode === 'adult_policy_violation' };
}
