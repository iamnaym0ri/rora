import test from 'node:test';
import assert from 'node:assert/strict';
import { createReliableSendTransport } from '../reliableSendTransport.js';
import { createReliableSendController } from '../reliableSendController.js';
import { createScopedDraftMemory } from '../scopedDraftMemory.js';
import { hubReviewScope, hubReviewOperation } from '../hubHeldReview.js';

const scope = { accountId: 999, verseId: 9999, roomId: 88, channelId: 77 };
const heldId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const messageId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const fail = (status, code) => Object.assign(Error('untrusted'), { response: { status, data: { code, guidelinesPath: 'https://untrusted.invalid' } } });
function item(action, state = 'held') {
  return { heldId, ...hubReviewScope(action.target), kind: 'create', state, operation: hubReviewOperation(action),
    operationId: action.actionKey, text: action.body, createdAt: '2026-10-30T12:00:00.000Z',
    committed: state === 'released' ? true : ['cancelled', 'refused', 'expired', 'release_failed'].includes(state) ? false : null };
}
function receipt(action) {
  return { version: 1, actionKey: action.actionKey, status: 'created', messageId, createdAt: '2026-10-30T12:00:00.000Z',
    target: action.target, replayed: false, retryable: false };
}
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes; }); return { promise, resolve }; };
function harness() {
  let mode = 'held', record = null, sendGate = null, readGate = null, count = 0;
  const calls = [], saved = new Map(), draftMemory = createScopedDraftMemory();
  const client = {
    async post(path, action) {
      calls.push({ method: 'post', path, action });
      if (path.endsWith('/withdraw')) {
        if (mode === 'withdraw-unknown') throw fail(503, 'held_text_unavailable');
        record = { ...record, state: mode === 'committed-race' ? 'released' : 'cancelled', committed: mode === 'committed-race' };
        return { status: 200, data: { ok: true, heldId, operationId: record.operationId, state: record.committed ? 'committed' : 'cancelled' } };
      }
      if (sendGate) await sendGate.promise;
      if (mode === 'refused') throw fail(422, 'content_refused');
      if (mode === 'unavailable') throw fail(503, 'text_screening_unavailable');
      if (mode === 'unknown') throw fail(409, 'held_text_outcome_unknown');
      if (mode === 'conflict') throw fail(409, 'idempotency_conflict');
      if (mode === 'success') return { status: 200, data: receipt(action) };
      record = item(action);
      if (mode === 'lost') throw fail(0, 'timeout');
      if (mode === 'mismatch') record.operation.scope = 'channel_hub:1';
      return { status: 202, data: { ok: true, held: true, code: 'content_held', ...record } };
    },
    async get(path, { params } = {}) {
      calls.push({ method: 'get', path, params });
      if (readGate) await readGate.promise;
      if (mode === 'read-unavailable') throw fail(503, 'held_text_unavailable');
      if (mode === 'read-denied') throw fail(403, 'forbidden');
      if (path.includes('/send-receipts/')) return { status: 200, data: {
        contract: 'cs6-hub-receipt-2026-11-01.3', version: 1, actionKey: path.split('/').at(-1),
        state: record ? 'held' : 'unknown', exactReplayAllowed: false,
      } };
      if (path.endsWith('/operation')) {
        if (!record) throw fail(404, 'held_operation_not_found');
        return { status: 200, data: { ok: true, item: record } };
      }
      return { status: 200, data: { ok: true, items: record?.state === 'held' ? [record] : [], nextCursor: null } };
    },
  };
  const transport = createReliableSendTransport({ client });
  const start = () => {
    const controller = createReliableSendController({ transport, draftMemory, uuidGenerator: () => `cccccccc-cccc-4ccc-8ccc-${String(++count).padStart(12, '0')}`,
      actionStore: { load: key => structuredClone(saved.get(key)), save: (key, value) => { saved.set(key, structuredClone(value)); return true; }, remove: key => saved.delete(key) } });
    controller.bindScope(scope, { canWrite: true }); return controller;
  };
  return { start, client, transport, calls, saved, setMode: value => { mode = value; },
    decide: state => { record = { ...record, state, committed: state === 'released' ? true : state === 'unresolved' ? null : false }; },
    forget: () => { record = null; }, readGate: value => { readGate = value; }, sendGate: value => { sendGate = value; }, record: () => record };
}
async function sent(h) { const c = h.start(); c.setDraftText('zqxv-canary-hold'); await c.send(); return c; }
const writes = h => h.calls.filter(call => call.path.endsWith('/send'));

