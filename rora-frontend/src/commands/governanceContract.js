import { commandOutcome } from './commandOutcome.js';
import { VERSE_ROLE, VERSE_CAPABILITY, can } from './verseAuthority.js';

// S2-11 boundary, exercised by the increment-one prototype. CP-04 page wiring
// follows the design gate. These source contracts are not deployment receipts.
// No raw response, invite credential, member note or report text enters a receipt.
const permissionCopy = {
  MODERATION_REVIEW_REQUIRED: 'You do not have permission to review reports.',
  MODERATION_RESOLVE_REQUIRED: 'You can review reports but not decide them.',
};
const messages = {
  'report-create': 'Report submitted.',
  'report-decide': 'Report decision saved.',
  'invite-create': 'Link created. Copy it to share it.',
  'invite-revoke': 'Invite link revoked.',
  'access-approve': 'Channel access approved.',
  'access-decline': 'Request declined.',
  'access-withdraw': 'Channel access withdrawn.',
  'member-note': 'Owner note saved.',
};

export function governanceOutcome(operation, { response, error } = {}) {
  const answer = error?.response || response;
  const body = answer?.data || {};
  const outcome = commandOutcome({ response, error, message: messages[operation] || 'Saved.' });
  // A typed code is more specific than the accompanying not_authorized reason.
  if (answer?.status === 403 && permissionCopy[body.code]) {
    return { ...outcome, reason: body.code, message: permissionCopy[body.code] };
  }
  if (operation === 'access-withdraw' && body.code === 'CHANNEL_GRANT_NOT_FOUND') {
    return { ...outcome, outcomeState: 'uncertain',
      message: 'Check current channel access to confirm the withdrawal.', recovery: 'read_exact_grant', automaticResend: false };
  }
  if (outcome.outcomeState === 'uncertain') {
    const recovery = operation === 'invite-create' ? 'read_invites'
      : operation === 'report-decide' ? 'read_report_and_target'
        : operation === 'access-withdraw' ? 'read_exact_grant'
          : operation.startsWith('access-') ? 'read_channel_grants' : 'read_current_value';
    return { ...outcome, recovery, automaticResend: false };
  }
  if (outcome.outcomeState !== 'confirmed') return outcome;
  if (operation === 'invite-create') {
    return { ...outcome, message: body.inbox_emitted === true ? 'Invite sent.' : messages[operation] };
  }
  if (operation === 'report-create' && body.duplicate === true) {
    return { ...outcome, message: 'Your report is already in the queue.' };
  }
  // A replay confirms the report decision only, never removal/restoration of its target.
  return { ...outcome, replayed: body.replayed === true };
}

// Transient share data, deliberately separate from the safe command receipt.
// The raw token is never needed. Lists cannot reconstruct a share URL from a tail.
export function createdInviteLink(body) {
  return {
    id: body?.id ?? null,
    tokenTail: body?.token_tail ?? null,
    shareUrl: typeof body?.invite_url === 'string' ? body.invite_url : null,
  };
}

export function roleCapabilityOptions(projection) {
  return (projection?.grantableCapabilities || []).filter(item => item.recipeApplicable !== false);
}

export function mergeRoleCapabilitySelection(role, projection, selectedKeys) {
  const editable = new Set(roleCapabilityOptions(projection).map(item => item.key));
  // Preserve existing hidden/unknown capabilities; hiding a switch is not a revoke.
  return [...new Set([
    ...(role?.capabilities || []).filter(key => !editable.has(key)),
    ...selectedKeys.filter(key => editable.has(key)),
  ])];
}

export async function readMemberHistoryPage(api, { verseId, subaccountId, actor, cursor, signal }) {
  if (actor?.role !== VERSE_ROLE.OWNER) {
    return { state: 'denied', events: null, message: 'Only the owner can read member history.' };
  }
  if (!Number.isSafeInteger(Number(subaccountId)) || Number(subaccountId) <= 0) {
    return { state: 'unavailable', events: null, message: 'Choose a member to read their history.' };
  }
  try {
    const { data } = await api.get(`/verses/${encodeURIComponent(String(verseId))}/audit/events`, {
      signal, roraLocalVerseRead: true, params: { subaccount_id: subaccountId, cursor, limit: 50 },
    });
    if (data?.available === false || data?.error || !Array.isArray(data?.events)
      || String(data.filter?.subaccountId) !== String(subaccountId)
      || typeof data.complete !== 'boolean'
      || data.complete !== (data.nextCursor == null)) throw new Error('history_unavailable');
    return { state: 'ready', events: data.events, complete: data.complete,
      nextCursor: data.nextCursor, filter: data.filter };
  } catch (error) {
    const denied = [401, 403].includes(error?.response?.status);
    return { state: denied ? 'denied' : 'unavailable', events: null,
      message: denied ? 'You no longer have access to member history.' : 'History couldn’t be loaded. Try again.' };
  }
}

