import { heldTextItems, heldTextReceipt } from './heldText.js';

// held-text-2026-10-30.4: Main profile holds apply only the bio. Image URL
// changes are not part of a later release. Never infer success from HTTP 202.
export const PROFILE_FIELD_LABELS = Object.freeze({ bio: 'Biography', pfpUrl: 'Profile picture', bannerUrl: 'Profile banner', backgroundUrl: 'Profile background' });
const imageFields = ['pfpUrl', 'bannerUrl', 'backgroundUrl'];
export const mainProfileHeldScope = accountId => ({ surface: 'main_profile', target: { type: 'profile', id: String(accountId) } });
const failure = () => Error('The review details could not be confirmed. Your changes are kept.');
function fields(data) {
  if (!Array.isArray(data.heldFields) || data.heldFields.length !== 1 || data.heldFields[0] !== 'bio'
    || !Array.isArray(data.notApplied) || data.notApplied.some(field => !imageFields.includes(field))
    || new Set(data.notApplied).size !== data.notApplied.length) throw failure();
  return { heldFields: ['bio'], notApplied: imageFields.filter(field => data.notApplied.includes(field)) };
}
export function mainProfileHeldItems(data, scope) {
  const items = heldTextItems(data, scope);
  return items.map((item, index) => ({ ...item, ...fields(data.items[index]) }));
}
export function mainProfileHeldReceipt(response, accountId, form, baseline = {}) {
  const data = response?.data;
  if (data?.code !== 'content_held') {
    if (response?.status === 202 || data?.held === true || data?.code === 'held_text_released') throw failure();
    return null;
  }
  if (['pfp', 'banner', 'background'].some(field => form.has(field))) throw failure();
  const item = heldTextReceipt(response, mainProfileHeldScope(accountId), { text: form.get('bio') || '' });
  const metadata = fields(data);
  // Include deliberate URL clears. The .4 server can omit these; retain the
  // draft and report incomplete metadata instead of silently losing a change.
  const expected = imageFields.filter(field => {
    const value = String(form.get(field) || '').trim();
    return value || value !== String(baseline[field] || '').trim();
  });
  if (expected.length !== metadata.notApplied.length || expected.some(field => !metadata.notApplied.includes(field))) throw failure();
  return { ...item, ...metadata };
}
export function mainProfileHeldStatus(data, scope, heldId) {
  const item = data?.item;
  if (data?.ok !== true || item?.heldId !== heldId || item.surface !== scope.surface
    || item.target?.type !== scope.target.type || item.target?.id !== scope.target.id
    || !['held', 'released', 'refused', 'release_failed', 'expired', 'cancelled'].includes(item.state)) throw failure();
  // Terminal responses in .4 can omit field metadata. They only trigger a
  // fresh authorized profile/list read; they never become a saved profile.
  return item.state === 'held' ? mainProfileHeldItems({ ok: true, items: [item] }, scope)[0] : null;
}