test('202 keeps text and operation, offers review, never same-key resend or local abandon', async () => {
  const h = harness(), c = await sent(h);
  assert.equal(c.getViewModel().phase, 'review_pending');
  assert.equal(c.getViewModel().savedMessage.text, 'zqxv-canary-hold');
  assert.equal(c.getViewModel().savedMessage.canWithdraw, true);
  await c.retry(); c.abandon(); await c.send();
  assert.equal(writes(h).length, 1); assert.equal(h.saved.size, 1);
});
test('lost held ACK recovers by exact scope/id before any retry; restart keeps it', async () => {
  const h = harness(); h.setMode('lost'); const c = await sent(h);
  await c.retry(); assert.equal(writes(h).length, 1); assert.equal(c.getViewModel().phase, 'review_pending');
  const read = h.calls.find(call => call.path.endsWith('/operation'));
  assert.deepEqual(read.params, { scope: 'channel_hub:9999', operationId: writes(h)[0].action.actionKey });
  c.dispose(); const restarted = h.start();
  assert.equal(restarted.getViewModel().phase, 'review_pending'); await restarted.checkReview();
  assert.equal(restarted.getViewModel().savedMessage.text, 'zqxv-canary-hold'); assert.equal(writes(h).length, 1);
});
for (const state of ['refused', 'expired', 'release_failed', 'cancelled']) test(`${state} preserves text, explicit revise uses a new id`, async () => {
  const h = harness(), c = await sent(h); h.decide(state); await c.checkReview();
  assert.equal(c.getViewModel().failure.ambiguous, false); assert.equal(c.getViewModel().savedMessage.canRevise, true);
  c.revise(); assert.equal(c.getViewModel().draft.text, 'zqxv-canary-hold');
  h.setMode('success'); await c.send();
  assert.notEqual(writes(h)[0].action.actionKey, writes(h)[1].action.actionKey);
  assert.equal(c.getViewModel().phase, 'reconciling');
});
for (const state of ['released', 'unresolved']) test(`${state} cannot be revised or resent`, async () => {
  const h = harness(), c = await sent(h); h.decide(state); await c.checkReview();
  assert.equal(c.getViewModel().savedMessage?.canRevise || false, false);
  assert.equal(c.getViewModel().phase, state === 'released' ? 'settled' : 'review_pending');
  await c.retry(); assert.equal(writes(h).length, 1);
});
for (const mode of ['refused', 'unavailable']) test(`${mode}: truthful copy, text survives restart`, async () => {
  const h = harness(); h.setMode(mode); const c = await sent(h);
  assert.equal(c.getViewModel().failure.guidelines, mode === 'refused');
  assert.equal(c.getViewModel().failure.reason, mode === 'refused' ? "This message can't be sent" : "This can't be sent right now. Try again.");
  c.dispose(); const restarted = h.start(); assert.equal(restarted.getViewModel().phase, 'failed_terminal');
  assert.equal(restarted.getViewModel().savedMessage.text, 'zqxv-canary-hold');
});
test('a newer draft is never overwritten while deciding or revising the original', async () => {
  const h = harness(), c = await sent(h); c.setDraftText('next draft'); h.decide('refused'); await c.checkReview(); c.revise();
  assert.equal(c.getViewModel().draft.text, 'next draft'); assert.equal(c.getViewModel().savedMessage.text, 'zqxv-canary-hold');
  c.setDraftText(''); c.revise(); assert.equal(c.getViewModel().draft.text, 'zqxv-canary-hold');
});
for (const mode of ['committed-race', 'held', 'withdraw-unknown']) test(`withdraw ${mode}: never locally claims cancellation`, async () => {
  const h = harness(), c = await sent(h); h.setMode(mode); await Promise.all([c.withdrawReview(), c.withdrawReview()]);
  assert.equal(h.calls.filter(call => call.path.endsWith('/withdraw')).length, 1);
  assert.equal(c.getViewModel().phase, mode === 'committed-race' ? 'settled' : mode === 'held' ? 'failed_terminal' : 'review_pending');
  assert.equal(writes(h).length, 1);
});
test('a known held operation disappearing or an unavailable read never authorizes resend', async () => {
  const h = harness(), c = await sent(h); h.forget(); await c.checkReview(); await c.retry();
  assert.equal(c.getViewModel().phase, 'review_pending'); assert.ok(c.getViewModel().review.error);
  h.setMode('read-unavailable'); await c.checkReview(); assert.equal(writes(h).length, 1);
});
test('mismatched held receipt is unknown, never accepted; malformed recovery cannot replace it', async () => {
  const h = harness(); h.setMode('mismatch'); const c = await sent(h);
  assert.equal(c.getViewModel().failure.ambiguous, true); await c.retry();
  assert.ok(c.getViewModel().review.error); assert.equal(writes(h).length, 1);
});
test('an absent ordinary receipt cannot authorize a repeat write, including after restart', async () => {
  const h = harness(); h.setMode('lost'); const c = await sent(h); h.forget(); h.setMode('success'); await c.retry();
  c.dispose(); const restored = h.start(); await restored.retry(); await restored.checkReview();
  assert.equal(writes(h).length, 1); assert.equal(h.calls[1].method, 'get');
  assert.equal(restored.getViewModel().savedMessage.text, 'zqxv-canary-hold');
  assert.equal(restored.getViewModel().savedMessage.canRevise, false);
});
test('late read cannot leak text across account, Verse, room or channel', async () => {
  for (const changed of [{ accountId: 1000 }, { verseId: 10000 }, { roomId: 89 }, { channelId: 78 }]) {
    const h = harness(), c = await sent(h), gate = deferred(); h.readGate(gate);
    const pending = c.checkReview(); c.bindScope({ ...scope, ...changed }, { canWrite: true }); gate.resolve(); await pending;
    assert.equal(c.getViewModel().savedMessage, null); assert.equal(c.getViewModel().review.items.length, 0);
  }
});
test('restored terminal hold is re-read; a late send cannot become the next channel hold', async () => {
  const h = harness(), c = await sent(h); h.decide('refused'); await c.checkReview(); c.dispose();
  const restarted = h.start(); await restarted.checkReview(); assert.equal(restarted.getViewModel().savedMessage.canRevise, true);
  const fresh = harness(), sender = fresh.start(), gate = deferred(); fresh.sendGate(gate); sender.setDraftText('zqxv-canary-hold');
  const pending = sender.send(); sender.bindScope({ ...scope, channelId: 78 }, { canWrite: true }); gate.resolve(); await pending;
  assert.equal(sender.getViewModel().savedMessage, null);
});
test('read errors never trigger a POST, and missing recovery API cannot blindly retry', async () => {
  const h = harness(); h.setMode('lost'); const c = await sent(h); h.setMode('read-unavailable'); await c.retry(); assert.equal(writes(h).length, 1);
  let calls = 0;
  const bare = createReliableSendController({ transport: { send() { calls++; throw Object.assign(Error(), { retryable: true, ambiguous: true }); } } });
  bare.bindScope(scope, { canWrite: true }); bare.setDraftText('text'); await bare.send(); await bare.retry(); assert.equal(calls, 1);
});
test('denied review read removes server rows while keeping the local author draft', async () => {
  const h = harness(), c = await sent(h); h.setMode('read-denied'); await c.checkReview();
  assert.equal(c.getViewModel().review.items.length, 0); assert.equal(c.getViewModel().savedMessage.text, 'zqxv-canary-hold');
  assert.equal(writes(h).length, 1);
});
test('withdraw rejects a foreign channel item before writing', async () => {
  const h = harness(); await sent(h); const before = h.calls.length;
  await assert.rejects(h.transport.withdrawReview(writes(h)[0].action, { ...h.record(), context: { ...h.record().context, roomId: '1' } }));
  assert.equal(h.calls.length, before);
});
test('bounded unresponsive review read leaves the operation pending and ignores its late result', async () => {
  const gate = deferred(), actionId = 'cccccccc-cccc-4ccc-8ccc-000000000001'; let calls = 0, original;
  const c = createReliableSendController({ attemptTimeoutMs: 10, uuidGenerator: () => actionId, transport: {
    send(action) { calls++; original = action; return { held: item(action) }; },
    readReview: () => gate.promise,
  } });
  c.bindScope(scope, { canWrite: true }); c.setDraftText('zqxv-canary-hold'); await c.send();
  // Keep the test loop alive while the production deadline is unref'ed.
  await Promise.all([c.checkReview(), new Promise(resolve => setTimeout(resolve, 20))]);
  assert.equal(c.getViewModel().review.busy, false); assert.ok(c.getViewModel().review.error);
  gate.resolve(item(original, 'released')); await Promise.resolve(); await Promise.resolve();
  assert.equal(c.getViewModel().phase, 'review_pending'); assert.equal(calls, 1);
});
for (const mode of ['unknown', 'conflict']) test(`${mode} on POST cannot authorize a fresh send`, async () => {
  const h = harness(); h.setMode(mode); const c = await sent(h);
  assert.equal(c.getViewModel().failure.ambiguous, true); assert.equal(c.getViewModel().savedMessage.canRevise, false);
  c.revise(); c.abandon(); assert.equal(c.getViewModel().savedMessage.text, 'zqxv-canary-hold');
});
test('unknown normal write never reaches a later attempt or permits revision', async () => {
  const h = harness(); h.setMode('lost'); const c = await sent(h); h.forget(); h.setMode('refused'); await c.retry();
  assert.equal(writes(h).length, 1); assert.equal(c.getViewModel().failure.ambiguous, true);
  assert.equal(c.getViewModel().savedMessage.canRevise, false); assert.match(c.getViewModel().failure.reason, /could not be confirmed/);
});
