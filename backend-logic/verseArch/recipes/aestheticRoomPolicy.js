// Aesthetic is the predefined experience. Self-Verse recipes share the
// aesthetic_club template; that template (or a display name) is not identity.
export function isAestheticVerse(verse) {
  const key = String(verse?.template_key || verse?.slug || '').trim().toLowerCase();
  return verse?.is_predefined === true && ['aesthetics', 'aesthetic'].includes(key);
}

export function roomCreationCapabilities(verse, userId) {
  return {
    canCreateRooms: Number(userId) > 0
      && Number(verse?.owner_user_id) === Number(userId)
      && !isAestheticVerse(verse),
  };
}

export const AESTHETIC_ROOM_REFUSAL = Object.freeze({
  code: 'aesthetic_room_creation_disabled',
  error: 'New rooms are not available in Aesthetic Verse.',
});
