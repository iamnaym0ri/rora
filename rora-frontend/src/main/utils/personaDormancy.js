export const canDeactivatePersona = row => Boolean(row?.id && row.role !== 'owner' && row.state !== 'deactivated');
export const isDormantPersona = row => row?.state === 'deactivated' && row?.deactivationMeta?.mode === 'dormant';
export function personaControls(payload, row) {
  if (!payload) return payload;
  const controls = (payload.controls || []).filter(control =>
    (control.key !== 'deactivate' || canDeactivatePersona(row)) && (control.key !== 'reactivate' || isDormantPersona(row)));
  if (isDormantPersona(row) && !controls.some(control => control.key === 'reactivate')) controls.push({ key: 'reactivate', label: 'Reactivate' });
  return { ...payload, controls };
}
export function personaDormancyError(error) {
  switch (error?.response?.data?.code) {
    case 'verse_owner_cannot_deactivate': return 'You own this Verse, so your persona must stay active.';
    case 'subaccount_not_found': return 'This persona is no longer available. Reopen Overview to refresh it.';
    case 'subaccount_already_left': return 'You already left this Verse. This persona cannot be made dormant.';
    case 'verse_membership_banned': return 'Your access to this Verse is restricted. This persona cannot be changed.';
    case 'deactivate_unavailable': return 'Dormancy is temporarily unavailable. Your persona has not changed. Try again later.';
    default: return 'Could not confirm this change. Your persona is kept. Please try again.';
  }
}
