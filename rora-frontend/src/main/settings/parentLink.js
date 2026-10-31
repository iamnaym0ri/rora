// Parent-link .5 presentation and lifecycle protocol. Eligibility is server-owned.
export const PARENT_LINK_ROOT = '/rora/main/parent-link';
export const PARENT_LINK_RECOVERY = 'mutation:parent-link:lifecycle';
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const userId = value => Number.isSafeInteger(value) && value > 0;
const text = value => typeof value === 'string' ? value : '';
export const parentLinkName = person => text(person?.displayName) || (person?.username ? `@${text(person.username)}` : 'Rora account');
export const parentLinkNoticePath = target => target?.route === 'parent_link' ? '/settings?section=parentLink' : null;

function party(value) {
  if (!object(value) || !userId(value.userId)) throw Error('Invalid parent-link party');
  // No avatars, URLs or profile enrichment; invitees are not discoverable here.
  return { userId: value.userId, username: text(value.username), displayName: text(value.displayName) };
}
function item(value, account, role, invitation, states) {
  const id = value?.[invitation ? 'invitationId' : 'linkId'];
  if (!uuid(id) || value.role !== role || !states.includes(value.state)) throw Error('Invalid parent-link item');
  const teen = party(value.teen);
  const parent = invitation ? { username: text(value.parent?.username) } : party(value.parent);
  if ((role === 'teen' && teen.userId !== Number(account)) || (!invitation && role === 'parent' && parent.userId !== Number(account))) throw Error('Wrong parent-link account');
  if (invitation && !parent.username) throw Error('Missing invited username');
  return { [invitation ? 'invitationId' : 'linkId']: id, state: value.state, role, teen, parent,
    expiresAt: text(value.expiresAt), revision: value.revision };
}
export function parentLinkSnapshot(data, account) {
  if (data?.ok !== true || !('asTeen' in data) || !('asParent' in data)) throw Error('Invalid parent-link response');
  let asTeen = null, asParent = null;
  if (data.asTeen !== null) {
    const teen = data.asTeen, eligibility = teen?.eligibility;
    if (!object(teen) || typeof eligibility?.canInvite !== 'boolean' || !Array.isArray(eligibility.reasons)
      || !eligibility.reasons.every(reason => typeof reason === 'string') || !('invitation' in teen) || !('link' in teen)) throw Error('Invalid eligibility');
    asTeen = { eligibility: { canInvite: eligibility.canInvite, reasons: [...eligibility.reasons], region: text(eligibility.region) },
      invitation: teen.invitation === null ? null : item(teen.invitation, account, 'teen', true, ['invited']),
      link: teen.link === null ? null : item(teen.link, account, 'teen', false, ['active']) };
    if (asTeen.invitation && asTeen.link) throw Error('Conflicting parent-link state');
  }
  if (data.asParent !== null) {
    const parent = data.asParent;
    if (!Array.isArray(parent?.invitations) || !Array.isArray(parent?.links)
      || !Number.isSafeInteger(parent.capacity?.max) || !Number.isSafeInteger(parent.capacity?.active)
      || parent.capacity.max < 1 || parent.capacity.active < 0) throw Error('Invalid parent-link list');
    asParent = { invitations: parent.invitations.map(value => item(value, account, 'parent', true, ['invited'])),
      links: parent.links.map(value => item(value, account, 'parent', false, ['active'])), capacity: { ...parent.capacity } };
  }
  return { asTeen, asParent };
}

