import test from 'node:test';
import assert from 'node:assert/strict';
import { readerCreateFailure } from './readerCreateFailure.js';

test('Retry-After seconds and dates are respected without granting resend', () => {
  const now = Date.parse('2026-10-21T00:00:00Z');
  for (const value of ['30', 'Wed, 21 Oct 2026 00:00:30 GMT']) {
    const failure = readerCreateFailure({ response: { status: 503, data: { code: 'media_upload_transient' }, headers: { 'retry-after': value } } }, now);
    assert.equal(failure.retryAfterAt, now + 30000);
    assert.equal(failure.editable, undefined);
  }
  assert.equal(readerCreateFailure({ response: { status: 503, data: { code: 'media_upload_transient' } } }, now).retryAfterAt, null);
  assert.equal(readerCreateFailure({ response: { status: 500, data: {} } }), null);
});

test('only definite typed noncommit permits correcting a rejected upload', () => {
  const error = { response: { status: 400, data: { code: 'invalid_media_bytes', operation: { state: 'not_committed' } } } };
  assert.equal(readerCreateFailure(error).editable, true);
  delete error.response.data.operation;
  assert.equal(readerCreateFailure(error).editable, false);
  for (const [status, code] of [[410, 'media_upload_expired'], [409, 'media_upload_key_conflict']]) {
    assert.equal(readerCreateFailure({ response: { status, data: { code } } }).editable, undefined);
  }
});
