import { PARENT_LINK_ROOT } from './parentLink.js';

// Labels only. The response's allowed choices and role decide availability.
export const CONTROL_LABELS = Object.freeze({
  'privacy.profileVisibility': 'Profile visibility',
  'privacy.friendRequestPolicy': 'Who can send friend requests',
  'privacy.directMessagePolicy': 'Who can message',
  'privacy.showOnlineStatus': 'Show online status',
  'privacy.verseActivityVisibility': 'Verse activity visibility',
  'privacy.friendsActivityVisibility': 'Friends activity visibility',
  'verseSystem.data.allowPersonalization': 'Personalised feed',
  'verseSystem.data.allowTasteLearning': 'Learn interests',
  'verseSystem.data.allowCooccurrenceLearning': 'Learn related interests',
  'minorMode.dmsFromFollowedOnly': 'Messages only from accounts the teen follows',
  'minorMode.adultDiscovery': 'Include the teen in adult discovery',
});
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const scalar = value => typeof value === 'boolean' || typeof value === 'string';
const integer = value => Number.isSafeInteger(value) && value >= 0;
export const validDailyLimit = value => value === null || (Number.isInteger(value) && value >= 15 && value <= 1440 && value % 15 === 0);
export const controlsKey = linkId => `mutation:parent-link:controls:${linkId}`;
export function controlsPath(linkId) {
  if (!uuid(linkId)) throw Error('Invalid link');
  return `${PARENT_LINK_ROOT}/links/${linkId}/controls`;
}
export function controlValueLabel(value) {
  if (value === null) return 'Not set by parent';
  if (value === true) return 'On';
  if (value === false) return 'Off';
  return ({ public: 'Public', private: 'Private', friends: 'Friends', everyone: 'Everyone', none: 'Nobody', self: 'Only the teen', friends_of_friends: 'Friends of friends' })[value] || String(value);
}
export function controlsSnapshot(data, role, requireRole = true) {
  const source = data?.controls;
  if (data?.ok !== true || (requireRole && data.role !== role) || !integer(source?.revision)
    || !object(source.controls) || !validDailyLimit(source.dailyLimitMinutes)
    || !Array.isArray(source.lockedByLaw) || !source.lockedByLaw.every(row => typeof row?.item === 'string' && typeof row.reason === 'string')
    || source.purchases?.offered !== false || source.purchases?.restricted !== true) throw Error('Invalid controls response');
  const controls = {};
  // A partial/unknown contract cannot silently remove a protection from the form.
  if (Object.keys(source.controls).sort().join() !== Object.keys(CONTROL_LABELS).sort().join()) throw Error('Unknown controls contract');
  for (const [path, value] of Object.entries(source.controls)) {
    if (!object(value) || !scalar(value.effective) || !(value.lockedTo === null || scalar(value.lockedTo))
      || !Array.isArray(value.allowed) || !value.allowed.every(scalar) || !scalar(value.minorDefault)
      || typeof value.loosened !== 'boolean' || !['setting', 'minor_mode_rule'].includes(value.kind)) throw Error('Invalid control');
    controls[path] = { effective: value.effective, lockedTo: value.lockedTo, allowed: [...value.allowed],
      minorDefault: value.minorDefault, loosened: value.loosened, kind: value.kind };
  }
  return { revision: source.revision, controls, dailyLimitMinutes: source.dailyLimitMinutes,
    lockedByLaw: source.lockedByLaw.map(row => ({ item: row.item, reason: row.reason })), purchases: { offered: false, restricted: true } };
}
export function controlsDraft(snapshot) {
  return { controls: Object.fromEntries(Object.entries(snapshot.controls).map(([path, value]) => [path, value.lockedTo])), dailyLimitMinutes: snapshot.dailyLimitMinutes };
}
export function controlsPatch(snapshot, draft) {
  if (!object(draft?.controls) || !validDailyLimit(draft.dailyLimitMinutes)) throw Error('Choose a daily limit in steps of 15 minutes.');
  const controls = {};
  for (const [path, value] of Object.entries(draft.controls)) {
    const current = snapshot.controls[path];
    if (!current || (value !== null && !current.allowed.includes(value))) throw Error('A draft choice is no longer available. Review the saved controls.');
    if (value !== current.lockedTo) controls[path] = value;
  }
  return { revision: snapshot.revision, controls, confirm: true,
    ...(draft.dailyLimitMinutes !== snapshot.dailyLimitMinutes ? { dailyLimitMinutes: draft.dailyLimitMinutes } : {}) };
}
export function controlsDirty(snapshot, draft) {
  if (!snapshot || !draft) return false;
  return draft.dailyLimitMinutes !== snapshot.dailyLimitMinutes
    || Object.entries(draft.controls).some(([path, value]) => value !== snapshot.controls[path]?.lockedTo);
}
export function controlsOperation(link, account, body, id) {
  if (!uuid(id) || !uuid(link.linkId) || link.role !== 'parent' || Number(account) !== link.parent?.userId
    || !integer(body?.revision) || body.confirm !== true || !object(body.controls)
    || Object.entries(body.controls).some(([path, value]) => !Object.hasOwn(CONTROL_LABELS, path) || !(value === null || scalar(value)))
    || (Object.hasOwn(body, 'dailyLimitMinutes') && !validDailyLimit(body.dailyLimitMinutes))) throw Error('Invalid controls operation');
  return { v: 1, kind: 'controls', account: Number(account), linkId: link.linkId, teenId: link.teen.userId, id,
    body: { revision: body.revision, controls: { ...body.controls }, confirm: true,
      ...(Object.hasOwn(body, 'dailyLimitMinutes') ? { dailyLimitMinutes: body.dailyLimitMinutes } : {}) } };
}
export function validControlsOperation(saved, link, account) {
  try { return JSON.stringify(saved) === JSON.stringify(controlsOperation(link, account, saved.body, saved.id)); } catch { return false; }
}
export function recordedControls(data, saved) {
  // parentLinkService.readOperation leaves this event kind and its SQL row raw.
  const op = data?.operation, row = op?.result?.controls;
  return data?.ok === true && op?.operationId === saved.id && op.kind === 'controls_changed' && op.status === 200
    && row?.link_id === saved.linkId && Number(row.teen_user_id) === saved.teenId
    && Number(row.revision) === saved.body.revision + 1 && object(row.settings_locks)
    && Object.entries(saved.body.controls).every(([path, value]) => value === null ? !Object.hasOwn(row.settings_locks, path) : row.settings_locks[path] === value)
    && (!Object.hasOwn(saved.body, 'dailyLimitMinutes') || row.daily_limit_minutes === saved.body.dailyLimitMinutes);
}
export function controlsWriteReceipt(response, saved) {
  if (response?.status !== 200 || response.data?.operationId !== saved.id) return false;
  try { return controlsSnapshot(response.data, 'parent', false).revision === saved.body.revision + 1; } catch { return false; }
}
export function controlsRefusal(error) {
  const { status, data } = error?.response || {};
  if (status === 409 && data?.code === 'parent_controls_changed') return 'Controls changed since your review. Your draft is kept; compare it with the saved values before confirming again.';
  if (status === 422 && data?.code === 'control_not_allowed') return 'A draft choice is no longer available. Review the saved controls.';
  if (status === 400 && ['invalid_parent_link_request', 'confirmation_required', 'operation_id_required'].includes(data?.code)) return 'This controls request was refused. Review it before trying again.';
  return null;
}
export function inactiveParentLink(error) {
  return (error?.response?.status === 404 && error.response.data?.code === 'parent_link_not_found')
    || (error?.response?.status === 409 && error.response.data?.code === 'parent_link_not_active');
}
export function usageSnapshot(data) {
  if (data?.ok !== true || typeof data.timeZone !== 'string' || typeof data.timeZoneKnown !== 'boolean'
    || !Array.isArray(data.days) || data.days.length > 30 || !validDailyLimit(data.limit?.dailyLimitMinutes)
    || !integer(data.limit?.usedTodaySeconds) || typeof data.limit?.reached !== 'boolean'
    || typeof data.limit?.resetsAt !== 'string' || !Number.isFinite(Date.parse(data.limit.resetsAt))) throw Error('Invalid usage response');
  const days = data.days.map(row => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row?.day) || !(row.seconds === null || integer(row.seconds)) || typeof row.complete !== 'boolean') throw Error('Invalid usage day');
    return { day: row.day, seconds: row.seconds, complete: row.complete };
  });
  return { timeZone: data.timeZone, timeZoneKnown: data.timeZoneKnown, days, limit: { ...data.limit } };
}
