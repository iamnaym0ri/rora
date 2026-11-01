import test from 'node:test';
import assert from 'node:assert/strict';
import { recoverFailedChannel, channelRetryKey, channelReleasedWithoutReceipt } from '../channelAdmissionRetry.js';
import { createReliableSendTransport } from '../reliableSendTransport.js';
import { createRecoveryStore } from '../../../../../../platform/recoveryStore.js';
import { hubReviewScope, hubReviewOperation } from '../hubHeldReview.js';

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const target = { verseType: 'channel_hub', verseId: 99, roomId: 88, channelId: 77 };
const fail = (status, code) => Object.assign(Error('fixture'), { response: { status, data: { code } } });
function harness() {
  let raw, active = true, owner = true, flushOK = true, mode = '', reads = 0, row = null, gate;
  const file = new File(['generated benign shape'], 'shape.png', { type: 'image/png' });
  const source = { id: id(1), sender_subaccount_id: 998, room_id: 88, channel_id: 77, content: '[sweep-test] caption', reply_to_message_id: id(8),
    attachments: [{ name: file.name, mimeType: file.type, sizeBytes: file.size }], _moderation: { viewerVisibility: 'own_content', admission: { state: 'failed' } } };
  const calls = [];
  const store = createRecoveryStore({ storage: { getItem: () => raw, setItem: (_, value) => { raw = value; }, flush: async () => flushOK } });
  const key = channelRetryKey(target, source.id);
  const http = {
    async get(path, { params }) {
      calls.push({ method: 'get', path, params });
      if (path.includes('/send-receipts/')) {
        if (mode === 'readUnknown') throw fail(503, 'unavailable');
        if (mode === 'bare404') throw fail(404, 'not_found');
        if (mode === 'denied') throw fail(403, 'forbidden');
        const action = store.get(999, key).action;
        const state = row?.state === 'released' ? 'committed_unavailable' : row?.state || 'unknown';
        const data = { contract: 'cs6-hub-receipt-2026-11-01.3', version: 1, actionKey: action.actionKey,
          state, exactReplayAllowed: false };
        if (mode === 'releasedReceipt') Object.assign(data, { state: 'committed', exactReplayAllowed: false, receipt: {
          version: 1, actionKey: action.actionKey, target: action.target, messageId: id(2), status: 'duplicate',
          createdAt: '2026-10-31T00:00:00Z', replayed: true, retryable: false } });
        return { data };
      }
      if (path.endsWith('/operation')) {
        if (mode === 'readUnknown') throw fail(503, 'unavailable');
        if (mode === 'bare404') throw fail(404, 'not_found');
        if (row) return { status: 200, data: { ok: true, item: row } };
        throw fail(404, 'held_operation_not_found');
      }
      if (mode === 'denied') throw fail(403, 'forbidden');
      const routing = { room_id: 88, channel_id: mode === 'routing' ? 78 : 77 };
      if (mode === 'cursor' && ++reads === 1) return { data: { messages: [], routing, nextCursor: 'opaque-fixture', hasMore: true } };
      return { data: { messages: mode === 'missing' ? [] : [structuredClone(source)], routing, nextCursor: null, hasMore: false } };
    },
    async post(path, data) {
      calls.push({ method: 'post', path, data });
      assert.ok(store.get(999, key), 'journal precedes upload/write');
      if (path.endsWith('/stage')) {
        if (mode === 'stageLost') throw fail(0, 'lost');
        if (mode === 'refusal') throw fail(400, 'file_too_large_to_check');
        return { data: { version: 1, actionKey: data.get('actionKey'), stageId: id(3), target: { verseId: 99, roomId: 88, channelId: 77 }, ordinal: 0,
          status: 'verified', expiresAt: '2026-11-01T00:00:00Z', replayed: false, attachment: { name: file.name, mimeType: file.type, sizeBytes: file.size, mediaClass: 'image' } } };
      }
      if (gate) await gate;
      if (mode === 'sendLost') throw fail(0, 'lost');
      if (mode === 'committedDeleted') throw fail(410, 'CHANNEL_HUB_SEND_COMMITTED_UNAVAILABLE');
      if (mode === 'contentRefused') throw fail(422, 'content_refused');
      if (mode === 'held') {
        row = { heldId: id(4), ...hubReviewScope(data.target), operation: hubReviewOperation(data), kind: 'create', state: 'held', committed: null,
          text: data.body, createdAt: '2026-10-31T00:00:00Z', context: { ...hubReviewScope(data.target).context, replyToMessageId: id(8) } };
        return { status: 202, data: { ok: true, held: true, code: 'content_held', ...row } };
      }
      return { status: 200, data: { version: 1, actionKey: data.actionKey, target: data.target, messageId: mode === 'sameId' ? id(1) : id(2),
        status: 'created', createdAt: '2026-10-31T00:00:00Z', replayed: false, retryable: false } };
    },
    async delete(path, { data }) {
      calls.push({ method: 'delete', path, data });
      if (mode === 'deleteLost') throw fail(0, 'lost');
      if (mode === 'delete404') throw fail(404, 'missing');
      return { data: mode === 'badDelete' ? { ok: true } : { ok: true, deleted: true, messageId: id(1) } };
    },
  };
  const transport = createReliableSendTransport({ client: http });
  const options = { http, transport, store, account: 999, target, sourceId: id(1), self: 998, current: () => active, owned: () => owner, chooseFiles: async () => [file] };
  return { source, file, calls, store, key, options, run: overrides => recoverFailedChannel({ ...options, ...overrides }), saved: () => store.get(999, key),
    mode: value => { mode = value; }, active: value => { active = value; }, owner: value => { owner = value; }, flush: value => { flushOK = value; },
    gate: value => { gate = value; }, decide: state => { row = row ? { ...row, state, committed: state === 'released' } : null; } };
}
const sends = h => h.calls.filter(call => call.path.endsWith('/send'));
const stages = h => h.calls.filter(call => call.path.endsWith('/stage'));
const deletes = h => h.calls.filter(call => call.method === 'delete');

