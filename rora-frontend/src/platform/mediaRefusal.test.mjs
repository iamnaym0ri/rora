import test from 'node:test';
import assert from 'node:assert/strict';
import { unusableFileError, UNUSABLE_FILE_MESSAGE } from './mediaRefusal.js';
import { sendFailureDecision, stoppedSendLabel, uploadRequestFailureReason } from './reliableSendPolicy.js';
import { unsentRow } from '../main/messages/lib/unsentSends.js';
for (const code of ['invalid_media_bytes', 'unsupported_media_type', 'file_too_large']) {
  test(`${code}: definite refusal, no same-file retry now or after recovery`, () => {
    const error = { response: { status: 400, data: { code, reason: 'content_inspection' } } };
    assert.equal(unusableFileError(error), true);
    const result = sendFailureDecision(error, 0);
    assert.equal(result.action, 'stop');
    assert.equal(result.retry, false);
    assert.equal(uploadRequestFailureReason(error), UNUSABLE_FILE_MESSAGE);
    assert.doesNotMatch(stoppedSendLabel(result.outcome, result.reason), /Tap|retry/);
    const row = unsentRow({ id: 'test', threadId: 1, text: 'kept', files: [{ name: 'bad.png' }], outcome: result.outcome, reason: result.reason }, 30);
    assert.equal(row.body, 'kept');
    assert.equal(row.failRetry, false);
    assert.match(row.failLabel, /this file can't be used/);
  });
}
test('unknown/transient failures and whole-body size retain their separate policies', () => {
  for (const status of [0, 409, 500, 503]) assert.equal(unusableFileError({ response: { status, data: { code: 'invalid_media_bytes' } } }), false);
  const transient = sendFailureDecision({ response: { status: 503, data: { code: 'media_upload_transient' }, headers: { 'retry-after': '3' } } }, 0);
  assert.equal(transient.action, 'retry');
  assert.equal(transient.delayMs, 3000);
  assert.equal(uploadRequestFailureReason({ response: { status: 400, data: { code: 'file_too_large', reason: 'request_body_too_large' } } }), 'This message is too large to send.');
});
