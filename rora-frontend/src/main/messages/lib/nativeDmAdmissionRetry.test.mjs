import test from 'node:test';
import assert from 'node:assert/strict';
import { createRecoveryStore } from '../../../platform/recoveryStore.js';
import { nativeRetrySubmission, nativeRetrySource, nativeRetryKey, readFailedNativeDm, finishNativeDmRetry } from './nativeDmAdmissionRetry.js';

const sourceId = '33333333-3333-4333-8333-333333333333';
const replacementId = '44444444-4444-4444-8444-444444444444';
const operationId = '55555555-5555-4555-8555-555555555555';
const target = { verseKey: 'aesthetic_club', verseId: 81, threadId: '11111111-1111-4111-8111-111111111111', surfaceKind: 'direct_message' };
const failed = () => ({ id: sourceId, thread_id: target.threadId, sender_subaccount_id: 9001,
  content: '[sweep-test] saved text', created_at: '2026-10-31T01:00:00.123456Z', _moderation: { admission: { state: 'failed' } } });
const read = (http, extra = {}) => readFailedNativeDm({ http, target, sourceId, self: 9001, current: () => true, ...extra });
test('native history uses its own authority and creation cursor, bounded and fresh', async () => {
  const calls = [];
  const row = await read({ get: async (url, config) => {
    calls.push({ url, config });
    return { data: { messages: calls.length === 1 ? [{ id: replacementId, created_at: '2026-10-31T01:00:00.123457Z' }] : [failed()] } };
  } });
  assert.equal(row.id, sourceId); assert.equal(calls.length, 2);
  assert.equal(calls[0].url, '/verses/dm/messages');
  assert.deepEqual(calls[0].config.params, { verseType: 'aesthetic_club', verseId: 81, threadId: target.threadId, limit: 100 });
  assert.equal(calls[1].config.params.before, '2026-10-31T01:00:00.123457Z');
  assert.equal(calls[0].config.headers['Cache-Control'], 'no-store');
});
for (const [name, change] of Object.entries({ released: row => row._moderation.admission.state = 'released',
  checking: row => row._moderation.admission.state = 'checking', human: row => row._moderation = { viewerVisibility: 'under_review_notice' },
  wrongPersona: row => row.sender_subaccount_id = 9002, wrongThread: row => row.thread_id = replacementId,
  removed: row => row.mediaRemoved = true })) test(`${name} never authorizes replacement`, async () => {
  const row = failed(); change(row);
  await assert.rejects(read({ get: async () => ({ data: { messages: [row] } }) }));
});
test('missing history is bounded; permission failure and retired owner do not authorize writes', async () => {
  let calls = 0;
  await assert.rejects(read({ get: async () => { calls++; return { data: { messages: [{ created_at: `2026-10-${31 - calls}T01:00:00Z` }] } }; } }));
  assert.equal(calls, 4);
  await assert.rejects(read({ get: async () => { throw Error('403'); } }), /403/);
  await assert.rejects(read({ get: async () => { throw Error('unexpected'); } }, { current: () => false }));
});
function setup() {
  const storage = new Map(), events = [];
  const store = createRecoveryStore({ storage: { getItem: key => storage.get(key), setItem: (key, value) => { storage.set(key, value); events.push('save'); } } });
  let row = { id: operationId, snapshot: { fields: { verseKey: target.verseKey, verseId: 81, threadId: target.threadId } } };
  const handle = { scope: `message:native:aesthetic_club:81:${target.threadId}:${nativeRetrySubmission(sourceId)}`, get: () => row,
    clear: () => { events.push('clear'); row = null; return true; } };
  const result = { data: { operation: { operationId, resultId: replacementId, state: 'committed', createdAt: '2026-10-31T01:00:01Z', refreshThread: true } } };
  const args = { http: { delete: async (url, config) => {
    events.push('delete'); assert.ok(store.get(999, nativeRetryKey(target, sourceId)));
    assert.equal(url, `/verses/dm/messages/${sourceId}`); assert.deepEqual(config.data, { verseType: target.verseKey, verseId: 81, threadId: target.threadId });
    return { data: { ok: true, deleted: true, messageId: sourceId } };
  } }, store, account: 999, target, sourceId, handle, result, owned: () => true, current: () => true };
  return { args, events, result, store, handle };
}
test('exact native receipt is durable before cleanup; cleanup settles without another send', async () => {
  const { args, events, store } = setup();
  assert.equal(await finishNativeDmRetry(args), true);
  assert.ok(events.indexOf('save') < events.indexOf('delete'));
  assert.ok(events.indexOf('delete') < events.indexOf('clear'));
  assert.equal(store.get(999, nativeRetryKey(target, sourceId)), null);
});
test('lost cleanup retains receipt and recovery repeats DELETE only', async () => {
  const { args, store, handle } = setup(); let deletes = 0;
  args.http.delete = async () => { deletes++; throw Error('lost'); };
  await assert.rejects(finishNativeDmRetry(args), /lost/);
  assert.equal(store.get(999, nativeRetryKey(target, sourceId)).replacementId, replacementId);
  assert.ok(handle.get());
  args.http.delete = async () => { deletes++; return { data: { ok: true, deleted: true, messageId: sourceId } }; };
  assert.equal(await finishNativeDmRetry({ ...args, result: null }), true);
  assert.equal(deletes, 2);
});
test('leaving after receipt stores cleanup without deleting; reentry finishes it', async () => {
  const { args, events, store } = setup();
  assert.equal(await finishNativeDmRetry({ ...args, current: () => false }), false);
  assert.ok(store.get(999, nativeRetryKey(target, sourceId))); assert.ok(!events.includes('delete'));
  await finishNativeDmRetry({ ...args, result: null }); assert.ok(events.includes('delete'));
});
test('failed journal flush never deletes; retry must flush again', async () => {
  const { args, events, store } = setup();
  store.flush = async () => false;
  await assert.rejects(finishNativeDmRetry(args), /saved/); assert.ok(!events.includes('delete'));
  store.flush = async () => true;
  await finishNativeDmRetry({ ...args, result: null }); assert.ok(events.includes('delete'));
});
test('account retirement during persistence suppresses cleanup', async () => {
  const { args, store, events } = setup(); let owned = true;
  store.flush = async () => { owned = false; return true; };
  assert.equal(await finishNativeDmRetry({ ...args, owned: () => owned }), false);
  assert.ok(!events.includes('delete'));
});
test('malformed DELETE acknowledgment retains both operation and cleanup receipt', async () => {
  const { args, store, handle } = setup(); args.http.delete = async () => ({ data: { ok: true } });
  await assert.rejects(finishNativeDmRetry(args), /not confirmed/);
  assert.ok(handle.get()); assert.ok(store.get(999, nativeRetryKey(target, sourceId)));
});
test('a missing or denied cleanup route is not proof of deletion', async () => {
  for (const status of [403, 404, 503]) {
    const { args, store, handle } = setup(); args.http.delete = async () => { throw { response: { status } }; };
    await assert.rejects(finishNativeDmRetry(args));
    assert.ok(handle.get()); assert.ok(store.get(999, nativeRetryKey(target, sourceId)));
  }
});
for (const [name, change] of Object.entries({ wrongOperation: op => op.operationId = replacementId,
  selfReplacement: op => op.resultId = sourceId, mainId: op => op.resultId = 123,
  absent: op => op.state = 'absent', malformed: op => op.createdAt = 'bad' })) test(`${name} receipt cannot delete`, async () => {
  const { args, result, events } = setup(); change(result.data.operation);
  await assert.rejects(finishNativeDmRetry(args)); assert.ok(!events.includes('delete'));
});
test('namespaces distinguish native UUIDs, Main IDs and Verse instances', () => {
  assert.equal(nativeRetrySource(`a:${nativeRetrySubmission(sourceId)}`), sourceId);
  assert.equal(nativeRetrySource('a:scan_retry_123'), null);
  assert.notEqual(nativeRetryKey(target, sourceId), nativeRetryKey({ ...target, verseId: 82 }, sourceId));
  assert.throws(() => nativeRetryKey({ ...target, surfaceKind: 'channel' }, sourceId));
});
