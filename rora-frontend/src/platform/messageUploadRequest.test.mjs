import test from 'node:test';
import assert from 'node:assert/strict';
import * as policy from './reliableSendPolicy.js';
import { createReliableActions } from './reliableActions.js';
import { createRecoveryStore } from './recoveryStore.js';
import { createSessionBoundary } from './sessionBoundary.js';
import { createReliableSendTransport } from '../blocks/features/channel-hub/runtime/send/reliableSendTransport.js';

const bodyTooLarge = () => answered(400, { code: 'file_too_large', reason: 'request_body_too_large' });
const answered = (status, data, headers = {}) => Object.assign(new Error('Isolated response'), { response: { status, data, headers } });
const missing = () => answered(404, { code: 'operation_not_found' });
function setup(http) {
  const values = new Map();
  const store = createRecoveryStore({ storage: { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k) } });
  const boundary = createSessionBoundary(); boundary.reset(90001);
  const actions = createReliableActions({ store, boundary, http, uuid: () => 'isolated-upload-operation' });
  const scope = 'message:main:isolated';
  const snapshot = { format: 'form', fields: { threadId: 'isolated', text: 'Preserved draft' }, files: [{ name: 'original.png', size: 12, type: 'image/png' }] };
  actions.prepare(90001, scope, { snapshot, kind: 'main_message', endpoint: '/rora/main/messages/send' });
  return { actions, scope, snapshot };
}

test('C-8.1b whole-body rejection does not blame a single attachment', () => {
  const result = policy.sendFailureDecision(bodyTooLarge(), 0, { operationState: 'failed' });
  assert.deepEqual(result, { action: 'stop', outcome: 'refused', reason: 'This message is too large to send.' });
  assert.equal(policy.sendFailureDecision(answered(400, { code: 'file_too_large' }), 0).reason, 'An attachment is over the 12 MB limit.');
});

test('C-8.1b error copy matches only the published status/code/reason tuple', () => {
  assert.equal(policy.uploadRequestFailureReason(bodyTooLarge()), 'This message is too large to send.');
  for (const reason of ['upload_capacity', 'upload_request_timeout']) {
    const text = policy.uploadRequestFailureReason(answered(503, { code: 'media_upload_transient', reason }));
    assert.match(text, /Check the conversation before trying again/);
    assert.doesNotMatch(text, /not sent|cancelled/i);
  }
  assert.equal(policy.uploadRequestFailureReason(answered(400, { code: 'different', reason: 'request_body_too_large' })), null);
  assert.equal(policy.uploadRequestFailureReason(answered(500, { code: 'file_too_large', reason: 'request_body_too_large' })), null);
});

test('a first body refusal releases only its own failed operation and preserves the snapshot', async () => {
  const calls = [];
  const { actions, scope, snapshot } = setup({ get: async () => { throw Error('Unexpected GET'); }, post: async (_url, body) => { calls.push(body); throw bodyTooLarge(); } });
  let failure; try { await actions.run(90001, scope); } catch (e) { failure = e; }
  const row = actions.get(90001, scope);
  assert.equal(row.state, 'failed'); assert.deepEqual(row.snapshot, snapshot); assert.equal(calls.length, 1);
  assert.equal(policy.sendFailureDecision(failure, 0, { operationState: row.state }).outcome, 'refused');
  assert.equal(actions.clear(90001, scope), true);
});

test('later body refusal keeps unknown journal and truthful label even when a resumed queue starts at zero', async () => {
  const calls = []; let posts = 0;
  const { actions, scope, snapshot } = setup({
    get: async url => { calls.push(['GET', url]); throw missing(); },
    post: async (url, body, config) => { calls.push(['POST', url, config.headers['Idempotency-Key'], body]); if (++posts === 1) throw Error('Lost response'); throw bodyTooLarge(); },
  });
  await assert.rejects(actions.run(90001, scope));
  let failure; try { await actions.run(90001, scope); } catch (e) { failure = e; }
  const row = actions.get(90001, scope);
  assert.equal(row.state, 'unknown'); assert.deepEqual(row.snapshot, snapshot);
  assert.deepEqual(calls.map(c => c[0]), ['POST', 'GET', 'POST']);
  assert.equal(calls[0][2], calls[2][2]); assert.deepEqual(calls[0][3], calls[2][3]);
  for (const attempt of [0, 1, 5]) {
    const result = policy.sendFailureDecision(failure, attempt, { operationState: row.state });
    assert.equal(result.action, 'stop'); assert.equal(result.outcome, 'unknown');
    assert.match(policy.stoppedSendLabel(result.outcome, result.reason), /^Not confirmed/);
  }
  assert.equal(actions.clear(90001, scope), false);
});

test('capacity and body-timeout answers keep status-first recovery and bounded Retry-After', async () => {
  for (const reason of ['upload_capacity', 'upload_request_timeout']) {
    const calls = [], error = answered(503, { code: 'media_upload_transient', reason }, { 'retry-after': '3' });
    const { actions, scope, snapshot } = setup({
      get: async url => { calls.push(['GET', url]); return { data: { result: { message: { id: 'committed-fixture' } } } }; },
      post: async (_url, body) => { calls.push(['POST', body]); throw error; },
    });
    await assert.rejects(actions.run(90001, scope));
    assert.equal(actions.get(90001, scope).state, 'unknown'); assert.deepEqual(actions.get(90001, scope).snapshot, snapshot);
    assert.deepEqual(policy.sendFailureDecision(error, 0), { action: 'retry', delayMs: 3000 });
    assert.equal(policy.sendFailureDecision(error, policy.SEND_RETRY_DELAYS_MS.length).outcome, 'unknown');
    const result = await actions.run(90001, scope);
    assert.equal(result.reconciled, true); assert.equal(result.data.message.id, 'committed-fixture');
    assert.deepEqual(calls.map(c => c[0]), ['POST', 'GET']);
  }
});

test('Hub staging classifies new transient answers as ambiguous without sending a message or retrying itself', async () => {
  for (const reason of ['upload_capacity', 'upload_request_timeout']) {
    const calls = [], fields = [];
    const transport = createReliableSendTransport({
      client: { post: async (...args) => { calls.push(args); throw answered(503, { code: 'media_upload_transient', reason }); } },
      formDataFactory: () => ({ append: (...entry) => fields.push(entry) }),
    });
    const input = { actionKey: '11111111-1111-4111-8111-111111111111', target: { verseId: 9001, roomId: 9002, channelId: 9003 }, file: { name: 'original.png', size: 12, type: 'image/png' } };
    await assert.rejects(transport.stageAttachment(input), error => error.ambiguous && error.retryable);
    assert.equal(calls.length, 1); assert.equal(calls[0][0], '/verses/9001/channel-hub/attachments/stage');
    assert.equal(fields.find(e => e[0] === 'actionKey')[1], input.actionKey);
    assert.equal(fields.find(e => e[0] === 'attachment')[2], 'original.png');
  }
});
