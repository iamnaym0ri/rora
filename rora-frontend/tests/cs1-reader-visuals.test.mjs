import test from 'node:test';
import assert from 'node:assert/strict';
import { readerErrorMessage } from '../src/blocks/features/reader/readerRuntimeModel.js';
import { readerCreateFailure } from '../src/blocks/features/reader/readerCreateFailure.js';
import { createProfileTransport } from '../src/blocks/features/channel-hub/profile/profileTransport.js';

const failure = (code, status = 400, extra = {}) => ({ response: { status, data: { code, error: 'private scanner response', ...extra } } });
for (const code of ['file_too_large_to_check', 'unsupported_media_type', 'invalid_media_bytes']) {
  const notice = code === 'file_too_large_to_check' ? 'This file is too large to check.' : "this file can't be used";
  test(`Reader and avatar safe copy: ${code}`, () => assert.equal(readerErrorMessage(failure(code)), notice));
  test(`Reader create keeps uncertain coordinate: ${code}`, () => {
    const result = readerCreateFailure(failure(code));
    assert.equal(result?.notice, notice);
    assert.equal(result.editable, false);
    assert.equal(readerCreateFailure(failure(code, 400, { operation: { state: 'not_committed' } })).editable, true);
  });
  test(`Hub picture transport preserves typed refusal: ${code}`, async () => {
    let posts = 0;
    const transport = createProfileTransport({ post: async () => { posts++; throw failure(code); } });
    const result = await transport.uploadPicture({ verseId: 9999, slot: 'avatar', idempotencyKey: 'fixture-cs1-only', file: new Blob(['benign'], { type: 'image/png' }) });
    assert.equal(result.ok, false); assert.equal(result.status, 400); assert.equal(result.code, code);
    assert.equal(posts, 1);
    assert.equal(JSON.stringify(result).includes('private scanner'), false);
  });
}
test('Non-file and transient responses are not definite file refusals', async () => {
  for (const error of [failure('file_too_large_to_check', 503), failure('unrelated'), failure('file_too_large_to_check', 400, { reason: 'request_body_too_large' })]) {
    assert.equal(readerCreateFailure(error), null);
    assert.notEqual(readerErrorMessage(error), 'This file is too large to check.');
    const result = await createProfileTransport({ post: async () => { throw error; } }).uploadPicture({ verseId: 9999, slot: 'avatar', file: new Blob(['benign']) });
    assert.equal(result.code, undefined);
  }
  assert.equal(readerCreateFailure(failure('media_upload_transient', 503)).code, 'media_upload_transient');
});
