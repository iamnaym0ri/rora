import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createReliableSendTransport } from '../../blocks/features/channel-hub/runtime/send/reliableSendTransport.js';
import { createHubSendAction } from '../../blocks/features/channel-hub/contracts/sendRetryContract.js';
import { createReliableSendController } from '../../blocks/features/channel-hub/runtime/send/reliableSendController.js';
import { describeDelivery } from '../../blocks/features/channel-hub/runtime/send/composerPresentationAdapter.js';

const text = readFileSync(new URL('../../../../docs/reports/platform-sweep-2026-10/server/contracts/cs6-hub-receipt-contract.json', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
assert.equal(createHash('sha256').update(text).digest('hex'), 'bafe2615f1b94351d9cabf8c3f6db4b7081162db3a2fb6dfbc5a3d1f066dd016');
const fixtures = JSON.parse(text).examples;
const first = fixtures.committedAfterRelease.response;
const action = createHubSendAction({ actionKey: first.actionKey, ...first.receipt.target, body: '[sweep-test] fixture', attachments: [] });

test('published Hub receipt states are read-only and never permit exact replay', async () => {
  for (const { response } of Object.values(fixtures)) {
    if (!response.state || response.receipt?.attachments) continue;
    const transport = createReliableSendTransport({ client: {
      post: () => assert.fail('receipt lookup must never write'),
      get: async (url, config) => {
        assert.equal(url, `/verses/${action.target.verseId}/channel-hub/messages/send-receipts/${action.actionKey}`);
        assert.deepEqual(config.params, { roomId: action.target.roomId, channelId: action.target.channelId });
        return { data: response };
      },
    } });
    const result = await transport.readReceipt(action);
    assert.equal(result.state, response.state);
    assert.equal(result.exactReplayAllowed, false);
  }
});

test('wrong operation or canonical destination remains unknown to the Hub client', async () => {
  for (const change of [value => { value.actionKey = '00000000-0000-4000-8000-000000000001'; }, value => { value.receipt.target.channelId++; }]) {
    const response = structuredClone(first); change(response);
    const transport = createReliableSendTransport({ client: { post: () => assert.fail('never resend'), get: async () => ({ data: response }) } });
    await assert.rejects(transport.readReceipt(action));
  }
});

test('reserved not_received or any claimed replay permission is rejected under receipt .3', async () => {
  for (const change of [{ state: 'not_received', exactReplayAllowed: true }, { state: 'not_received', exactReplayAllowed: false }, { exactReplayAllowed: true }]) {
    const response = { ...fixtures.notReceived.response, ...change };
    const transport = createReliableSendTransport({ client: { post: () => assert.fail('no write'), get: async () => ({ data: response }) } });
    await assert.rejects(transport.readReceipt(action));
  }
});

for (const direct of [false, true]) test(`${direct ? 'send 410' : 'deleted receipt lookup'} remains terminal through reload and never resends`, async () => {
  let posts = 0, reads = 0; const saved = new Map();
  const transport = createReliableSendTransport({ client: {
    async post() {
      posts++;
      if (direct) throw Object.assign(Error('fixture'), { response: { status: 410, data: { code: 'CHANNEL_HUB_SEND_COMMITTED_UNAVAILABLE' } } });
      throw Error('lost acknowledgement');
    },
    async get(path) {
      reads++; assert.ok(path.includes('/send-receipts/'));
      return { data: structuredClone(fixtures.committedThenDeleted.response) };
    },
  } });
  const make = () => {
    const controller = createReliableSendController({ transport, uuidGenerator: () => action.actionKey,
      actionStore: { load: key => structuredClone(saved.get(key)), save: (key, value) => { saved.set(key, structuredClone(value)); return true; }, remove: key => saved.delete(key) } });
    controller.bindScope({ accountId: 999, ...action.target }, { canWrite: true }); return controller;
  };
  const controller = make(); controller.setDraftText(action.body); await controller.send();
  if (!direct) await controller.retry();
  assert.equal(posts, 1); assert.equal(reads, direct ? 0 : 1);
  for (const current of [controller, make()]) {
    assert.equal(current.getViewModel().failure.delivery, 'sent_unavailable');
    assert.equal(describeDelivery(current.getViewModel()).label, 'This message is no longer available.');
    assert.equal(current.getViewModel().savedMessage.canRevise, false);
    await current.retry(); await current.checkReview(); current.revise(); await current.send();
    assert.equal(posts, 1); assert.equal(reads, direct ? 0 : 1);
  }
});

test('unreadable tombstones and unknown receipt versions never authorize native Hub replay', async () => {
  for (const fixture of ['tombstoneReadFailed', 'unknownVersion']) {
    let posts = 0;
    const transport = createReliableSendTransport({ client: {
      async post() { posts++; throw Error('lost'); },
      async get() {
        if (fixture === 'tombstoneReadFailed') throw Object.assign(Error('fixture'), { response: { status: 503, data: fixtures[fixture].response } });
        return { data: { ...fixtures.notReceived.response, contract: 'unknown' } };
      },
    } });
    const controller = createReliableSendController({ transport, uuidGenerator: () => action.actionKey });
    controller.bindScope({ accountId: 999, ...action.target }, { canWrite: true }); controller.setDraftText(action.body);
    await controller.send(); await controller.retry(); assert.equal(posts, 1);
  }
});
