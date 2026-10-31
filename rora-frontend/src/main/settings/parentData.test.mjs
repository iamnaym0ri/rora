import test from 'node:test';
import assert from 'node:assert/strict';
import { createRecoveryStore } from '../../platform/recoveryStore.js';
import { createParentDataController } from './parentDataController.js';
import { dataKey, parentDataSnapshot, deleteOperation, validDeleteOperation, deleteReceipt, parentEventsPage, detachedDataLink } from './parentData.js';
import { dataLink as link, dataOperationId as id, parentData, dataEvent } from '../../../tests/fixtures/parent-data.mjs';
const fail = (status, code) => ({ response: { status, data: { code } } });
function harness({ role = 'parent', store: supplied, owns, emit } = {}) {
  const disk = new Map(), calls = [], exports = [];
  const store = supplied || createRecoveryStore({ storage: { getItem: k => disk.get(k), setItem: (k, v) => disk.set(k, v), removeItem: k => disk.delete(k) } });
  const state = { data: parentData(), pages: [{ ok: true, events: [dataEvent()], nextCursor: null }], record: null, loss: '', readError: null, statusError: null, writes: 0, changes: 0, invalidations: 0, delayed: null };
  const api = {
    async get(url, options) {
      calls.push(['get', url, options]);
      if (url.includes('/operations/')) {
        if (state.statusError) throw state.statusError;
        if (!state.record) throw fail(404, 'parent_link_operation_not_found');
        return { status: 200, data: { ok: true, operation: structuredClone(state.record) } };
      }
      if (state.readError) throw state.readError;
      if (state.delayed) await state.delayed;
      return { status: 200, data: structuredClone(url.endsWith('/events') ? state.pages.shift() : state.data) };
    },
    async post(url, body, options) {
      calls.push(['post', url, structuredClone(body), options]); state.writes++;
      assert.equal(store.get(998, dataKey(link.linkId)).id, options.headers['Idempotency-Key']);
      if (state.refusal) throw state.refusal;
      if (state.loss === 'before') throw Error('Transport lost');
      const result = { ok: true, operationId: id, deleted: body.scopes, notDeleted: [] };
      state.record = { operationId: id, kind: 'data_deleted', status: 200, result };
      if (state.loss === 'after') throw Error('Transport lost');
      return { status: 200, data: result };
    },
  };
  const controller = createParentDataController({ account: role === 'parent' ? 998 : 999, link: { ...link, role }, api, store, owns, emit, newId: () => id,
    exportData: async data => { exports.push(data); return 'download_requested'; }, changed: () => state.changes++, invalidated: () => state.invalidations++ });
  return { controller, store, state, calls, exports, api };
}
test('snapshot is bound to linked teen; known categories only; plain JSON values, never markup', () => {
  const data = parentData(); const snapshot = parentDataSnapshot(data, link);
  assert.equal(snapshot.categories[1].fields.bio, data.categories[1].fields.bio);
  for (const patch of [{ linkId: id }, { teenUserId: 30 }, { generatedAt: 'invalid' }, { generatedAt: '2026/10/30' }, { categories: data.categories.slice(1) }]) assert.throws(() => parentDataSnapshot({ ...data, ...patch }, link));
  data.categories[0].fields.token = 'fixture'; assert.throws(() => parentDataSnapshot(data, link));
  data.categories[0].fields = JSON.parse('{"__proto__":{}}'); assert.throws(() => parentDataSnapshot(data, link));
});
test('durable deletion binds identity, scopes, UUID, explicit confirmation, no extra payload', () => {
  const saved = deleteOperation(998, link, ['usage', 'avatar', 'usage'], id);
  assert.deepEqual(saved.body, { scopes: ['avatar', 'usage'], confirm: true });
  assert(validDeleteOperation(saved, 998, link));
  for (const value of [{ ...saved, account: 30 }, { ...saved, teenUserId: 30 }, { ...saved, extra: true }, { ...saved, body: { scopes: ['account'], confirm: true } }]) assert(!validDeleteOperation(value, 998, link));
  assert.throws(() => deleteOperation(999, { ...link, role: 'teen' }, ['usage'], id));
});
test('detached recovery accepts only this account exact saved request, never profile data or another account', () => {
  const saved = deleteOperation(998, link, ['usage'], id);
  assert.equal(detachedDataLink(saved, 998).linkId, link.linkId);
  assert.equal(detachedDataLink(saved, 999), null);
  assert.equal(detachedDataLink({ ...saved, teenUserId: '999' }, 998), null);
  assert.equal(detachedDataLink({ ...saved, body: { scopes: ['account'], confirm: true } }, 998), null);
  assert.equal(detachedDataLink({ ...saved, profile: { name: 'bad' } }, 998), null);
});
test('receipt needs positive matching operation and exact scope accounting, including retained data', () => {
  const saved = deleteOperation(998, link, ['usage', 'avatar'], id);
  const result = { ok: true, operationId: id, deleted: ['avatar'], notDeleted: [{ scope: 'usage', reason: 'legal_hold' }] };
  assert.equal(deleteReceipt({ status: 200, data: result }, saved).notDeleted[0].reason, 'legal_hold');
  const receipt = { status: 200, data: { ok: true, operation: { operationId: id, kind: 'data_deleted', status: 200, result } } };
  assert.deepEqual(deleteReceipt(receipt, saved, true).deleted, ['avatar']);
  for (const patch of [{ operationId: link.linkId }, { deleted: [] }, { notDeleted: [{ scope: 'usage', reason: 'unknown' }] }, { deleted: ['avatar', 'avatar'] }]) assert.throws(() => deleteReceipt({ status: 200, data: { ...result, ...patch } }, saved));
  receipt.data.operation.kind = 'end'; assert.throws(() => deleteReceipt(receipt, saved, true));
});
test('mount reads no audited data/history; review and export are explicit and not persisted', async () => {
  const h = harness(); await h.controller.start(); assert.equal(h.calls.length, 0);
  await h.controller.review(); assert(h.controller.state().data); assert.equal(h.store.get(998, dataKey(link.linkId)), null);
  await h.controller.download(); assert.equal(h.exports.length, 1); assert.equal(h.controller.state().data, null);
  assert.match(h.controller.state().notice, /Download requested/);
});
test('teen cannot review/export/delete; explicit activity stays available', async () => {
  const h = harness({ role: 'teen' }); await h.controller.review(); await h.controller.download(); await h.controller.delete(['usage'], true);
  assert.equal(h.calls.length, 0); await h.controller.events(); assert.equal(h.controller.state().events.length, 1);
});
test('deletion requires confirmation, one durable POST, receipt and cleanup before success', async () => {
  const h = harness(); await h.controller.delete(['usage'], false); assert.equal(h.state.writes, 0);
  await Promise.all([h.controller.delete(['usage'], true), h.controller.delete(['usage'], true)]);
  assert.equal(h.state.writes, 1); assert.equal(h.state.changes, 1); assert.equal(h.store.get(998, dataKey(link.linkId)), null);
  assert.deepEqual(h.controller.state().result.deleted, ['usage']);
});
test('lost acknowledgement recovers result by status with no second mutation', async () => {
  const h = harness(); h.state.loss = 'after'; await h.controller.delete(['avatar'], true);
  assert.equal(h.state.writes, 1); assert.equal(h.controller.state().pending, null); assert(h.calls.some(c => c[1].includes('/operations/')));
});
test('404 is unknown: checks/remount retain the original and only offer explicit retry', async () => {
  const h = harness(); h.state.loss = 'before'; await h.controller.delete(['usage'], true);
  const saved = h.store.get(998, dataKey(link.linkId)); assert(saved); assert.match(h.controller.state().error, /not confirmed/);
  assert.equal(h.controller.state().retryAllowed, true);
  await h.controller.check(); await h.controller.delete(['avatar'], true); assert.equal(h.state.writes, 1);
  h.controller.stop(); const next = harness({ store: h.store }); await next.controller.start();
  assert.equal(next.state.writes, 0); assert.deepEqual(next.controller.state().pending, saved);
  assert.equal(next.controller.state().retryAllowed, true);
  next.state.record = { operationId: id, kind: 'data_deleted', status: 200, result: { ok: true, operationId: id, deleted: ['usage'], notDeleted: [] } };
  await next.controller.check(); assert.equal(next.controller.state().pending, null); assert.equal(next.state.writes, 0);
  assert.equal(next.controller.state().retryAllowed, false);
});