// Input must be a successful, fresh recipe-state read, not cached data retained
// by a denied/unavailable read. Only the caller knows its read generation.
export function reconcileGrantWithdrawal({ state, data }, { channelId, userId }) {
  const grant = data?.grant;
  if (state !== 'ready' || channelId == null || userId == null
    || String(grant?.channelId) !== String(channelId) || String(grant?.userId) !== String(userId)
    || !['active', 'revoked', 'none'].includes(grant?.status)) return { confirmed: false, state: 'unknown' };
  return { confirmed: grant.status === 'revoked', state: grant.status };
}

export async function readGrantWithdrawal(api, { verseId, channelId, userId, actor, signal }) {
  if (actor?.role !== VERSE_ROLE.OWNER) return { confirmed: false, state: 'denied' };
  if ([verseId, channelId, userId].some(id => id == null || String(id).trim() === '')) return { confirmed: false, state: 'unknown' };
  try {
    const { data } = await api.get(`/verses/${encodeURIComponent(String(verseId))}/channels/${encodeURIComponent(String(channelId))}/grants/${encodeURIComponent(String(userId))}`,
      { signal, roraLocalVerseRead: true });
    return reconcileGrantWithdrawal({ state: 'ready', data }, { channelId, userId });
  } catch (error) {
    return { confirmed: false, state: [401, 403].includes(error?.response?.status) ? 'denied' : 'unknown' };
  }
}

export function canDecideReport(actor) {
  return can(actor, VERSE_CAPABILITY.MODERATION_REVIEW) && can(actor, VERSE_CAPABILITY.MODERATION_RESOLVE);
}

export function reportChangePayload(report, { status, note, resolutionAction } = {}) {
  const decided = ['resolved', 'dismissed'].includes(report?.status);
  if (decided && resolutionAction) return { resolution_action: resolutionAction };
  return { ...(status ? { status } : {}), ...(note != null ? { resolution_note: note } : {}),
    ...(resolutionAction ? { resolution_action: resolutionAction } : {}) };
}

// Keep the projected report local to the page, separate from the safe receipt.
// A replay describes the report only. It never proves a target effect.
export function reportStatusMessage(report, { ownerId, actorId } = {}) {
  const status = { resolved: 'resolved', dismissed: 'dismissed', escalated: 'escalated to the owner', reviewing: 'being reviewed' }[report?.status] || 'updated';
  // S2-16: only final decisions project their author. A matching non-final
  // status can confirm the value, but cannot identify who changed it.
  if (!['resolved', 'dismissed'].includes(report?.status)) return `The report is now ${status}.`;
  const person = actorId != null && String(report?.resolved_by) === String(actorId) ? 'you'
    : ownerId != null && String(report?.resolved_by) === String(ownerId) ? 'the owner' : 'someone else';
  return `Already ${status} by ${person}.`;
}

// S2-15: null in a decision response means omitted, not a failed target read.
export function mergeReportDecision(loaded, decision) {
  if (!decision || String(loaded?.id) !== String(decision.id)) return decision;
  return { ...loaded, ...decision, target_summary: decision.target_summary ?? loaded.target_summary };
}

export function reportChangeResult(reportId, { response, error, ownerId } = {}) {
  const answer = error?.response || response;
  const body = answer?.data || {};
  const report = String(body.report?.id) === String(reportId) ? body.report : null;
  const conflict = answer?.status === 409 && body.code === 'REVISION_CONFLICT' && report != null;
  const outcome = governanceOutcome('report-decide', { response, error });
  const finished = report != null && ['resolved', 'dismissed'].includes(report.status)
    && (conflict || outcome.outcomeState === 'confirmed');
  return { outcome: conflict ? { ...outcome, message: reportStatusMessage(report, { ownerId }), automaticResend: false } : outcome,
    report, finished, conflict, target: body.resourceModeration ?? null };
}

export async function sendReportChange(api, { verseId, report, change, ownerId }) {
  const body = reportChangePayload(report, change);
  try {
    const response = await api.patch(`/verses/${encodeURIComponent(String(verseId))}/moderation/reports/${encodeURIComponent(String(report.id))}`, body);
    return reportChangeResult(report.id, { response, ownerId });
  } catch (error) {
    return reportChangeResult(report.id, { error, ownerId });
  }
}
