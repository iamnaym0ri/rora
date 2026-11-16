// Media-safety client contract (docs/media-safety/CLIENT-CONTRACT-C6.md on the
// server branch): per-submission journal entries, typed server answers,
// per-conversation send queues and the sender's admission labels.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRecoveryStore } from './recoveryStore.js';
import { createSessionBoundary } from './sessionBoundary.js';
import { createReliableActions } from './reliableActions.js';
import { sendFailureDecision, stoppedSendLabel, SEND_RETRY_DELAYS_MS } from './reliableSendPolicy.js';
import { createSendQueues } from '../main/messages/lib/sendQueues.js';
import { admissionLabel, admissionOf, senderMediaView } from '../main/messages/lib/admissionState.js';
import { buildInstalledClientHeader, CLIENT_FEATURES } from '../main/contracts/installedClient.js';

const memory = () => { const values = new Map(); return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) }; };
const answered = (status, data = {}, headers = {}) => Object.assign(new Error(`status ${status}`), { response: { status, data, headers } });
const missing = () => answered(404, { code: 'operation_not_found' });
const setup = (http, opts = {}) => {
  const store = createRecoveryStore({ storage: memory() }), boundary = createSessionBoundary(); boundary.reset(1);
  let n = 0;
  return { store, boundary, actions: createReliableActions({ store, boundary, http, uuid: () => `op-${++n}`, ...opts }) };
};

test('prepare saves durably before any request; the first send makes no status check', async () => {
  const calls = [];
  const http = { get: async url => { calls.push(['GET', url]); throw missing(); }, post: async (url, body, cfg) => { calls.push(['POST', url, cfg.headers['Idempotency-Key']]); return { data: { payload: { id: 7 } } }; } };
  const { actions } = setup(http);
  const row = actions.prepare(1, 'message:main:2:a', { snapshot: { format: 'json', fields: { text: 'hi' } }, kind: 'main_message', endpoint: '/send' });
  assert.equal(actions.get(1, 'message:main:2:a').state, 'pending');
  assert.equal(calls.length, 0, 'nothing sent by prepare');
  const result = await actions.run(1, 'message:main:2:a', {});
  assert.equal(result.data.payload.id, 7);
  assert.deepEqual(calls, [['POST', '/send', row.id]], 'one POST under the prepared operation, no GET first');
});

test('two submissions of one conversation are independent; a text is never "operation_pending" behind a media send', async () => {
  const http = { get: async () => { throw missing(); }, post: async () => ({ data: { payload: { id: 1 } } }) };
  const { actions } = setup(http);
  actions.prepare(1, 'message:main:2:media', { snapshot: { fields: {} }, kind: 'main_message', endpoint: '/send' });
  assert.doesNotThrow(() => actions.prepare(1, 'message:main:2:text', { snapshot: { fields: { text: 'later' } }, kind: 'main_message', endpoint: '/send' }));
  const listed = actions.list(1, 'message:main:2').map(item => item.scope).sort();
  assert.deepEqual(listed, ['message:main:2:media', 'message:main:2:text']);
  actions.prepare(1, 'message:main:20:x', { snapshot: { fields: {} }, kind: 'main_message', endpoint: '/send' });
  assert.equal(actions.list(1, 'message:main:2').length, 2, 'thread 20 is not listed under thread 2');
});

test('the C5 one-slot row of a conversation is listed for recovery', async () => {
  const http = { get: async () => { throw missing(); }, post: async () => { throw answered(500); } };
  const { actions } = setup(http);
  await assert.rejects(actions.run(1, 'message:main:2', { snapshot: { fields: { text: 'c5' } }, kind: 'main_message', endpoint: '/send' }));
  const listed = actions.list(1, 'message:main:2');
  assert.equal(listed.length, 1); assert.equal(listed[0].scope, 'message:main:2'); assert.equal(listed[0].row.state, 'unknown');
});

test('a typed refusal after the receipt check is final on a later attempt; without it a later 400 stays unknown', async () => {
  let attempt = 0;
  const http = {
    get: async () => { throw missing(); },
    post: async () => { attempt += 1; if (attempt === 1) throw answered(503, { code: 'media_upload_transient' }); throw answered(400, { code: 'unsupported_media_type', definite: true, operation: { state: 'not_committed' } }); },
  };
  const { actions } = setup(http);
  actions.prepare(1, 's', { snapshot: { fields: {} }, kind: 'main_message', endpoint: '/send' });
  await assert.rejects(actions.run(1, 's', {}));
  assert.equal(actions.get(1, 's').state, 'unknown');
  await assert.rejects(actions.run(1, 's', {}));
  assert.equal(actions.get(1, 's').state, 'failed', 'definite + not_committed releases the slot');
  assert.equal(actions.clear(1, 's'), true);

  let second = 0;
  const http2 = { get: async () => { throw missing(); }, post: async () => { second += 1; throw second === 1 ? answered(503) : answered(400, { code: 'unsupported_media_type' }); } };
  const two = setup(http2).actions;
  two.prepare(1, 's', { snapshot: { fields: {} }, kind: 'main_message', endpoint: '/send' });
  await assert.rejects(two.run(1, 's', {})); await assert.rejects(two.run(1, 's', {}));
  assert.equal(two.get(1, 's').state, 'unknown', 'an untyped later refusal cannot disprove an earlier commit');
});