test('explicit retry checks status again and dispatches one identical durable request', async () => {
  const h = harness(); h.state.loss = 'before'; await h.controller.delete(['avatar', 'usage'], true);
  const original = h.calls.find(row => row[0] === 'post'); const saved = h.store.get(998, dataKey(link.linkId));
  h.state.loss = ''; const before = h.calls.length;
  await Promise.all([h.controller.retry(), h.controller.retry(), h.controller.delete(['profile_text'], true)]);
  assert.equal(h.calls[before][0], 'get'); assert(h.calls[before][1].endsWith(`/operations/${saved.id}`));
  const retried = h.calls.filter(row => row[0] === 'post'); assert.equal(retried.length, 2);
  assert.equal(retried[1][1], original[1]); assert.deepEqual(retried[1][2], original[2]);
  assert.equal(retried[1][3].headers['Idempotency-Key'], original[3].headers['Idempotency-Key']);
  assert.deepEqual(h.controller.state().result.deleted, saved.body.scopes);
  assert.equal(h.store.get(998, dataKey(link.linkId)), null); assert.equal(h.state.changes, 1);
});

test('a late committed receipt found on retry settles without another POST', async () => {
  const h = harness(); h.state.loss = 'before'; await h.controller.delete(['usage'], true);
  h.state.record = { operationId: id, kind: 'data_deleted', status: 200, result: { ok: true, operationId: id, deleted: ['usage'], notDeleted: [] } };
  await h.controller.retry(); assert.equal(h.state.writes, 1); assert.equal(h.controller.state().pending, null);
  assert.equal(h.controller.state().retryAllowed, false); assert.equal(h.state.changes, 1);
});

