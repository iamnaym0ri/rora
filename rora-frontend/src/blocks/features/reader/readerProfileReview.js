import { heldTextItems, heldTextReceipt } from '../../../platform/heldText.js';

export const READER_PROFILE_OPERATION = 'route:verse_profile PATCH /:id/reader/profiles/me';
export const READER_PROFILE_FIELDS = Object.freeze({ displayName: 'Display name', bio: 'Biography', links: 'Links', avatar: 'Profile picture' });
export const readerProfileScope = verseId => ({ surface: 'verse_profile', target: { type: 'verse_profile', id: String(verseId) }, context: { verseId: String(verseId) } });
export const readerProfileRecoveryKey = verseId => `mutation:reader-profile:1:${verseId}`;
// readerRoutes rateLimit runs before the gate; readerRuntimeService validates
// these fields before updateProfileDataForSubAccId. Generic 4xx is not proof.
export function readerProfileUnsentFailure(error) {
  const { status, data } = error?.response || {};
  if (data?.heldId || data?.committed || data?.reason === 'operation_committed') return null;
  if (status === 400 && data?.code === 'READER_PROFILE_INVALID') return { message: 'Check the display name, biography, links and profile picture, then save again.' };
  if (status === 429 && data?.code === 'RATE_LIMITED') return { message: 'Too many profile changes. Try again later.' };
  return null;
}
const textFields = ['displayName', 'bio', 'links'];
const fail = () => Error('The profile review could not be confirmed. Your changes are kept.');
const sameSet = (a, b) => Array.isArray(a) && a.length === b.length && new Set(a).size === a.length && b.every(key => a.includes(key));

function fields(item, payload) {
  if (!Array.isArray(item.heldFields) || !item.heldFields.length || item.heldFields.some(key => !textFields.includes(key))
    || new Set(item.heldFields).size !== item.heldFields.length || !Array.isArray(item.notApplied)
    || item.notApplied.some(key => key !== 'avatar') || new Set(item.notApplied).size !== item.notApplied.length) throw fail();
  if (payload && (!sameSet(item.heldFields, Object.keys(payload).filter(key => textFields.includes(key)))
    || !sameSet(item.notApplied, Object.keys(payload).filter(key => !textFields.includes(key))))) throw fail();
  return item;
}
export function readerProfileHeldReceipt(response, verseId, payload, operation) {
  const data = response?.data;
  if (data?.code !== 'content_held') {
    if (response?.status !== 200 || data?.held === true || data?.code === 'held_text_released') throw fail();
    return null;
  }
  if (data.operation?.scope !== operation.scope || data.operation?.id !== operation.id) throw fail();
  // The preview is local submitted text, never trusted server copy or HTML.
  const text = [payload.displayName, payload.bio, ...(payload.links || []).map(link => `${link.label || ''} ${link.url || ''}`.trim())].join('\n');
  return fields(heldTextReceipt(response, readerProfileScope(verseId), { text, kind: 'edit' }), payload);
}
export function readerProfileHeldItems(data, scope, payload) {
  if (data?.ok !== true || !Array.isArray(data.items)) throw fail();
  const items = data.items.filter(item => {
    // Settings holds share the target; their profile.* fields belong to that editor.
    if (item?.operation?.scope && item.operation.scope !== READER_PROFILE_OPERATION) return false;
    return item?.operation?.scope === READER_PROFILE_OPERATION || item?.heldFields?.some(key => textFields.includes(key));
  }).map(item => item.operation?.scope == null && item.operation?.id == null ? { ...item, operation: undefined } : item);
  return heldTextItems({ ok: true, items }, scope).map(item => {
    if (item.kind !== 'edit') throw fail();
    return fields(item, payload);
  });
}
export function readerProfileCanonical(data, subaccountId) {
  const p = data?.profile;
  if (!p || String(p.subaccountId) !== String(subaccountId) || typeof p.displayName !== 'string'
    || typeof p.bio !== 'string' || !Array.isArray(p.links)) throw fail();
  return p;
}
// Persist only the author's draft and stable resource descriptors. Never signed
// image URLs, the viewed profile, credentials or a member's saved-work list.
export function readerProfileKeptDraft(draft) {
  const avatar = draft.avatar?.resourceId && draft.avatar.renditionKey === 'avatar.sq'
    ? { resourceId: String(draft.avatar.resourceId), renditionKey: 'avatar.sq' } : null;
  return { displayName: String(draft.displayName || ''), bio: String(draft.bio || ''),
    links: (draft.links || []).map(({ label, url }) => ({ label: String(label || ''), url: String(url || '') })),
    avatar, avatarChanged: Boolean(draft.avatarChanged), stagedAvatarResourceId: draft.stagedAvatarResourceId || null, avatarBusy: false };
}