test('committed-deleted send keeps a terminal replacement without deleting or retrying', async () => {
  const h = harness(); h.mode('committedDeleted'); await assert.rejects(h.run());
  assert.equal(h.saved().stopped, 'committed_unavailable'); assert.equal(h.saved().receipt, undefined);
  h.mode('sendLost');
  for (const mode of ['retry', 'check', 'remove']) assert.equal(await h.run({ mode }), false);
  assert.equal(sends(h).length, 1); assert.equal(stages(h).length, 1); assert.equal(deletes(h).length, 0);
});

test('released held replacement resolves canonical receipt and flushes before original removal', async () => {
  const h = harness(); h.mode('held'); await h.run(); h.decide('released'); h.mode('releasedReceipt');
  assert.equal(await h.run({ mode: 'check' }), true);
  assert.equal(deletes(h).length, 1); assert.equal(sends(h).length, 1); assert.equal(stages(h).length, 1); assert.equal(h.saved(), null);
});
for (const state of ['held', 'refused', 'released']) test(`${state} without a canonical receipt cannot remove original`, async () => {
  const h = harness(); h.mode('held'); await h.run(); if (state !== 'held') h.decide(state);
  await h.run({ mode: 'check' }); await h.run({ mode: 'remove' });
  assert.equal(deletes(h).length, 0); assert.equal(sends(h).length, 1); assert.ok(h.saved());
});
test('a bare committed boolean cannot enable manual removal', () => {
  assert.equal(channelReleasedWithoutReceipt({ action: {}, review: { committed: true } }), false);
  assert.equal(channelReleasedWithoutReceipt({ action: {}, review: { state: 'released', committed: null } }), false);
});

