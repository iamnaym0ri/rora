import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { sendFailureDecision, uploadRequestFailureReason, stoppedSendLabel } from './reliableSendPolicy.js';
import { unsentEntry, unsentRow } from '../main/messages/lib/unsentSends.js';
import { resourceErrorInfo } from '../api/verseResourcesCore.js';
import { commandOutcome } from '../commands/commandOutcome.js';
import { recoverResourceAddition } from '../commands/resourceRecovery.js';
import { createReliableSendTransport } from '../blocks/features/channel-hub/runtime/send/reliableSendTransport.js';
import { createReliableSendController } from '../blocks/features/channel-hub/runtime/send/reliableSendController.js';
import { mapComposerViewModel } from '../blocks/features/channel-hub/runtime/send/composerPresentationAdapter.js';

const evidence = new URL('../../../docs/reports/platform-sweep-2026-10/android/evidence/cs1-refusals/', import.meta.url);
const bytes = readFileSync(new URL('cs1-scan-contract.json', evidence));
const inputs = JSON.parse(readFileSync(new URL('inputs.json', evidence)));
const contract = JSON.parse(bytes);
test('fixture is the fetched cs1 .1 contract, never a deployed contract', () => {
  assert.equal(contract.version, 'cs1-scan-2026-10-30.1');
  assert.equal(createHash('sha256').update(bytes).digest('hex'), inputs.at(-1).sha256);
  assert.equal(inputs.at(-1).commit, '60111dd39aab49edb06d8af276060040253514cf');
});
const codes = ['file_too_large_to_check', 'unsupported_media_type', 'invalid_media_bytes'];
const expected = code => code === 'file_too_large_to_check' ? contract.answers[`400 ${code}`].message : "this file can't be used";
const failure = (code, status = 400) => ({ response: { status, data: { code, error: 'private provider detail', retryable: true }, headers: { 'retry-after': '3' } } });
for (const code of codes) {
  test(`${code}: sender row and recovered row retain text and never offer resend`, () => {
    const error = failure(code);
    for (const attempt of [0, 3]) {
      const decision = sendFailureDecision(error, attempt);
      assert.equal(decision.action, 'stop'); assert.equal(decision.retry, false);
      assert.equal(decision.reason, expected(code));
      assert.equal(uploadRequestFailureReason(error), expected(code));
      assert.doesNotMatch(stoppedSendLabel(decision.outcome, decision.reason), /Tap|retry|private/);
      const entry = unsentEntry({ optimisticId: 'local-1', threadId: 28,
        payload: { text: '[sweep-test] retained draft' }, files: [{ name: 'shapes.png', type: 'image/png' }] }, decision);
      const row = unsentRow(JSON.parse(JSON.stringify(entry)), 30);
      assert.equal(row.body, '[sweep-test] retained draft'); assert.equal(row.failRetry, false);
      assert.ok(row.failLabel.includes(expected(code))); assert.doesNotMatch(row.failLabel, /Attach the same|retry|private/);
    }
  });
  test(`${code}: real Channel transport/controller refuses once, no Retry or Send`, async () => {
    let posts = 0;
    const controller = createReliableSendController({
      transport: createReliableSendTransport({ client: { post: async () => { posts++; throw failure(code); } } }),
      uuidGenerator: () => '11111111-1111-4111-8111-111111111111',
    });
    controller.bindScope({ accountId: 30, verseId: 41, roomId: 7, channelId: 9 }, { isOnline: true, canWrite: true });
    controller.setDraftText('[sweep-test] PDF draft stays');
    await controller.selectAttachments([new File(['benign mock bytes'], 'shapes.pdf', { type: 'application/pdf' })]);
    const vm = controller.getViewModel();
    assert.equal(vm.draft.attachments[0].phase, 'terminal_rejection');
    assert.equal(vm.draft.attachments[0].failure.reason, expected(code));
    assert.equal(vm.draft.text, '[sweep-test] PDF draft stays');
    assert.equal(mapComposerViewModel(vm).attachments[0].failureReason, expected(code));
    await controller.retryAttachment(); await controller.send();
    assert.equal(posts, 1, 'neither explicit retry nor Send uploads a refused file');
    controller.dispose();
  });
  test(`${code}: resources and Command Panel show only safe refusal copy`, () => {
    const error = failure(code);
    assert.equal(resourceErrorInfo(error).message, expected(code));
    const outcome = commandOutcome({ error });
    assert.equal(outcome.outcomeState, 'refused_invalid'); assert.equal(outcome.message, expected(code));
  });
  test(`${code}: resource recovery stops rejected bytes without declaring the older write absent`, async () => {
    const order = [], id = '11111111-1111-4111-8111-111111111111';
    const pending = { operationId: id, keyed: true, body: { title: 'kept', resource_type: 'pdf' } };
    const args = { verseId: 41, pending, heldFile: { operationId: id, file: new File(['mock'], 'shapes.pdf') }, retry: true,
      api: {
        getResourceOperation: async () => { order.push('status'); return { operation: { id, state: 'not_found' } }; },
        uploadResource: async (_verse, body, operationId) => { order.push('upload'); assert.equal(operationId, id); assert.equal(body.title, 'kept'); throw failure(code); },
      } };
    const result = await recoverResourceAddition(args);
    assert.deepEqual(result, { state: 'file_refused', message: expected(code) });
    assert.deepEqual(order, ['status', 'upload']);
    assert.equal((await recoverResourceAddition({ ...args, heldFile: null })).state, 'missing_file');
    assert.deepEqual(order, ['status', 'upload', 'status'], 'after refusal, further checks never upload');
    assert.equal(pending.operationId, id); assert.equal(pending.body.title, 'kept');
  });
}
test('503 scanning uncertainty remains distinct, bounded, retryable; success is unchanged', async () => {
  const error = failure('media_upload_transient', 503);
  assert.deepEqual(sendFailureDecision(error, 0), { action: 'retry', delayMs: 3000 });
  assert.equal(sendFailureDecision(error, 99).outcome, 'unknown');
  assert.equal(commandOutcome({ response: { status: 201, data: { ok: true } } }).outcomeState, 'confirmed');
  assert.equal(commandOutcome({ response: { status: 202, data: { pending: true } } }).outcomeState, 'pending_review');
});
