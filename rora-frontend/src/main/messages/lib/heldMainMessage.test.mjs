import test from 'node:test';
import assert from 'node:assert/strict';
import { mainMessageHeldTarget, mainMessageHeldReceipt, mainMessageHeldItems } from './heldMainMessage.js';
import { createReliableActions } from '../../../platform/reliableActions.js';
import { createSessionBoundary } from '../../../platform/sessionBoundary.js';
import { createRecoveryStore } from '../../../platform/recoveryStore.js';
const receipt = { ok: true, code: 'content_held', held: true, heldId: 'd3a3e794-02c4-46bd-8360-d80a3addce3d', ...mainMessageHeldTarget(991) };
const makeStore = () => {
  const values = new Map();
  return createRecoveryStore({ storage: { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k) } });
};
test('Main DM held receipt accepts JSON, multipart and recovered snapshots without delivery data', () => {
  const form = new FormData(); form.append('text', 'zqxv-canary-hold'); form.append('threadId', '991');
  for (const job of [
    { payload: { text: 'zqxv-canary-hold' } }, { payload: form },
    { actions: { get: () => ({ snapshot: { fields: { text: 'zqxv-canary-hold' } } }) } },
    { actions: { get: () => ({ snapshot: { fields: [...form] } }) } },
  ]) {
    const held = mainMessageHeldReceipt({ data: receipt, status: 202 }, { threadId: 991, ...job });
    assert.equal(held.text, 'zqxv-canary-hold'); assert.equal(held.state, 'held'); assert.equal(held.id, undefined);
  }
  assert.equal(mainMessageHeldReceipt({ data: receipt, reconciled: true }, { threadId: 991, row: { body: 'saved original' } }).text, 'saved original');
  const edit = { ...receipt, kind: 'edit', target: { type: 'main_message', id: '900' }, context: { messageId: '900' } };
  const job = { threadId: 991, messageId: '900', payload: { text: 'edit' } };
  assert.equal(mainMessageHeldReceipt({ data: edit, status: 202 }, job, { kind: 'edit' }).kind, 'edit');
  for (const data of [receipt, { ...edit, context: { messageId: '901' } }, { ...edit, target: { type: 'main_message', id: '901' } }]) {
    assert.throws(() => mainMessageHeldReceipt({ data, status: 202 }, job, { kind: 'edit' }));
  }
  assert.throws(() => mainMessageHeldReceipt({ data: edit, status: 202 }, { ...job, messageId: null }, { kind: 'edit' }));
});
test('wrong thread/surface, malformed receipt, and empty text preserve evidence; normal delivery is unchanged', () => {
  const job = { threadId: 991, payload: { text: 'zqxv-canary-hold' } };
  for (const data of [{ ...receipt, target: { type: 'main_thread', id: '992' } }, { ...receipt, surface: 'verse_dm' },
    { ...receipt, heldId: 'bad' }, { ...receipt, code: 'unknown' }, { ...receipt, ok: false }]) {
    assert.throws(() => mainMessageHeldReceipt({ status: 202, data }, job));
  }
  assert.throws(() => mainMessageHeldReceipt({ status: 200, data: receipt }, job));
  assert.throws(() => mainMessageHeldReceipt({ status: 202, data: receipt }, { threadId: 991 }));
  assert.throws(() => mainMessageHeldReceipt({ reconciled: true }, job));
  assert.throws(() => mainMessageHeldReceipt({ data: {}, reconciled: true }, job));
  assert.equal(mainMessageHeldReceipt({ status: 201, data: { payload: { id: 123 } } }, job), null);
});
test('lost acknowledgement restarts with same receipt ID, one POST, exact original payload and reply', async () => {
  const store = makeStore(), boundary = createSessionBoundary(); boundary.reset(999);
  const calls = [], snapshot = { fields: { threadId: '991', text: 'zqxv-canary-hold', replyToMessageId: '900' } };
  const options = { store, boundary, buildBody: s => s.fields, uuid: () => '999-op', http: {
    post: async (url, body, config) => { calls.push({ url, body, id: config.headers['Idempotency-Key'] }); throw Error('lost'); },
    get: async url => { assert.equal(url, '/rora/main/actions/main_message/999-op'); return { status: 202, data: { ...receipt, ok: undefined, operationId: '999-op', state: 'held', kind: 'create' } }; },
  } };
  const first = createReliableActions(options);
  await assert.rejects(first.run(999, 'thread', { endpoint: '/rora/main/messages/send', kind: 'main_message', snapshot }));
  const restarted = createReliableActions(options), response = await restarted.run(999, 'thread');
  const held = mainMessageHeldReceipt(response, { threadId: '991', actions: { get: () => restarted.get(999, 'thread') } });
  assert.equal(held.heldId, receipt.heldId); assert.equal(calls.length, 1); assert.deepEqual(calls[0].body, snapshot.fields);
  assert.equal(calls[0].id, '999-op'); assert(restarted.clear(999, 'thread')); assert.equal(restarted.get(999, 'thread'), null);
});
test('Main held edit reads require a loaded canonical message from the current thread', () => {
  const item = { ...receipt, kind: 'edit', target: { type: 'main_message', id: '900' }, context: { messageId: '900' }, text: 'held edit', state: 'held', createdAt: '2026-10-30T12:00:00Z' };
  const scope = mainMessageHeldTarget(991), canonical = { id: '900', threadId: '991' };
  const read = messages => mainMessageHeldItems({ ok: true, items: [item] }, scope, messages);
  assert.equal(read([canonical]).length, 1);
  for (const rows of [[], [{ ...canonical, pending: true }], [{ ...canonical, failed: true }], [{ ...canonical, threadId: '992' }], [{ ...canonical, id: '901', body: item.text }]]) assert.deepEqual(read(rows), []);
  assert.deepEqual(mainMessageHeldItems({ ok: true, items: [{ ...item, context: { messageId: 'other' } }] }, scope, [canonical]), []);
  assert.throws(() => mainMessageHeldItems({ ok: true, items: [item, item] }, scope, [canonical]));
});
test('mismatched held operation status never releases or replays the original journal', async () => {
  const store = makeStore(), boundary = createSessionBoundary(); boundary.reset(999);
  let sends = 0;
  const actions = createReliableActions({ store, boundary, uuid: () => 'original', http: {
    post: async () => { sends++; throw Error('lost'); },
    get: async () => ({ status: 202, data: { ...receipt, kind: 'create', state: 'held', operationId: 'other' } }),
  } });
  await assert.rejects(actions.run(999, 'thread', { endpoint: '/send', kind: 'main_message', snapshot: { fields: { text: 'saved' } } }));
  await assert.rejects(actions.run(999, 'thread')); await assert.rejects(actions.peek(999, 'thread'));
  assert.equal(sends, 1); assert.equal(actions.get(999, 'thread').id, 'original'); assert.equal(actions.clear(999, 'thread'), false);
});
test('canonical held-operation cancellation restores saved text without sending or fabricating delivery', async () => {
  const store = makeStore(), boundary = createSessionBoundary(); boundary.reset(999);
  let sends = 0;
  const actions = createReliableActions({ store, boundary, uuid: () => 'original', http: {
    post: async url => { if (url.endsWith('/cancel')) return { status: 200, data: { state: 'cancelled', held: false, heldId: receipt.heldId, operationId: 'original' } }; sends++; throw Error('lost'); },
  } });
  const snapshot = { fields: { text: 'saved', threadId: '991' } };
  await assert.rejects(actions.run(999, 'thread', { endpoint: '/send', kind: 'main_message', snapshot }));
  assert.deepEqual(await actions.cancelOperation(999, 'thread'), { state: 'cancelled', snapshot });
  assert.equal(sends, 1); assert.equal(actions.get(999, 'thread'), null);
});
test('malformed cancellation receipt keeps original no-send journal; corrected receipt permits local cleanup only', async () => {
  const store = makeStore(), boundary = createSessionBoundary(); boundary.reset(999);
  let result = { ...receipt, target: { type: 'main_thread', id: 'wrong' } }, sends = 0, cancels = 0;
  const actions = createReliableActions({ store, boundary, http: {
    post: async url => { if (url.endsWith('/cancel')) { cancels++; return { status: 200, data: { state: 'committed', result } }; } sends++; throw Error('lost'); },
  } });
  await assert.rejects(actions.run(999, 'thread', { endpoint: '/send', kind: 'main_message', snapshot: { fields: { text: 'zqxv-canary-hold' } } }));
  const original = actions.get(999, 'thread');
  const validateResult = data => mainMessageHeldReceipt({ data, reconciled: true }, { threadId: 991, actions: { get: () => actions.get(999, 'thread') } });
  await assert.rejects(actions.cancelOperation(999, 'thread', { validateResult }), error => error.removalState === 'committed' && !error.message.includes('already sent'));
  assert.equal(actions.get(999, 'thread').id, original.id);
  assert.deepEqual(actions.get(999, 'thread').snapshot, original.snapshot);
  assert.equal(actions.get(999, 'thread').removal, 'committed');
  await assert.rejects(actions.run(999, 'thread'), { code: 'operation_removal_pending' });
  result = undefined;
  await assert.rejects(actions.cancelOperation(999, 'thread', { validateResult }));
  assert.equal(actions.get(999, 'thread').id, original.id);
  result = receipt;
  const outcome = await actions.cancelOperation(999, 'thread', { validateResult });
  assert.equal(outcome.result.heldId, receipt.heldId); assert.equal(actions.get(999, 'thread'), null);
  assert.equal(sends, 1); assert.equal(cancels, 3);
});