test('retry status failures, mismatched receipts and nonexact 404 never dispatch or forget the request', async () => {
  for (const error of [fail(503, 'parent_link_unavailable'), fail(404, 'parent_link_not_found'), fail(409, 'parent_link_not_active'), fail(404, 'unmapped'), fail(403, 'account_restricted'), Error('Timeout'), null]) {
    const h = harness(); h.state.loss = 'before'; await h.controller.delete(['usage'], true);
    const saved = h.store.get(998, dataKey(link.linkId));
    h.state.statusError = error;
    if (!error) h.state.record = { operationId: id, kind: 'ended', status: 200, result: {} };
    await h.controller.retry(); assert.equal(h.state.writes, 1); assert.equal(h.controller.state().retryAllowed, false);
    assert.deepEqual(h.store.get(998, dataKey(link.linkId)), saved); assert.equal(h.controller.state().result, null);
    await h.controller.retry(); assert.equal(h.state.writes, 1);
  }
});

test('exact write refusals settle retry without success or a hold disclosure', async () => {
  for (const [status, code] of [[409, 'data_deletion_unavailable'], [409, 'parent_link_not_active'], [404, 'parent_link_not_found']]) {
    const h = harness(); h.state.loss = 'before'; await h.controller.delete(['usage'], true);
    h.state.refusal = fail(status, code); await h.controller.retry();
    assert.equal(h.state.writes, 2); assert.equal(h.controller.state().pending, null); assert.equal(h.controller.state().retryAllowed, false);
    assert.equal(h.store.get(998, dataKey(link.linkId)), null); assert.equal(h.controller.state().result, null); assert.equal(h.state.changes, 0);
    assert.match(h.controller.state().error, code === 'data_deletion_unavailable' ? /can't be deleted right now/ : /request was refused/);
    assert.equal(h.state.invalidations, code === 'data_deletion_unavailable' ? 0 : 1);
    assert(!h.controller.state().error.includes('legal hold'));
    await h.controller.retry(); await h.controller.check(); assert.equal(h.state.writes, 2);
  }
});

test('unmapped retry answers keep the saved identity with no automatic third POST', async () => {
  for (const [status, code] of [[503, 'parent_link_unavailable'], [409, 'idempotency_conflict'], [403, 'account_restricted'], [400, 'data_deletion_unavailable'], [404, 'parent_link_not_active']]) {
    const h = harness(); h.state.loss = 'before'; await h.controller.delete(['usage'], true);
    const saved = h.store.get(998, dataKey(link.linkId)); h.state.refusal = fail(status, code);
    await h.controller.retry(); await h.controller.check();
    assert.equal(h.state.writes, 2); assert.deepEqual(h.store.get(998, dataKey(link.linkId)), saved);
    assert.equal(h.controller.state().result, null); assert.match(h.controller.state().error, /not confirmed/);
  }
});

test('retry rechecks durability, exact journal and sibling fences after status', async () => {
  for (const mutate of [
    h => { h.store.flush = async () => false; },
    h => { h.store.put(998, 'mutation:parent-link:lifecycle', { fixture: true }, 'mutation'); },
    h => { h.store.put(998, `mutation:parent-link:controls:${link.linkId}`, { fixture: true }, 'mutation'); },
    h => { const saved = h.store.get(998, dataKey(link.linkId)); h.store.put(998, dataKey(link.linkId), { ...saved, body: { scopes: ['avatar'], confirm: true } }, 'mutation'); },
  ]) {
    const h = harness(); h.state.loss = 'before'; await h.controller.delete(['usage'], true);
    const get = h.api.get; h.api.get = async (...args) => { try { return await get(...args); } finally { mutate(h); } };
    await h.controller.retry(); assert.equal(h.state.writes, 1); assert(h.controller.state().pending); assert.equal(h.controller.state().retryAllowed, false);
  }
});

test('stop or account retirement during retry status prevents dispatch', async () => {
  for (const stop of [false, true]) {
    let owner = true; const h = harness({ owns: () => owner }); h.state.loss = 'before'; await h.controller.delete(['usage'], true);
    const get = h.api.get; let release; h.api.get = async (...args) => { await new Promise(r => { release = r; }); return get(...args); };
    const retry = h.controller.retry(); await new Promise(r => setImmediate(r));
    if (stop) h.controller.stop(); else owner = false;
    release(); await retry; assert.equal(h.state.writes, 1); assert(h.store.get(998, dataKey(link.linkId)));
  }
});
test('status 409/503 cannot clear request or report deletion success', async () => {
  for (const status of [409, 503]) {
    const h = harness(); h.state.loss = 'after'; h.state.statusError = fail(status, 'parent_link_unavailable');
    await h.controller.delete(['avatar'], true); assert(h.controller.state().pending); assert.equal(h.controller.state().result, null);
  }
});
test('durability failure prevents POST; controls/lifecycle pending also fence deletion', async () => {
  const h = harness(); h.store.flush = async () => false;
  await h.controller.delete(['usage'], true); assert.equal(h.state.writes, 0); assert(h.controller.state().pending);
  for (const key of ['mutation:parent-link:lifecycle', `mutation:parent-link:controls:${link.linkId}`]) {
    const other = harness(); other.store.put(998, key, { fixture: true }, 'mutation');
    await other.controller.delete(['usage'], true); assert.equal(other.state.writes, 0);
  }
});
test('failed durable removal keeps confirmed response pending for status recovery', async () => {
  const h = harness(); h.store.removeAndFlush = async () => false;
  await h.controller.delete(['usage'], true); assert(h.controller.state().pending); assert.equal(h.controller.state().result, null);
});
test('authority failure clears in-memory data/activity and invalidates link', async () => {
  const h = harness(); await h.controller.review(); await h.controller.events();
  h.state.readError = fail(404, 'parent_link_not_found'); await h.controller.review();
  assert.equal(h.controller.state().data, null); assert.equal(h.controller.state().events, null); assert.equal(h.state.invalidations, 1);
});
test('invalidation clears private data without making another audited GET or replaying a pending request', async () => {
  const h = harness(); await h.controller.review(); await h.controller.events(); const count = h.calls.length;
  h.controller.invalidate(); assert.equal(h.controller.state().data, null); assert.equal(h.controller.state().events, null); assert.equal(h.calls.length, count);
  h.state.loss = 'before'; await h.controller.delete(['usage'], true); h.controller.invalidate();
  assert(h.controller.state().pending); assert.equal(h.state.writes, 1);
});
test('hide and session stop reject late reviewed data and export responses', async () => {
  for (const action of ['review', 'download']) {
    const h = harness(); let release; h.state.delayed = new Promise(r => { release = r; });
    const reading = h.controller[action](); await new Promise(r => setImmediate(r)); h.controller.hide(); release(); await reading;
    assert.equal(h.controller.state().data, null); assert.equal(h.exports.length, 0);
    h.state.delayed = new Promise(r => { release = r; }); const another = h.controller[action](); await new Promise(r => setImmediate(r)); h.controller.stop(); release(); await another;
    assert.equal(h.controller.state().data, null); assert.equal(h.exports.length, 0);
  }
});
test('account boundary crossing suppresses an export and all late output', async () => {
  let owns = true, release; const h = harness({ owns: () => owns });
  h.state.delayed = new Promise(r => { release = r; }); const reading = h.controller.download();
  await new Promise(r => setImmediate(r)); owns = false; release(); await reading; assert.equal(h.exports.length, 0);
});
test('event paging deduplicates IDs, strips arbitrary detail, rejects loops and conflicts', async () => {
  const h = harness(); h.state.pages = [
    { ok: true, events: [dataEvent()], nextCursor: 'cursor1' },
    { ok: true, events: [dataEvent(), dataEvent(2, 'data_deleted')], nextCursor: 'cursor2' },
    { ok: true, events: [], nextCursor: 'cursor1' },
  ];
  await h.controller.events(); await h.controller.events(true); assert.equal(h.controller.state().events.length, 2);
  assert(!JSON.stringify(h.controller.state().events).includes('must not render')); assert.equal(h.calls.at(-1)[2].params.cursor, 'cursor1');
  await h.controller.events(true); assert.equal(h.controller.state().events, null); assert(h.controller.state().error);
  h.state.pages = [{ ok: true, events: [dataEvent()], nextCursor: 'new' }, { ok: true, events: [dataEvent(1, 'ended')], nextCursor: null }];
  await h.controller.events(); await h.controller.events(true); assert.equal(h.controller.state().events, null);
  assert.throws(() => parentEventsPage({ ok: true, events: [dataEvent(), dataEvent()], nextCursor: null }));
});

test('typed deletion refusal does not report success, replay or disclose a hold reason', async () => {
  const h = harness(); h.state.refusal = fail(409, 'data_deletion_unavailable');
  await h.controller.delete(['usage'], true);
  assert.equal(h.state.writes, 1); assert.equal(h.controller.state().pending, null);
  assert.equal(h.controller.state().result, null); assert.equal(h.state.changes, 0);
  assert.match(h.controller.state().error, /can't be deleted right now/);
  assert.match(h.controller.state().error, /rora-contact@rorasocial.com/);
  assert.equal(h.calls.filter(c => c[1].includes('/operations/')).length, 0);
  await h.controller.check(); assert.equal(h.state.writes, 1);
});
