import { PARENT_LINK_ROOT } from './parentLink.js';

export const DATA_SCOPES = Object.freeze({ profile_text: 'Display name and bio', avatar: 'Profile picture reference', usage: 'Recorded time use' });
export const dataKey = linkId => `mutation:parent-link:data:${linkId}`;
export const dataPath = linkId => `${PARENT_LINK_ROOT}/links/${linkId}/data`;
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const instant = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
const categories = ['account', 'profile', 'settings', 'age records', 'usage days', 'content counts'];
const fields = { account: ['username', 'email', 'createdAt', 'birthday'], profile: ['displayName', 'bio', 'avatar', 'banner', 'background'],
  'age records': ['signals'], 'usage days': ['days'], 'content counts': ['posts', 'comments', 'messagesSent', 'note'] };
function jsonValue(value, depth = 0) {
  if (depth > 12) throw Error('Data too deeply nested');
  if (value === null || typeof value === 'boolean' || typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value))) return value;
  if (Array.isArray(value)) return value.map(v => jsonValue(v, depth + 1));
  if (!object(value)) throw Error('Invalid data value');
  if (Object.keys(value).some(key => ['__proto__', 'constructor', 'prototype'].includes(key))) throw Error('Invalid data field');
  return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, jsonValue(entry, depth + 1)]));
}
export function parentDataSnapshot(data, link) {
  if (data?.ok !== true || data.linkId !== link.linkId || data.teenUserId !== link.teen.userId || !instant(data.generatedAt) || !/^\d{4}-\d{2}-\d{2}T/.test(data.generatedAt)
    || !Array.isArray(data.categories) || data.categories.length !== categories.length || JSON.stringify(data).length > 2_000_000) throw Error('Invalid data response');
  const seen = new Set();
  const rows = data.categories.map(row => {
    if (!categories.includes(row?.category) || seen.has(row.category) || !object(row.fields)) throw Error('Invalid category');
    seen.add(row.category);
    const allowed = fields[row.category];
    if (allowed && (Object.keys(row.fields).length !== allowed.length || allowed.some(key => !Object.hasOwn(row.fields, key)))) throw Error('Invalid category fields');
    return { category: row.category, fields: jsonValue(row.fields) };
  });
  return { ok: true, linkId: data.linkId, teenUserId: data.teenUserId, generatedAt: data.generatedAt, categories: rows };
}
export function deleteOperation(account, link, scopes, id) {
  const selected = [...new Set(scopes)].sort();
  if (!uuid(id) || !uuid(link.linkId) || link.role !== 'parent' || Number(account) !== link.parent.userId || !selected.length || selected.some(scope => !Object.hasOwn(DATA_SCOPES, scope))) throw Error('Invalid deletion');
  return { v: 1, id, account: Number(account), linkId: link.linkId, teenUserId: link.teen.userId, body: { scopes: selected, confirm: true } };
}
export function validDeleteOperation(value, account, link) {
  try { return JSON.stringify(value) === JSON.stringify(deleteOperation(account, link, value.body.scopes, value.id)); } catch { return false; }
}
// Receipt recovery needs only identifiers from our own durable request. This
// skeleton never grants active-link authority or supplies a profile snapshot.
export function detachedDataLink(value, account) {
  const link = { linkId: value?.linkId, role: 'parent', parent: { userId: Number(account) }, teen: { userId: value?.teenUserId } };
  return Number.isSafeInteger(value?.teenUserId) && value.teenUserId > 0 && validDeleteOperation(value, account, link) ? link : null;
}
export function deleteReceipt(response, pending, lookup = false) {
  if (response?.status !== 200 || response.data?.ok !== true) throw Error('Unconfirmed deletion');
  let body = response.data;
  if (lookup) {
    const op = body.operation;
    if (op?.operationId !== pending.id || !['data_deleted', 'data_delete'].includes(op.kind) || op.status !== 200) throw Error('Wrong deletion receipt');
    body = op.result;
  }
  if (body?.ok !== true || body.operationId !== pending.id || !Array.isArray(body.deleted) || !Array.isArray(body.notDeleted)) throw Error('Invalid deletion receipt');
  const accounted = [...body.deleted, ...body.notDeleted.map(row => row?.scope)];
  if (accounted.length !== pending.body.scopes.length || new Set(accounted).size !== accounted.length
    || accounted.some(scope => !pending.body.scopes.includes(scope))
    || body.notDeleted.some(row => !['legal_hold', 'not_present'].includes(row.reason))) throw Error('Incomplete deletion receipt');
  return { deleted: [...body.deleted], notDeleted: body.notDeleted.map(({ scope, reason }) => ({ scope, reason })) };
}
export const EVENT_LABELS = Object.freeze({ invited: 'Parent invited', accepted: 'Link accepted', declined: 'Invitation declined', cancelled: 'Invitation cancelled', expired: 'Invitation expired', ended: 'Link ended', controls_changed: 'Controls changed', data_reviewed: 'Data reviewed', data_downloaded: 'Data downloaded', data_deleted: 'Data deleted' });
export function parentEventsPage(data) {
  if (data?.ok !== true || !Array.isArray(data.events) || data.events.length > 101
    || !(data.nextCursor === null || (typeof data.nextCursor === 'string' && /^[A-Za-z0-9_-]{1,2048}$/.test(data.nextCursor)))) throw Error('Invalid event page');
  const seen = new Set();
  const events = data.events.map(row => {
    if (!uuid(row?.id) || seen.has(row.id) || !Object.hasOwn(EVENT_LABELS, row.kind) || !['teen', 'parent', 'system'].includes(row.by) || !instant(row.at)) throw Error('Invalid event');
    seen.add(row.id);
    // Never render arbitrary detail values. Only the contract's scope/path codes.
    const codes = ['scopes', 'changed', 'loosened', 'categories'].flatMap(key => Array.isArray(row.detail?.[key]) ? row.detail[key].filter(value => typeof value === 'string' && /^[a-zA-Z_. ]{1,80}$/.test(value)) : []);
    return { id: row.id, kind: row.kind, by: row.by, at: row.at, codes };
  });
  return { events, nextCursor: data.nextCursor };
}
