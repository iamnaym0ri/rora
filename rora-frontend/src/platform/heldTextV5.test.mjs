import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { heldTextReceipt, heldTextItems, readHeldTextPages, readHeldOperation } from './heldText.js';
import { createReliableActions } from './reliableActions.js';
import { createSessionBoundary } from './sessionBoundary.js';
import { createRecoveryStore } from './recoveryStore.js';
import { sendFailureDecision } from './reliableSendPolicy.js';
import { commentDeliveryState } from '../main/feed/commentDelivery.js';
import { mainMessageHeldItems, mainMessageHeldTarget } from '../main/messages/lib/heldMainMessage.js';
const id = 'b55348a8-2f37-4ee0-908c-6a0567061641';
const scope = { surface: 'reader_comment', target: { type: 'reader_comment', id: '9997' }, context: { verseId: '9999', workId: '9998', commentId: '9997' } };
const operation = { scope: 'route:reader_comment PATCH /:id/reader/works/:workId/discussion/:commentId', id };
const item = { ...scope, heldId: id, kind: 'edit', state: 'held', text: 'zqxv-canary-hold', createdAt: '2026-10-30T12:00:00Z',
  operation, operationId: id, deliveryUnconfirmed: true, heldFields: ['text'], notApplied: [] };
const fixtureError = (status, data) => Object.assign(Error('fixture'), { response: { status, data } });

