import test from 'node:test';
import assert from 'node:assert/strict';
import { commentReadFailure } from './commentReadFailure.js';

const failure = (status, code, message = 'Work not found') => ({ response: { status, data: { code, message } } });

test('Reader unavailable work uses native copy and never claims a private 404 proves deletion', () => {
  const result = commentReadFailure(failure(404, 'READER_WORK_NOT_FOUND'), 'reader');
  assert.deepEqual(result, { message: 'That work is not available.', canRetry: false, unavailable: true });
  assert.deepEqual(commentReadFailure(failure(404), 'reader'), {
    message: 'That is not available.', canRetry: false, unavailable: true,
  });
  assert.equal(commentReadFailure(failure(404, 'READER_NOT_FOUND'), 'reader').message, 'This archive is not available.');
  assert.equal(commentReadFailure(failure(404, 'READER_DISCUSSION_NOT_FOUND'), 'reader').canRetry, false);
});

test('malformed, denied and rate-limited reads expose no repeat-read control', () => {
  for (const [status, code] of [[400, 'READER_CONTEXT_INVALID'], [400, 'READER_WORK_INVALID'], [401], [403], [429, 'RATE_LIMITED']]) {
    const result = commentReadFailure(failure(status, code), 'reader');
    assert.equal(result.canRetry, false, `${status}/${code}`);
    assert.doesNotMatch(result.message, /Work not found|READER_/);
  }
});

test('dependency and transport failures retain service presentation and safe read recovery', () => {
  assert.deepEqual(commentReadFailure(failure(503, 'READER_IDENTITY_UNAVAILABLE', 'internal identity data'), 'reader'), {
    message: 'Rora is temporarily unavailable', canRetry: true, unavailable: false,
  });
  assert.equal(commentReadFailure(failure(500, 'READER_INTERNAL_ERROR'), 'reader').canRetry, true);
  const network = commentReadFailure({ code: 'ERR_NETWORK', message: 'Network Error' }, 'reader');
  assert.equal(network.canRetry, true);
  assert.equal(network.unavailable, false);
  assert.notEqual(network.message, 'Network Error');
});

test('other recipe/Main copy and existing denial invalidation stay unchanged', () => {
  assert.deepEqual(commentReadFailure(failure(403, 'forbidden', 'Access unavailable'), 'aesthetics'), {
    message: 'Access unavailable', canRetry: false, unavailable: true,
  });
  assert.equal(commentReadFailure(failure(429, 'RATE_LIMITED', 'Wait a moment'), 'showcase_wall').message, 'Wait a moment');
});