test('a prepared submission refused on its first POST is released (C6 integration); a refused check after a lost answer never is', async () => {
  // Before the fix a prepared row (saved ahead of run(), so no snapshot reached
  // run) kept every plain refusal of its first POST: a 413 from a proxy or a
  // 400 from an older server left a saved operation behind.
  for (const status of [400, 403, 404, 413, 415, 422]) {
    const http = { get: async () => { throw missing(); }, post: async () => { throw answered(status, {}); } };
    const { actions } = setup(http);
    actions.prepare(1, 'message:main:2:a', { snapshot: { format: 'json', fields: { text: 'hi' } }, kind: 'main_message', endpoint: '/send' });
    await assert.rejects(actions.run(1, 'message:main:2:a', {}));
    assert.equal(actions.get(1, 'message:main:2:a').state, 'failed', `${status} on the first POST`);
    assert.equal(actions.clear(1, 'message:main:2:a'), true);
  }
  // 409 and 410 can answer an operation the server already has: kept.
  const conflict = setup({ get: async () => { throw missing(); }, post: async () => { throw answered(409, { code: 'idempotency_conflict' }); } });
  conflict.actions.prepare(1, 'message:main:2:b', { snapshot: { format: 'json', fields: { text: 'hi' } }, kind: 'main_message', endpoint: '/send' });
  await assert.rejects(conflict.actions.run(1, 'message:main:2:b', {}));
  assert.equal(conflict.actions.clear(1, 'message:main:2:b'), false);
  // A lost first answer, then a check refused: the outcome stays unknown.
  let posts = 0;
  const lost = setup({ post: async () => { posts += 1; throw new Error('response lost'); }, get: async () => { throw answered(403, {}); } });
  lost.actions.prepare(1, 'message:main:2:c', { snapshot: { format: 'json', fields: { text: 'hi' } }, kind: 'main_message', endpoint: '/send' });
  await assert.rejects(lost.actions.run(1, 'message:main:2:c', {}));
  await assert.rejects(lost.actions.run(1, 'message:main:2:c', { checkOnly: true }));
  await assert.rejects(lost.actions.run(1, 'message:main:2:c', {}));
  assert.equal(lost.actions.get(1, 'message:main:2:c').state, 'unknown');
  assert.equal(lost.actions.clear(1, 'message:main:2:c'), false);
  assert.equal(posts, 1, 'the refused check posts nothing');
});

test('a missing cancel route or operation retains the original uncertain submission', async () => {
  // A bare route 404 cannot prove that the original send did not commit.
  // The held-text cancellation contract keeps both forms unresolved.
  let n = 0;
  const http = {
    get: async () => { throw missing(); },
    post: async (url) => {
      if (url.endsWith('/cancel')) { n += 1; throw answered(404, n === 1 ? '<pre>Cannot POST</pre>' : { code: 'operation_not_found' }); }
      throw new Error('response lost');
    },
  };
  const { actions } = setup(http);
  for (const scope of ['message:main:2:old', 'message:main:2:new']) {
    actions.prepare(1, scope, { snapshot: { format: 'json', fields: { text: 'hi' } }, kind: 'main_message', endpoint: '/send' });
    await assert.rejects(actions.run(1, scope, {}));
  }
  assert.deepEqual(await actions.cancelOperation(1, 'message:main:2:old'), { state: 'remove_pending' });
  assert.equal(actions.get(1, 'message:main:2:old').snapshot.fields.text, 'hi');
  assert.equal(actions.get(1, 'message:main:2:old').removal, 'unknown');
  assert.deepEqual(await actions.cancelOperation(1, 'message:main:2:new'), { state: 'remove_pending' });
  assert.equal(actions.get(1, 'message:main:2:new').state, 'remove_pending');
});

