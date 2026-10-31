import { heldTextItems, heldTextReceipt } from '../platform/heldText.js';

export const SETTINGS_OPERATION = 'route:verse_profile PATCH /settings';
const PATH_OPERATION = 'route:verse_profile POST /settings/path';
const fields = ['displayName', 'username', 'bio', 'links'];
const object = value => value && typeof value === 'object' && !Array.isArray(value);
export const cloneSettings = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
export const settingsReviewScope = (verseId, verseType) => ({ surface: 'verse_profile',
  target: { type: 'verse_profile', id: verseId != null ? String(verseId) : `predefined:${verseType}` },
  context: { ...(verseId != null ? { verseId: String(verseId) } : {}), verseType: String(verseType).trim().toLowerCase() } });
export const settingsRecoveryKey = scope => `mutation:verse-settings:1:${scope.target.id}`;
const failure = () => Error('The settings review could not be confirmed. Your draft is kept.');

// The generic profile editor emits a whole profile group. Send only changed
// leaves so an unchanged image/crop does not turn a text save into a mixed save.
// Arrays and deliberate clears remain atomic values.
export function settingsPatch(before, after) {
  const patch = {};
  for (const [key, value] of Object.entries(after || {})) {
    if (['__proto__', 'constructor', 'prototype'].includes(key)) continue;
    if (JSON.stringify(before?.[key]) === JSON.stringify(value)) continue;
    if (object(value) && object(before?.[key])) {
      const children = settingsPatch(before[key], value);
      if (Object.keys(children).length) patch[key] = children;
    } else patch[key] = cloneSettings(value);
  }
  return patch;
}
export function mergeSettingsPatch(base, patch) {
  const result = cloneSettings(object(base) ? base : {});
  for (const [key, value] of Object.entries(patch || {})) {
    if (['__proto__', 'constructor', 'prototype'].includes(key)) continue;
    result[key] = object(value) ? mergeSettingsPatch(result[key], value) : cloneSettings(value);
  }
  return result;
}
// A pending save is never replayed. Keep only author input needed to restore
// the editor, not fetched settings or image URLs (which may be signed).
export function settingsKeptPatch(patch) {
  const draft = cloneSettings(patch), omitted = [];
  for (const key of ['pfp', 'banner']) if (Object.hasOwn(draft.profile || {}, key)) {
    if (draft.profile[key]) { delete draft.profile[key]; omitted.push(`profile.${key}`); }
  }
  return { patch: draft, omitted };
}
function validateFields(item, expected) {
  const prefixes = !item.operation?.scope ? ['patch.profile.', 'profile.'] : [item.operation.scope === PATH_OPERATION ? 'profile.' : 'patch.profile.'];
  const allowed = prefixes.flatMap(prefix => fields.map(field => `${prefix}${field}`));
  if (!Array.isArray(item.heldFields) || !item.heldFields.length || item.heldFields.some(field => !allowed.includes(field))
    || !Array.isArray(item.notApplied) || item.notApplied.length) throw failure();
  if (expected && (item.heldFields.length !== expected.length || expected.some(field => !item.heldFields.includes(field)))) throw failure();
  return item;
}
export function settingsHeldItems(data, scope) {
  if (data?.ok !== true || !Array.isArray(data.items)) throw failure();
  const items = data.items.filter(item => [SETTINGS_OPERATION, PATH_OPERATION].includes(item.operation?.scope)
    || (!item.operation?.scope && item.heldFields?.some(field => field.startsWith('patch.profile.') || field.startsWith('profile.'))))
    .map(item => !item.operation?.scope ? { ...item, operation: undefined } : item);
  return heldTextItems({ ok: true, items }, scope).map(item => validateFields(item));
}
export function settingsHeldReceipt(response, scope, patch, operation) {
  const data = response?.data;
  if (data?.code !== 'content_held') {
    if (response?.status !== 200 || data?.ok !== true || data?.held || !object(data?.settings)) throw failure();
    return null;
  }
  const expected = Object.keys(patch.profile || {}).map(field => `patch.profile.${field}`);
  if (Object.keys(patch).length !== 1 || !patch.profile || data.operation?.scope !== operation.scope || data.operation?.id !== operation.id) throw failure();
  // Use the author's submitted values; never render server-supplied HTML/copy.
  const text = Object.values(patch.profile).map(value => typeof value === 'string' ? value : JSON.stringify(value)).join('\n');
  return validateFields(heldTextReceipt(response, scope, { text, kind: 'edit' }), expected);
}
export function canonicalSettings(response) {
  if (response?.status !== 200 || response.data?.ok !== true || !object(response.data.settings) || response.data.held) throw failure();
  return response.data;
}
