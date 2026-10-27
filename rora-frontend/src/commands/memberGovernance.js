import { can, VERSE_CAPABILITY } from './verseAuthority.js';

export const memberActionLabels = { mute: 'Timeout', unmute: 'End timeout', kick: 'Remove member', ban: 'Ban', unban: 'Unban', set_role: 'Change role' };
const refusals = {
  rank_peer_or_higher: 'You cannot act on another moderator or the owner.',
  owner_only: 'Only the owner can do this.', owner_untouchable: 'The owner cannot be moderated.',
  self: 'You cannot moderate yourself.', member_not_active: 'This person is no longer an active member.',
  member_not_banned: 'This person is not banned.', role_unchanged: 'They already have this role.',
  unknown_role: 'This role is no longer available. Refresh the roles and choose again.',
  role_removed: 'This role was removed. Refresh the roles and choose again.',
  not_authorized: 'You no longer have permission to do this.', target_not_found: 'This member is no longer available.',
  invalid_field: 'Check the selected role and try again.', invalid_request: 'Check the fields and try again.',
};
export function memberRefusal(reason) { return refusals[reason] || 'The change was refused. Refresh the member before trying again.'; }

const roleRefusals = {
  invalid_id: 'This role cannot be saved; return to Roles and create a new role.',
  reserved_id: 'This role uses a reserved identity; return to Roles and create a new role.',
  unknown_capability: 'A permission is no longer recognised; refresh the roles and review the selected permissions.',
  owner_exclusive_capability: 'A selected permission belongs only to the owner and cannot be granted to a role.',
  empty_bundle: 'Choose at least one permission for this role.',
  duplicate_id: 'Two roles have the same identity; refresh the roles before trying again.',
  over_limit: 'The Verse has reached its custom role limit; remove an unused role before adding another.',
  unknown_role: 'This role is no longer available; refresh the roles and choose again.',
};

export function roleSaveRefusal(body, submittedRoles = []) {
  if (body?.code === 'ROLE_IN_USE') {
    const names = (Array.isArray(body.roles) ? body.roles : []).map(role => role.label || role.id).filter(Boolean);
    return `${names.length ? names.map(name => `“${name}”`).join(', ') : 'A role omitted from this save'} still ${names.length <= 1 ? 'has' : 'have'} members. Nothing was saved. Review the current roles before saving again; your draft is kept.`;
  }
  if (!Array.isArray(body?.rejectedRoles) || !body.rejectedRoles.length) return null;
  return body.rejectedRoles.map(rejected => {
    const name = submittedRoles.find(role => role.id === rejected.id)?.label;
    return `${name ? `“${name}”: ` : ''}${roleRefusals[rejected.reason] || 'This role was refused; refresh the roles and review it before trying again.'}`;
  }).join(' ');
}

export function memberActions(actor, member, roles, viewerId) {
  if (!member || !can(actor, VERSE_CAPABILITY.MEMBERS_MODERATE)
    || String(member.id) === String(viewerId) || member.role === 'owner') return [];
  const owner = actor.role === 'owner';
  const peer = ['mod', 'moderator'].includes(member.role) || roles?.find(role => role.id === member.custom_role)?.capabilities?.includes(VERSE_CAPABILITY.MEMBERS_MODERATE);
  if (!owner && (roles == null || (member.status === 'active' && peer))) return [];
  if (member.status === 'banned') return owner ? ['unban'] : [];
  if (member.status !== 'active') return owner ? ['ban'] : [];
  return [...(member.restriction?.mutedUntil ? ['unmute'] : ['mute']), 'kick', ...(owner ? ['ban', 'set_role'] : [])];
}

export function roleWireList(roles) {
  return (roles || []).map(role => ({ id: role.id, label: role.label, capabilities: [...(role.capabilities || [])].sort() })).sort((a, b) => a.id.localeCompare(b.id));
}
export function sameRoles(a, b) { return JSON.stringify(roleWireList(a)) === JSON.stringify(roleWireList(b)); }
export function rolePermissionGroup(key) {
  if (/members|moderation/.test(key)) return 'People and reports';
  if (/resources|chat/.test(key)) return 'Content';
  if (/analytics|diagnostics/.test(key)) return 'Information';
  return 'Access and participation';
}

export function memberLinks(links) {
  return (Array.isArray(links) ? links : []).flatMap(item => {
    try { const url = new URL(typeof item === 'string' ? item : item?.url);
      return ['https:', 'http:'].includes(url.protocol) ? [{ url: url.href, label: item?.label || url.hostname }] : [];
    } catch { return []; }
  });
}
