import { accepted, completed, failed, unavailable, partiallyApplied, isCommandResult } from './commandResult.js';
import { unusableFileError, unusableFileMessage } from '../platform/mediaRefusal.js';

// C6-S2-RS. Keep the existing six telemetry states; outcomeState is the
// presentation/recovery classification of this one operation. Never retain a
// wire body here: it can contain private links or invitation credentials.
const staleCodes = new Set(['READER_STALE_WRITE', 'READER_LIFECYCLE_CONFLICT', 'VISUAL_SLOT_CHANGED', 'SHOWCASE_STALE_WRITE', 'REVISION_CONFLICT']);
const refusalCopy = {
  invalid_request: 'Check the change you want to make and try again.',
  unauthenticated: 'Your session could not be verified. No change was made.',
  not_authorized: 'You do not have permission to make this change.',
  owner_only: 'Only the Verse owner can make this change.',
  owner_untouchable: 'The Verse owner’s access cannot be changed here.',
  target_not_found: 'This member is no longer available to you.',
  self: 'You cannot change your own access here.',
  member_not_banned: 'This member is not banned.',
  role_unchanged: 'This member already has that role.',
  unknown_role: 'That role is not available. Reload the roles and choose again.',
  reserved_id: 'Choose a different name for this role.',
  invalid_field: 'Check the selected role and try again.',
  role_removed: 'That role was just removed. Reload the roles and choose again.',
  rank_peer_or_higher: 'Only the owner can change another moderator’s access.',
  member_not_active: 'This person is no longer an active member.',
  RESOURCE_VISIBILITY_NARROWING_REFUSED: 'This file has a public link. Upload a new copy for members before removing this public copy.',
  RESOURCE_MANAGED_ELSEWHERE: 'This image belongs to another feature. Change it from its work, profile or Appearance page.',
  SERVICE_NOT_OFFERED: 'This add-on isn’t available in this Verse.',
};
const partialLabels = {
  resource_created: 'Saved in the library', requested_placement_attached: 'Placement not attached',
  media_check_queued: 'The upload check has not started',
  removed_role_cleared_from_holders: 'Some member roles still need updating',
};
export function commandOutcome({ response, error, navigated = false, message = 'Saved.', now = Date.now() } = {}) {
  if (navigated) return { ...accepted(), outcomeState: 'navigated' };
  const answer = error?.response || response;
  const body = answer?.data || {};
  const status = Number(answer?.status || 0);
  const reason = body.reason || body.code || null;
  const invalid = (outcomeState, text) => ({ ...failed(reason || outcomeState, text), outcomeState });
  if (unusableFileError({ response: answer })) return invalid('refused_invalid', unusableFileMessage(body.code));
  if (status === 503 && body.details?.committed === true && body.details?.held === true
    && ['MEDIA_ADMISSION_UNAVAILABLE', 'MEDIA_ADMISSION_STATE_UNAVAILABLE'].includes(body.code)) {
    return invalid('uncertain', body.code === 'MEDIA_ADMISSION_UNAVAILABLE'
      ? 'The file is stored and held, but its check has not started. Check its status, then retry the same upload.'
      : 'The file is stored and held. We couldn’t confirm its check. Check its status again before retrying.');
  }
  if (!answer || status >= 500 && !(status === 503 && body.code)) {
    return invalid('uncertain', 'We couldn’t confirm this change. Keep your input and check its status before trying again.');
  }
  if (status >= 200 && status < 300) {
    if (body.outcome?.state === 'partially_applied') {
      const outcome = body.outcome;
      const saved = (outcome.applied || []).map(key => partialLabels[key] || 'The main change was saved');
      const missing = (outcome.notApplied || []).map(key => partialLabels[key] || 'A dependent change did not finish');
      const unknown = (outcome.unknown || []).map(key => key === 'requested_placement_attached' ? 'We couldn’t confirm the placement' : 'We couldn’t confirm a dependent change');
      return { ...partiallyApplied({ applied: outcome.applied, notApplied: outcome.notApplied,
        reason: outcome.reason, message: `${saved.join('. ') || 'The main change was saved'}. ${[...missing, ...unknown].join('. ') || 'A dependent change did not finish'}.` }), outcomeState: 'partial' };
    }
    if (body.admission?.state === 'withdrawn') return { ...completed({ message: 'This upload was withdrawn. Others cannot see it. Nothing was resent.' }), outcomeState: 'confirmed' };
    if (body.admission?.state === 'decided' && body.resource?.moderationStatus !== 'clean') return invalid('refused_invalid', 'This upload was not accepted. Others cannot see it.');
    if (status === 202 || body.pending === true) {
      const admission = body._moderation?.admission || body.resource?._moderation?.admission;
      const review = body._moderation?.review || body.resource?._moderation?.review;
      if (admission?.state === 'refused') return invalid('refused_invalid', 'This upload was not accepted. Others cannot see it.');
      return { ...accepted({ message: admission?.state === 'awaiting_review' || review?.stage === 'human'
        ? 'Uploaded. Awaiting review before others can see it.'
        : body.admission?.state === 'queued' || admission?.state === 'checking' ? 'Uploaded. Being checked before others can see it.'
          : 'Uploaded. Awaiting review before others can see it.' }), outcomeState: 'pending_review' };
    }
    if (body.available === false) return { ...unavailable(reason || 'dependency_down', 'This is not available right now.'), outcomeState: 'unavailable' };
    return { ...completed({ message }), outcomeState: 'confirmed' };
  }
  if (status === 409 && staleCodes.has(body.code)) return invalid('stale', 'This changed since you opened it. Reload the current value before saving again.');
  if (status === 401 || status === 403) return invalid('refused_permission', refusalCopy[reason] || body.error || 'You no longer have permission to do this.');
  if ([400, 404, 409, 413, 415, 422].includes(status)) return invalid('refused_invalid', refusalCopy[reason] || body.error || 'This change was not accepted. Check the input before trying again.');
  if (status === 429) {
    const header = answer.headers?.get?.('retry-after') ?? answer.headers?.['retry-after'] ?? answer.headers?.['Retry-After'];
    const seconds = header != null && String(header).trim() !== '' ? Number(header) : NaN;
    const deadline = Number.isFinite(seconds) ? now + seconds * 1000 : Date.parse(header);
    // Missing/expired headers never enable an immediate retry. This is a local
    // minimum, not a claim about the server's hourly allowance.
    const retryAt = Math.max(now + 1000, Number.isFinite(deadline) ? deadline : now + 60000);
    return { ...unavailable(reason || 'rate_limited', 'Not saved. Try again later.'), outcomeState: 'unavailable', rateLimited: true, retryAt };
  }
  if (status === 503 && body.code) return { ...unavailable(reason || 'rate_limited', body.code === 'ROLE_REMOVAL_UNAVAILABLE'
    ? 'Removing a role that members hold isn’t available yet. Nothing was changed.'
    : 'Not saved. Try again.'), outcomeState: 'unavailable' };
  return invalid('uncertain', 'We couldn’t confirm this change. Check its status before trying again.');
}

export function intentOutcome(result) {
  if (!isCommandResult(result)) return commandOutcome();
  return { ...result, outcomeState: result.outcomeState || ({ completed: 'confirmed', partially_applied: 'partial', accepted: 'navigated', cancelled: 'navigated', unavailable: 'unavailable' }[result.state])
    || (result.reason === 'permission_denied' ? 'refused_permission' : 'refused_invalid') };
}
export function isSilentCommandOutcome(result) {
  return result?.state === 'cancelled' || result?.outcomeState === 'navigated'
    || result?.state === 'accepted' && result?.outcomeState !== 'pending_review';
}
