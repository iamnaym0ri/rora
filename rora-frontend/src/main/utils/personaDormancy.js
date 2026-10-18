export const canDeactivatePersona = row => Boolean(row?.id && row.role !== 'owner' && row.state !== 'deactivated');
export const personaControls = (payload, row) => payload ? { ...payload,
  controls: (payload.controls || []).filter(control => control.key !== 'deactivate' || canDeactivatePersona(row)),
} : payload;
export function personaDormancyError(error) {
  switch (error?.response?.data?.code) {
    case 'verse_owner_cannot_deactivate': return 'You own this Verse, so your persona must stay active.';
    case 'subaccount_not_found': return 'This persona is no longer available. Reopen Overview to refresh it.';
    default: return 'Could not confirm this change. Your persona is kept. Please try again.';
  }
}