test('a status check that finds the operation cancelled releases it and hands back its words', async () => {
  const http = { get: async () => { throw answered(404, { code: 'operation_cancelled', state: 'cancelled' }); }, post: async () => { throw answered(500); } };
  const { actions } = setup(http);
  actions.prepare(1, 's', { snapshot: { fields: { text: 'words' } }, kind: 'main_message', endpoint: '/send' });
  await assert.rejects(actions.run(1, 's', {}));
  const result = await actions.run(1, 's', {});
  assert.equal(result.cancelled, true); assert.equal(result.snapshot.fields.text, 'words');
  assert.equal(actions.get(1, 's'), null);
});

test('Remove from this phone: cancelled, committed (never "recalled") and no answer', async () => {
  const outcomes = ['cancelled', 'committed', 'offline', 'missing_status'];
  for (const outcome of outcomes) {
    const http = {
      get: async () => { throw missing(); },
      post: async (url) => {
        if (url.endsWith('/cancel')) {
          if (outcome === 'offline') throw Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' });
          return { ...(outcome === 'missing_status' ? {} : { status: 200 }), data: outcome === 'committed' ? { state: 'committed', result: { id: 55 } } : { state: 'cancelled' } };
        }
        throw answered(500);
      },
    };
    const { actions } = setup(http);
    actions.prepare(1, 's', { snapshot: { fields: { text: 'x' } }, kind: 'main_message', endpoint: '/send' });
    await assert.rejects(actions.run(1, 's', {}));
    const removed = await actions.cancelOperation(1, 's');
    if (outcome === 'cancelled') { assert.equal(removed.state, 'cancelled'); assert.equal(actions.get(1, 's'), null); }
    if (outcome === 'committed') { assert.equal(removed.state, 'committed'); assert.equal(removed.result.id, 55); assert.equal(actions.get(1, 's'), null); }
    if (['offline', 'missing_status'].includes(outcome)) { assert.equal(removed.state, 'remove_pending'); assert.equal(actions.get(1, 's').state, 'remove_pending'); }
  }
  // Never sent at all: removed locally without asking.
  const quiet = setup({ get: async () => { throw missing(); }, post: async () => { throw new Error('must not be called'); } }).actions;
  quiet.prepare(1, 'n', { snapshot: { fields: {} }, kind: 'main_message', endpoint: '/send' });
  assert.equal((await quiet.cancelOperation(1, 'n')).state, 'cancelled');
});

test('typed server answers map to honest decisions', () => {
  assert.equal(sendFailureDecision(answered(400, { code: 'unsupported_media_type' }), 0).outcome, 'refused');
  assert.equal(sendFailureDecision(answered(400, { code: 'unsupported_media_type' }), 0).reason, "this file can't be used");
  assert.equal(sendFailureDecision(answered(400, { code: 'invalid_media_bytes' }), 2).action, 'stop');
  assert.deepEqual(sendFailureDecision(answered(409, { code: 'operation_cancelled', definite: true }), 0).outcome, 'cancelled');
  assert.match(stoppedSendLabel('cancelled', null), /Removed/);
  const paused = sendFailureDecision(answered(503, { code: 'media_uploads_paused' }), 0);
  assert.equal(paused.action, 'stop'); assert.match(paused.reason, /Text still works/);
  assert.deepEqual(sendFailureDecision(answered(503, { code: 'media_upload_transient' }, { 'retry-after': '7' }), 0), { action: 'retry', delayMs: 7000 });
  assert.deepEqual(sendFailureDecision(answered(503, { code: 'media_upload_transient' }, { 'retry-after': '3600' }), 0), { action: 'retry', delayMs: 60000 }, 'bounded');
  assert.deepEqual(sendFailureDecision(answered(503, { code: 'media_upload_transient' }), 1), { action: 'retry', delayMs: SEND_RETRY_DELAYS_MS[1] });
  assert.equal(sendFailureDecision(answered(503, { code: 'outcome_unknown' }), 0).action, 'retry', 'reconciled by the next try, which checks first');
  assert.equal(sendFailureDecision(answered(410, { code: 'media_upload_expired' }), 0).outcome, 'refused');
});

test('per-conversation queues: a failing media send waits off the queue; texts here and elsewhere go on', async () => {
  const timers = [];
  const order = [];
  const deliver = async (job) => {
    order.push(job.id);
    if (job.id === 'media' && !job.retried) { job.retried = true; return { retryInMs: 20000 }; }
    return undefined;
  };
  const queues = createSendQueues({ deliver, setTimer: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearTimer: () => {} });
  queues.enqueue({ id: 'media', threadId: 2 });
  queues.enqueue({ id: 'text-same', threadId: 2 });
  queues.enqueue({ id: 'text-other', threadId: 9 });
  await new Promise(resolve => setTimeout(resolve, 0)); await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(order.slice(0, 3).sort(), ['media', 'text-other', 'text-same']);
  assert.equal(order.indexOf('text-same') > order.indexOf('media'), true);
  assert.equal(timers.length, 1); assert.equal(timers[0].ms, 20000);
  assert.equal(queues.busy(2), true, 'the waiting media send still belongs to its conversation');
  assert.equal(queues.inFlight().some(job => job.id === 'media'), true);
  timers[0].fn();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(order.filter(id => id === 'media').length, 2);
  assert.equal(queues.busy(2), false);
});