export function parentLinkOperation(kind, target, input, account, id) {
  if (!uuid(id) || !userId(Number(account))) throw Error('Invalid operation');
  const body = { confirm: true };
  if (kind === 'invite') {
    const username = text(input?.parentUsername).trim();
    if (!/^[^\s]{1,40}$/.test(username) || target != null) throw Error('Enter the exact parent username.');
    body.parentUsername = username;
    if (input?.region) {
      if (!/^[A-Z]{2}$/.test(input.region)) throw Error('Choose your state.');
      body.region = input.region;
    }
  } else if (!['cancel', 'accept', 'decline', 'end'].includes(kind) || !uuid(target)) throw Error('Invalid action');
  return { v: 1, account: Number(account), id, kind, target: target ?? null, body };
}
export function validParentLinkOperation(value, account) {
  try {
    const expected = parentLinkOperation(value.kind, value.target, value.body, account, value.id);
    return value.v === 1 && value.account === Number(account) && value.body?.confirm === true
      && Object.keys(value).sort().join() === Object.keys(expected).sort().join()
      && Object.keys(value.body).sort().join() === Object.keys(expected.body).sort().join()
      && Object.keys(expected.body).every(key => expected.body[key] === value.body[key]);
  } catch { return false; }
}
export function parentLinkPath(operation) {
  if (!validParentLinkOperation(operation, operation.account)) throw Error('Invalid saved operation');
  return operation.kind === 'invite' ? `${PARENT_LINK_ROOT}/invitations`
    : `${PARENT_LINK_ROOT}/${operation.kind === 'end' ? 'links' : 'invitations'}/${operation.target}/${operation.kind}`;
}
export function canParentLinkAction(snapshot, kind, target) {
  if (!snapshot) return false;
  if (kind === 'invite') return snapshot.asTeen?.eligibility.canInvite === true && !snapshot.asTeen.invitation && !snapshot.asTeen.link;
  if (kind === 'cancel') return snapshot.asTeen?.invitation?.invitationId === target;
  if (kind === 'accept' || kind === 'decline') return snapshot.asParent?.invitations.some(row => row.invitationId === target)
    && (kind === 'decline' || snapshot.asParent.capacity.active < snapshot.asParent.capacity.max);
  return kind === 'end' && (snapshot.asTeen?.link?.linkId === target || snapshot.asParent?.links.some(row => row.linkId === target));
}
export function parentLinkReceipt(data, operation, status, recorded = false) {
  // The operation endpoint's result omits ok/operationId. Its envelope supplies them.
  if (recorded) {
    const receipt = data?.operation;
    if (data?.ok !== true || receipt?.operationId !== operation.id || receipt?.kind !== operation.kind) return false;
    return parentLinkReceipt({ ...receipt.result, ok: true, operationId: operation.id }, operation, receipt.status);
  }
  if (data?.ok !== true || data.operationId !== operation.id || status !== (operation.kind === 'invite' ? 201 : 200)) return false;
  try {
    const invitation = ['invite', 'cancel', 'decline'].includes(operation.kind);
    const role = ['invite', 'cancel'].includes(operation.kind) ? 'teen' : operation.kind === 'end' ? data.link?.role : 'parent';
    if (!['teen', 'parent'].includes(role)) return false;
    const states = { invite: 'invited', cancel: 'cancelled', decline: 'declined', accept: 'active', end: 'ended' };
    const result = item(data[invitation ? 'invitation' : 'link'], operation.account, role, invitation, [states[operation.kind]]);
    return operation.kind === 'invite' ? result.parent.username === operation.body.parentUsername
      : result[invitation ? 'invitationId' : 'linkId'] === operation.target;
  } catch { return false; }
}
const refusals = {
  invalid_parent_link_request: [400, 'This request is not valid. Refresh parent links before trying again.'],
  confirmation_required: [400, 'Confirm the change before sending it.'],
  operation_id_required: [400, 'This request could not be identified. Refresh parent links.'],
  not_known_minor: [403, 'This account is not eligible to invite a parent.'],
  parent_not_eligible: [403, 'This account is not eligible to accept a parent link.'],
  region_required: [422, 'Choose your state to check whether parent links are available.'],
  region_not_supported: [422, 'Parent links are not available in your state.'],
  parent_unavailable: [422, "We can't send an invitation to that account."],
  invitation_open: [409, 'An invitation or link is already open. Check the current status below.'],
  invitation_unavailable: [409, 'This invitation is no longer available. Check the current status below.'],
  parent_link_not_active: [409, 'This link is no longer active. Check the current status below.'],
  parent_link_capacity: [409, 'This parent account has reached its link limit.'],
  parent_link_not_found: [404, 'This invitation or link is no longer available to this account.'],
};
export function parentLinkRefusal(error) {
  const rule = refusals[error?.response?.data?.code];
  return rule && rule[0] === error.response.status ? rule[1] : null;
}