test('replacement keeps original body/reply, saves before writes, exact UUID delete after receipt', async () => {
  const h = harness(); assert.equal(await h.run(), true);
  assert.equal(sends(h)[0].data.body, h.source.content); assert.equal(sends(h)[0].data.replyToMessageId, id(8));
  assert.notEqual(sends(h)[0].data.actionKey, id(1)); assert.equal(deletes(h)[0].path, `/verses/chat/messages/${id(1)}`);
  assert.deepEqual(deletes(h)[0].data, { verseType: 'channel_hub', verseId: 99, room_id: 88, channel_id: 77 }); assert.equal(h.saved(), null);
});
for (const mode of ['denied', 'routing', 'missing']) test(`fresh ${mode} never uploads or sends`, async () => {
  const h = harness(); h.mode(mode); await assert.rejects(h.run()); assert.equal(h.calls.some(c => c.method !== 'get'), false);
});
for (const state of ['released', 'checking', 'awaiting_review', 'refused']) test(`${state} is not a terminal failure`, async () => {
  const h = harness(); h.source._moderation.admission.state = state; await assert.rejects(h.run()); assert.equal(stages(h).length, 0);
});
test('foreign sender is not eligible', async () => { const h = harness(); h.source.sender_subaccount_id = 997; await assert.rejects(h.run()); assert.equal(stages(h).length, 0); });
test('empty filtered page follows exact opaque cursor', async () => { const h = harness(); h.mode('cursor'); await h.run(); assert.equal(h.calls[1].params.cursor, 'opaque-fixture'); });
test('picker rechecks state and original text before writes', async () => {
  const h = harness(); await assert.rejects(h.run({ chooseFiles: async () => { h.source.content = 'changed'; return [h.file]; } })); assert.equal(stages(h).length, 0);
});
test('wrong source descriptors are rejected', async () => {
  const h = harness(); await assert.rejects(h.run({ chooseFiles: async () => [new File(['x'], 'other.png', { type: 'image/png' })] })); assert.equal(stages(h).length, 0);
});
test('lost stage reuses action and slot, exact bytes required after reload', async () => {
  const h = harness(); h.mode('stageLost'); await assert.rejects(h.run()); const saved = h.saved(); h.mode('');
  await assert.rejects(h.run({ chooseFiles: async () => [new File(['x'.repeat(h.file.size)], h.file.name, { type: h.file.type })] }));
  assert.equal(stages(h).length, 1); await h.run(); assert.equal(stages(h)[1].data.get('actionKey'), saved.actionKey); assert.equal(stages(h)[1].data.get('ordinal'), '0');
});
test('lost send: absent receipt remains unknown on repeated checks; no resend, upload or cleanup', async () => {
  const h = harness(); h.mode('sendLost'); await assert.rejects(h.run()); const action = sends(h)[0].data; h.mode('');
  await h.run({ mode: 'check' }); assert.equal(sends(h).length, 1);
  await h.run(); await h.run(); assert.equal(sends(h).length, 1); assert.deepEqual(h.saved().action, action);
  assert.equal(stages(h).length, 1); assert.equal(deletes(h).length, 0);
  assert.deepEqual(h.calls.find(c => c.path.includes('/send-receipts/')).params, { roomId: 88, channelId: 77 });
});
for (const mode of ['readUnknown', 'bare404']) test(`${mode} never means absent`, async () => {
  const h = harness(); h.mode('sendLost'); await assert.rejects(h.run()); h.mode(mode); await assert.rejects(h.run()); assert.equal(sends(h).length, 1); assert.ok(h.saved());
});
for (const mode of ['deleteLost', 'badDelete', 'delete404']) test(`${mode} keeps accepted receipt and only repeats cleanup`, async () => {
  const h = harness(); h.mode(mode); await assert.rejects(h.run()); assert.equal(h.saved().receipt.messageId, id(2));
  await assert.rejects(h.run()); assert.equal(sends(h).length, 1); assert.equal(stages(h).length, 1); assert.equal(deletes(h).length, 2);
});
test('late acceptance saves receipt without cleanup in a new context', async () => {
  const h = harness(); let release; h.gate(new Promise(resolve => { release = resolve; })); const work = h.run();
  while (!sends(h).length) await new Promise(resolve => setImmediate(resolve)); h.active(false); release(); await work;
  assert.equal(h.saved().receipt.messageId, id(2)); assert.equal(deletes(h).length, 0); h.active(true); await h.run(); assert.equal(sends(h).length, 1); assert.equal(h.saved(), null);
});
test('account boundary during pick causes no write', async () => { const h = harness(); await h.run({ chooseFiles: async () => { h.owner(false); return [h.file]; } }); assert.equal(stages(h).length, 0); });
test('durability failure before upload stops all writes', async () => { const h = harness(); h.flush(false); await assert.rejects(h.run()); assert.equal(stages(h).length, 0); });
test('parallel taps share one operation', async () => { const h = harness(); await Promise.all([h.run(), h.run()]); assert.equal(sends(h).length, 1); });
test('same source/result ID never permits removal', async () => { const h = harness(); h.mode('sameId'); await assert.rejects(h.run()); assert.equal(deletes(h).length, 0); });
for (const mode of ['refusal', 'contentRefused']) test(`${mode} retained and never resent`, async () => {
  const h = harness(); h.mode(mode); await assert.rejects(h.run()); const count = h.calls.length; await h.run(); assert.equal(h.calls.length, count); assert.ok(h.saved());
});
for (const state of ['held', 'released', 'refused']) test(`known text ${state} fences resend and cleanup without canonical receipt`, async () => {
  const h = harness(); h.mode('held'); await h.run(); if (state !== 'held') h.decide(state); await h.run(); assert.equal(sends(h).length, 1); assert.equal(deletes(h).length, 0);
});
test('Remove only uses native owned delete, no replacement', async () => { const h = harness(); await h.run({ mode: 'remove' }); assert.equal(stages(h).length, 0); assert.equal(deletes(h).length, 1); });
test('legacy room identity cannot be sent through Hub', async () => { const h = harness(); await assert.rejects(h.run({ target: { ...target, verseType: 'aesthetic' } })); assert.equal(h.calls.length, 0); });
test('saved action target cannot drift before cleanup', async () => {
  const h = harness(); h.mode('deleteLost'); await assert.rejects(h.run()); const saved = h.saved(); saved.action.target.channelId = 78;
  h.store.put(999, h.key, saved, 'action'); const count = h.calls.length; await assert.rejects(h.run()); assert.equal(h.calls.length, count);
});
test('receipt disk acknowledgement failure forbids delete until flush succeeds', async () => {
  const h = harness(); let release; h.gate(new Promise(resolve => { release = resolve; })); const work = h.run();
  while (!sends(h).length) await new Promise(resolve => setImmediate(resolve)); h.flush(false); release(); await assert.rejects(work);
  assert.ok(h.saved().receipt); assert.equal(deletes(h).length, 0); h.flush(true); await h.run(); assert.equal(sends(h).length, 1); assert.equal(deletes(h).length, 1);
});
test('expired retry does not upload or send', async () => {
  const h = harness(); h.mode('stageLost'); await assert.rejects(h.run({ now: () => 1 })); const count = h.calls.length;
  await assert.rejects(h.run({ now: () => 86400002 })); assert.equal(h.calls.length, count);
});
