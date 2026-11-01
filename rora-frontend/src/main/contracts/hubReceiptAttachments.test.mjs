import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createReliableSendTransport } from '../../blocks/features/channel-hub/runtime/send/reliableSendTransport.js';
import { createHubSendAction } from '../../blocks/features/channel-hub/contracts/sendRetryContract.js';

const text = readFileSync(new URL('../../../../docs/reports/platform-sweep-2026-10/server/contracts/cs6-hub-receipt-contract.json', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
assert.equal(createHash('sha256').update(text).digest('hex'), 'cec54f4bd1b84dfeac6d7a0d8f2e5b68102ab3a524091358474cfeb6eb0035b7');
const fixtures = JSON.parse(text).examples;
const first = fixtures.committedAfterRelease.response;
const action = createHubSendAction({ actionKey: first.actionKey, ...first.receipt.target, body: '[sweep-test] fixture', attachments: [] });

test('published Hub receipt states are read-only and only not_received permits exact replay', async () => {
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
    assert.equal(result.exactReplayAllowed, response.state === 'not_received');
  }
});

test('wrong operation or canonical destination remains unknown to the Hub client', async () => {
  for (const change of [value => { value.actionKey = '00000000-0000-4000-8000-000000000001'; }, value => { value.receipt.target.channelId++; }]) {
    const response = structuredClone(first); change(response);
    const transport = createReliableSendTransport({ client: { post: () => assert.fail('never resend'), get: async () => ({ data: response }) } });
    await assert.rejects(transport.readReceipt(action));
  }
});