test('a waiting send can be woken early (a load showed it committed)', async () => {
  const order = []; let cleared = 0;
  const deliver = async (job) => { order.push(job.id); if (!job.done) { job.done = true; return { retryInMs: 60000 }; } return undefined; };
  const queues = createSendQueues({ deliver, setTimer: () => 1, clearTimer: () => { cleared += 1; } });
  const job = { id: 'm', threadId: 1 };
  queues.enqueue(job);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(typeof job.wake, 'function');
  job.wake();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(cleared, 1); assert.deepEqual(order, ['m', 'm']);
});

test('CS6 owner projections keep successful sends ordinary and removals generic', async () => {
  const { readFile } = await import('node:fs/promises');
  const contract = JSON.parse(await readFile(new URL('../../tests/fixtures/platform-sweep-cs6-send-contract.json', import.meta.url)));
  assert.equal(contract.version, 'cs6-send-2026-10-31.3');
  for (const state of ['checking', 'awaitingReview', 'released']) {
    assert.equal(admissionLabel(contract.examples[state]), null);
  }
  assert.equal(admissionLabel(contract.examples.failed), "Couldn't be sent");
  assert.equal(admissionLabel(contract.examples.refused), 'This message was removed.');
  assert.equal(senderMediaView(contract.examples.refused).guidelines, true);
  assert.equal(senderMediaView(contract.examples.refusedChildSafety).guidelines, false);
  assert.equal(senderMediaView({ _moderation: { ...contract.examples.refused._moderation, removalReasonCode: 'child_safety_match' } }).guidelines, false);
  assert.equal(admissionLabel({ _moderation: { viewerVisibility: 'under_review_notice' } }), null);
  assert.equal(admissionOf({}), null);
  assert.equal(senderMediaView({}).loadingOnError, false, 'bare 404 has no owner hold authority');
  assert.equal(senderMediaView(contract.examples.checking).loadingOnError, true);
  assert.equal(senderMediaView({ _moderation: { viewerVisibility: 'removed_notice', admission: { state: 'failed' } } }).removed, false);
});

test('the build declares the media-admission capability without breaking recipe declarations', () => {
  assert.ok(CLIENT_FEATURES.includes('dm-media-admission-1'));
  const header = buildInstalledClientHeader({ platform: 'android', appVersion: '1.0.0', build: '9' });
  assert.match(header, /caps=[^;]*dm-media-admission-1/);
  assert.ok(header.length <= 512);
});

test('Verse design images: pending states and an honest upload notice', async () => {
  const { hasPendingUpload, pendingLabel, uploadNotice } = await import('../blocks/features/commandPanelDesignPending.js');
  assert.equal(pendingLabel({ admission: { state: 'checking' } }), null);
  assert.equal(pendingLabel({ admission: { state: 'awaiting_review' } }), null);
  assert.equal(pendingLabel({ admission: { state: 'refused' } }), 'Not approved');
  assert.equal(pendingLabel(null), null);
  assert.equal(uploadNotice('Hero image', { status: 202, data: { pending: true } }).tone, 'success');
  assert.equal(uploadNotice('Hero image', { status: 202 }).message, 'Hero image uploaded.');
  for (const state of ['checking', 'awaiting_review', 'refused']) assert.equal(hasPendingUpload({ admission: { state } }), true);
  assert.equal(hasPendingUpload({ admission: { state: 'unknown' } }), false);
  assert.equal(uploadNotice('Hero image', { status: 200, data: {} }).message, 'Hero image updated.');
});

test('Verse design images (2.2.19g): a released image the Verse could not take reads "Not applied", never updated', async () => {
  const { hasPendingUpload, pendingLabel, releasedSlots, awaitingRelease } = await import('../blocks/features/commandPanelDesignPending.js');
  const notApplied = { admission: { state: 'not_applied' } };
  assert.equal(pendingLabel(notApplied), 'Not applied');
  assert.equal(hasPendingUpload(notApplied), true);
  assert.equal(awaitingRelease(notApplied), false);
  assert.deepEqual(releasedSlots(['background', 'hero'], { background: notApplied, hero: null }), ['hero']);
});