test('v5 metadata and exact namespace survive ACK and own reads', () => {
  const contract = JSON.parse(readFileSync(new URL('../../../docs/reports/platform-sweep-2026-10/server/contracts/held-text-contract.json', import.meta.url)));
  assert.equal(contract.version, 'held-text-2026-10-30.7'); // Incorporated .7 adds refuse-only profiles; these namespace/ACK assertions still apply.
  assert.equal(contract.operationScopes.table['reader_comment PATCH /verses/:id/reader/works/:workId/discussion/:commentId'], operation.scope);
  const ack = heldTextReceipt({ status: 202, data: { ...item, ok: true, code: 'content_held', held: true } }, scope, { kind: 'edit', text: item.text });
  const read = heldTextItems({ ok: true, items: [ack] }, scope)[0];
  assert.deepEqual(read.operation, operation); assert.equal(read.deliveryUnconfirmed, true);
  assert.deepEqual(read.heldFields, ['text']); assert.deepEqual(read.notApplied, []);
  for (const change of [{ operation: { ...operation, id: 'bad' } }, { operationId: 'different' }, { deliveryUnconfirmed: 'true' }, { heldFields: ['text', 'text'] }]) {
    assert.throws(() => heldTextItems({ ok: true, items: [{ ...item, ...change }] }, scope));
  }
});
test('complete contextual pages, including ties beyond limit, retain all identities', async () => {
  const rows = Array.from({ length: 75 }, (_, index) => ({ ...item, heldId: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}` }));
  const calls = [];
  const http = { get: async (url, config) => {
    calls.push({ url, ...config });
    return { data: { ok: true, items: calls.length === 1 ? rows : [{ ...item }], nextCursor: calls.length === 1 ? 'opaque-next' : null } };
  } };
  const data = await readHeldTextPages(http, { surface: scope.surface, ...scope.context });
  assert.equal(heldTextItems(data, scope).length, 76);
  assert.deepEqual(calls[1].params, { surface: scope.surface, ...scope.context, limit: 50, cursor: 'opaque-next' });
});
test('incomplete, looping, duplicate, denied and retired pages never produce a partial success', async () => {
  for (const next of [undefined, '', 2]) await assert.rejects(readHeldTextPages({ get: async () => ({ data: { ok: true, items: [item], nextCursor: next } }) }, {}));
  await assert.rejects(readHeldTextPages({ get: async () => ({ data: { ok: true, items: [], nextCursor: 'loop' } }) }, {}));
  let calls = 0;
  await assert.rejects(readHeldTextPages({ get: async () => ({ data: { ok: true, items: [item], nextCursor: ++calls === 1 ? 'next' : null } }) }, {}));
  calls = 0;
  await assert.rejects(readHeldTextPages({ get: async () => { if (++calls === 2) throw fixtureError(403, {}); return { data: { ok: true, items: [item], nextCursor: 'next' } }; } }, {}));
  let live = true; calls = 0;
  await assert.rejects(readHeldTextPages({ get: async () => { calls++; live = false; return { data: { ok: true, items: [], nextCursor: 'next' } }; } }, {}, { current: () => live }));
  assert.equal(calls, 1);
});
test('exact read-only recovery binds namespace, operation and parent context for every state', async () => {
  const calls = [], http = { get: async (url, config) => { calls.push({ url, config }); return { status: 200, data: { ok: true, item } }; } };
  assert.equal((await readHeldOperation(http, operation, scope)).state, 'held');
  assert.deepEqual(calls[0].config.params, { scope: operation.scope, operationId: id });
  for (const state of ['released', 'refused', 'release_failed', 'expired', 'cancelled', 'unresolved']) {
    const result = await readHeldOperation({ get: async () => ({ status: 200, data: { ok: true, item: { ...item, state, text: undefined, reason: state === 'release_failed' ? 'operation_committed' : undefined } } }) }, operation, scope);
    assert.equal(result.state, state); assert.equal(result.text, undefined); assert.deepEqual(result.operation, operation);
  }
  for (const change of [{ operation: { ...operation, scope: 'different' } }, { operation: { ...operation, id: 'different' } }, { context: { ...scope.context, verseId: 'other' } }]) {
    await assert.rejects(readHeldOperation({ get: async () => ({ status: 200, data: { ok: true, item: { ...item, ...change } } }) }, operation, scope));
  }
  await assert.rejects(readHeldOperation({ get: async () => { throw fixtureError(404, { code: 'held_operation_not_found' }); } }, operation, scope));
});
test('Main edits with kept thread context render without loading the older canonical message', () => {
  const edit = { ...item, surface: 'main_dm', target: { type: 'main_message', id: '9997' }, context: { threadId: '991', messageId: '9997' } };
  assert.equal(mainMessageHeldItems({ ok: true, items: [edit] }, mainMessageHeldTarget(991), []).length, 1);
  assert.equal(mainMessageHeldItems({ ok: true, items: [{ ...edit, context: { ...edit.context, threadId: '992' } }] }, mainMessageHeldTarget(991), [{ id: '9997', threadId: '991' }]).length, 0);
});
function journal(http) {
  const values = new Map(), boundary = createSessionBoundary(); boundary.reset(999);
  const store = createRecoveryStore({ storage: { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) } });
  return createReliableActions({ store, boundary, http, uuid: () => id });
}
test('unresolved outcome persists without automatic or explicit resend; read-only check remains possible', async () => {
  let sends = 0, reads = 0;
  const error = fixtureError(409, { code: 'held_text_outcome_unknown', state: 'unresolved', committed: null, heldId: id });
  const actions = journal({ post: async () => { sends++; throw error; }, get: async () => { reads++; throw error; } });
  const snapshot = { text: 'kept' };
  await assert.rejects(actions.run(999, 'thread', { snapshot, endpoint: '/send', kind: 'main_message' }));
  assert.equal(actions.get(999, 'thread').state, 'unknown'); assert.equal(actions.clear(999, 'thread'), false);
  assert.equal(commentDeliveryState(actions.get(999, 'thread')).retry, false);
  assert.deepEqual(sendFailureDecision(error, 0), { action: 'stop', outcome: 'unknown', reason: 'Delivery could not be confirmed. Check the conversation before sending again.', retry: false });
  await assert.rejects(actions.run(999, 'thread')); assert.equal(sends, 1); assert.equal(reads, 0);
  await assert.rejects(actions.run(999, 'thread', { checkOnly: true })); assert.equal(reads, 1); assert.equal(sends, 1);
  assert.deepEqual(actions.get(999, 'thread').snapshot, snapshot);
});
test('cancellation accepts only explicit cancelled/committed outcomes and preserves uncertainty', async () => {
  for (const answer of [{ status: 200, data: {} }, { status: 202, data: { state: 'held' } }, { status: 200, data: { state: 'cancelled', operationId: 'wrong' } }, fixtureError(409, { code: 'held_text_outcome_unknown' }), fixtureError(404, { code: 'held_text_not_found' })]) {
    let sends = 0;
    const actions = journal({ post: async url => { if (url.endsWith('/cancel')) { if (answer instanceof Error) throw answer; return answer; } sends++; throw Error('lost'); } });
    await assert.rejects(actions.run(999, 'thread', { snapshot: { text: 'kept' }, endpoint: '/send', kind: 'main_message' }));
    assert.deepEqual(await actions.cancelOperation(999, 'thread'), { state: 'remove_pending' });
    assert.equal(actions.get(999, 'thread').removal, 'unknown'); assert.equal(sends, 1);
  }
  const result = { payload: { id: '9997' } };
  const actions = journal({ post: async url => { if (url.endsWith('/cancel')) return { status: 200, data: { state: 'committed', committed: true, operationId: id, result } }; throw Error('lost'); } });
  await assert.rejects(actions.run(999, 'thread', { snapshot: { text: 'kept' }, endpoint: '/send', kind: 'main_message' }));
  assert.deepEqual(await actions.cancelOperation(999, 'thread'), { state: 'committed', result });
  assert.equal(actions.get(999, 'thread'), null);
});
