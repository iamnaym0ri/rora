import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRoomOperations, roomOperationKey, finishRoomReplacement, roomRecoveryText } from './roomOperations.js';
import { createRecoveryStore } from './recoveryStore.js';
import { createSessionBoundary } from './sessionBoundary.js';
const raw = readFileSync(new URL('../../../docs/reports/platform-sweep-2026-10/server/contracts/cs6-room-retry-contract.json', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
assert.equal(createHash('sha256').update(raw).digest('hex'), '0b3026bf630ae2f40fdfd89a2299b0e8f6050282f1431199b595b3f7a626ae96');
const fixtures = JSON.parse(raw).examples;
const operationId = fixtures.keyedSend.body.operation.id;
const sourceId = fixtures.statusCommitted.body.replacesMessageId;
const target = { verseType: 'anime', channelKey: 'general' }, key = roomOperationKey(target);
function harness() {
  let disk, durable = true, mode = 'lost', read = 'statusNotFound', mutate = () => {};
  const calls = [], boundary = createSessionBoundary(); boundary.reset(999);
  const store = createRecoveryStore({ storage: { getItem: () => disk, setItem: (_, value) => disk = value, flush: async () => durable } });
  const answer = name => {
    const fixture = fixtures[name], body = structuredClone(fixture.body);
    if (name === 'statusCommitted') { body.replacesMessageId = null; }
    mutate(body);
    if (fixture.status >= 400) throw Object.assign(Error('fixture'), { response: { status: fixture.status, data: body } });
    return { status: fixture.status, data: body };
  };
  const http = {
    async post(url, body, config) {
      calls.push({ url, body, config });
      assert.equal(store.get(999, key)?.id, operationId, 'durable operation precedes POST');
      if (url.endsWith('/cancel')) return answer(mode === 'cancelWon' ? 'cancelCancelled' : 'cancelCommitted');
      if (mode === 'lost') throw Error('lost ACK');
      if (mode === 'receiptFlushFailure') { durable = false; return answer('keyedSend'); }
      return answer(mode);
    },
    async get(url) { calls.push({ url }); if (read === 'bare404') throw Object.assign(Error('unknown'), { response: { status: 404, data: {} } }); return answer(read); },
  };
  const factory = () => createRoomOperations({ store, boundary, http, uuid: () => operationId });
  return { store, boundary, calls, factory, ops: factory(), mode: value => mode = value, read: value => read = value, flush: value => durable = value, mutate: value => mutate = value };
}
const body = () => ({ ...target, content: '[sweep-test] hello' });
test('expired room operation has a local Dismiss without retry or cancellation', async () => {
  const h = harness(); await assert.rejects(h.ops.execute(999, key, { body: body() }));
  assert.equal(await h.ops.clear(999, key), false, 'unknown cannot be locally dismissed');
  h.read('statusExpired'); await assert.rejects(h.ops.execute(999, key, { mode: 'check' }));
  const count = h.calls.length;
  h.flush(false); assert.equal(await h.ops.clear(999, key), false); assert.ok(h.ops.get(999, key));
  h.flush(true); assert.equal(await h.ops.clear(999, key), true); assert.equal(h.ops.get(999, key), null);
  assert.equal(h.calls.length, count, 'Dismiss performs no HTTP operation');
});
for (const visibility of ['removed_notice', 'stripped', 'under_review_notice', 'own_content']) {
  for (const statusRead of [false, true]) test(`${visibility} ${statusRead ? 'status' : 'send'} projection survives receipt recovery without local text fallback`, async () => {
    const h = harness();
    if (statusRead) await assert.rejects(h.ops.execute(999, key, { body: body() }));
    else h.mode('keyedSend');
    h.read('statusCommitted');
    const projected = visibility === 'own_content' ? '[sweep-test] approved projection' : '';
    h.mutate(data => {
      const message = data.result?.message || data.message;
      if (message) { message.content = projected; message._moderation = { viewerVisibility: visibility }; }
    });
    const result = await h.ops.execute(999, key, statusRead ? { mode: 'check' } : { body: body() });
    assert.equal(result.data.message.content, projected);
    assert.equal(result.data.message._moderation.viewerVisibility, visibility);
    assert.equal(roomRecoveryText(h.store.get(999, key)), projected);
    const restored = await h.factory().execute(999, key, { mode: 'check' });
    assert.deepEqual(restored.data.message, result.data.message);
    assert.equal(h.calls.filter(call => call.body).length, 1);
  });
}
test('terminal recovery hides saved text, and an empty projected receipt never falls back to the draft', () => {
  const fields = body();
  assert.equal(roomRecoveryText({ fields, state: 'unknown' }), fields.content);
  assert.equal(roomRecoveryText({ fields, state: 'operation_committed_unavailable' }), '');
  assert.equal(roomRecoveryText({ fields, receipt: { message: {} } }), '');
});
test('keyed initial send saves and flushes exact payload before send and receipt after acceptance', async () => {
  const h = harness(); h.mode('keyedSend');
  const result = await h.ops.execute(999, key, { body: body() });
  assert.equal(result.data.message.id, fixtures.keyedSend.body.message.id);
  assert.equal(h.calls[0].config.headers['Idempotency-Key'], operationId);
  assert.equal(h.store.get(999, key).receipt.message.id, result.data.message.id);
});
test('lost reply plus reload checks committed receipt and never sends again', async () => {
  const h = harness(); await assert.rejects(h.ops.execute(999, key, { body: body() }));
  h.read('statusCommitted'); const result = await h.factory().execute(999, key, { mode: 'check' });
  assert.equal(result.data.message.id, fixtures.statusCommitted.body.messageId);
  assert.deepEqual(h.calls.map(call => call.url), ['/verses/chat/send', `/verses/chat/operations/${operationId}`]);
});
test('only explicit operation_not_found permits the exact same request and key', async () => {
  const h = harness(); await assert.rejects(h.ops.execute(999, key, { body: body() })); h.mode('keyedSend');
  await h.ops.execute(999, key, { body: body() });
  assert.equal(h.calls.length, 3); assert.deepEqual([...h.calls[0].body], [...h.calls[2].body]);
  assert.equal(h.calls[0].config.headers['Idempotency-Key'], h.calls[2].config.headers['Idempotency-Key']);
});
for (const fixture of ['bare404', 'statusUnavailable', 'statusExpired', 'statusCommittedUnavailable', 'statusHeld', 'statusHeldRefused', 'statusCancelled']) {
  test(`${fixture} never permits a second write`, async () => {
    const h = harness(); await assert.rejects(h.ops.execute(999, key, { body: body() })); h.read(fixture); h.mode('keyedSend');
    await assert.rejects(h.ops.execute(999, key, { body: body() })); assert.equal(h.calls.filter(call => call.body).length, 1);
  });
}
test('payload edits, lost durability and account changes refuse before another POST', async () => {
  const h = harness(); await assert.rejects(h.ops.execute(999, key, { body: body() }));
  await assert.rejects(h.ops.execute(999, key, { body: { ...body(), content: 'edited' } })); assert.equal(h.calls.length, 1);
  h.boundary.reset(998); await assert.rejects(h.ops.execute(999, key, { mode: 'check' })); assert.equal(h.calls.length, 1);
  const noDisk = harness(); noDisk.flush(false); await assert.rejects(noDisk.ops.execute(999, key, { body: body() })); assert.equal(noDisk.calls.length, 0);
});

test('minimal committed-unavailable status is durable without content, resend, cancel or original deletion', async () => {
  const h = harness(); await assert.rejects(h.ops.execute(999, key, { body: { ...body(), replacesMessageId: sourceId } }));
  h.read('statusCommittedUnavailable');
  await assert.rejects(h.ops.execute(999, key, { mode: 'check' }), /no longer available/);
  const row = h.store.get(999, key);
  assert.equal(row.state, 'operation_committed_unavailable'); assert.equal(row.receipt, undefined);
  h.read('statusNotFound');
  for (const mode of ['send', 'check', 'cancel']) await assert.rejects(h.factory().execute(999, key, { mode }), /no longer available/);
  assert.equal(h.calls.length, 2, 'terminal reload never sends or asks a later absent status');
  await assert.rejects(finishRoomReplacement({ http: { delete: () => assert.fail('no receipt, no delete') }, store: h.store,
    operations: h.ops, account: 999, key, target, sourceId, current: () => true }));
});

test('wrong or incomplete terminal identity stays unknown, never authorizes a send', async () => {
  for (const change of [data => { delete data.operationId; }, data => { data.operationId = sourceId; }, data => { data.committed = false; }]) {
    const h = harness(); await assert.rejects(h.ops.execute(999, key, { body: body() }));
    h.read('statusCommittedUnavailable'); h.mutate(change);
    await assert.rejects(h.ops.execute(999, key, { mode: 'check' }), /not confirmed/);
    assert.equal(h.store.get(999, key).state, 'unknown'); assert.equal(h.calls.filter(call => call.body).length, 1);
  }
});

test('committed-unavailable status flush failure keeps terminal evidence and stops later writes', async () => {
  const h = harness(); await assert.rejects(h.ops.execute(999, key, { body: body() })); h.flush(false); h.read('statusCommittedUnavailable');
  await assert.rejects(h.ops.execute(999, key, { mode: 'check' })); h.flush(true);
  await assert.rejects(h.factory().execute(999, key), /no longer available/); assert.equal(h.calls.length, 2);
});
test('receipt flush failure preserves accepted identity and only flushes again on return', async () => {
  const h = harness(); h.mode('receiptFlushFailure'); await assert.rejects(h.ops.execute(999, key, { body: body() }));
  assert.ok(h.store.get(999, key).receipt); h.flush(true); await h.ops.execute(999, key, { mode: 'check' }); assert.equal(h.calls.length, 1);
});
test('cancel losing to commit reads its receipt; a cancelled operation cannot send', async () => {
  const h = harness(); await assert.rejects(h.ops.execute(999, key, { body: body() })); h.read('statusCommitted');
  assert.ok((await h.ops.execute(999, key, { mode: 'cancel' })).data.message);
  const cancelled = harness(); await assert.rejects(cancelled.ops.execute(999, key, { body: body() })); cancelled.mode('cancelWon');
  assert.deepEqual(await cancelled.ops.execute(999, key, { mode: 'cancel' }), { cancelled: true });
  await assert.rejects(cancelled.ops.execute(999, key, { body: body() })); assert.equal(cancelled.calls.filter(call => call.url === '/verses/chat/send').length, 1);
});
test('replacement sends exact original reference and rejects a receipt for another replacement', async () => {
  const h = harness(); h.mode('keyedSend');
  await assert.rejects(h.ops.execute(999, key, { body: { ...body(), replacesMessageId: sourceId } }));
  assert.equal(h.calls[0].body.get('replacesMessageId'), sourceId); assert.equal(h.store.get(999, key).receipt, undefined);
});
test('replacement cleanup flushes the bound receipt before delete; lost delete never permits a resend', async () => {
  const h = harness(); const row = { v: 1, id: operationId, state: 'committed', fields: { replacesMessageId: sourceId }, sources: [],
    receipt: { message: { id: fixtures.statusCommitted.body.messageId }, operation: { id: operationId, replacesMessageId: sourceId } } };
  h.store.put(999, key, row, 'action'); let deletes = 0;
  const options = { store: h.store, operations: h.ops, account: 999, key, target, sourceId, current: () => true,
    http: { delete: async () => { deletes++; throw Error('lost DELETE'); } } };
  h.flush(false); await assert.rejects(finishRoomReplacement(options)); assert.equal(deletes, 0);
  h.flush(true); await assert.rejects(finishRoomReplacement(options)); await assert.rejects(finishRoomReplacement(options));
  assert.equal(deletes, 2); assert.ok(h.ops.get(999, key).receipt); assert.equal(h.calls.length, 0);
});
