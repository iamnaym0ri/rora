import test from 'node:test';
import assert from 'node:assert/strict';
import { createRecoveryStore } from '../../../platform/recoveryStore.js';
import { rememberScanRetry, scanRetrySource, scanRetryKey } from './admissionRetry.js';
import { definiteMediaRemoval, MEDIA_REMOVED_MESSAGE } from './admissionState.js';
import { unsentRow } from './unsentSends.js';
import { sendFailureDecision } from '../../../platform/reliableSendPolicy.js';

test('replacement receipt survives reload, is account scoped and refuses a second replacement', async () => {
  const values = new Map();
  const storage = { getItem: k => values.get(k), setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k) };
  const args = { store: createRecoveryStore({ storage }), account: 999, threadId: 991, sourceId: 9901, replacementId: 9902, owned: () => true };
  assert.equal(await rememberScanRetry(args), true);
  const reread = createRecoveryStore({ storage });
  assert.equal(reread.get(999, scanRetryKey(991, 9901)).replacementId, 9902);
  assert.equal(reread.get(998, scanRetryKey(991, 9901)), null);
  assert.equal(await rememberScanRetry({ ...args, replacementId: 9903 }), false);
  assert.equal(await rememberScanRetry({ ...args, replacementId: 9901 }), false);
  assert.equal(await rememberScanRetry({ ...args, owned: () => false }), false);
});

test('no cleanup authorization when durable checkpoint fails or account changes during flush', async () => {
  for (const mode of ['write', 'flush', 'account']) {
    let owned = true;
    const store = { get: () => null, put: () => mode !== 'write', flush: async () => { if (mode === 'account') owned = false; return mode !== 'flush'; } };
    assert.equal(await rememberScanRetry({ store, account: 999, threadId: 991, sourceId: 9901, replacementId: 9902, owned: () => owned }), false);
  }
  assert.equal(scanRetrySource('message:main:991:scan_retry_9901'), '9901');
  for (const value of ['message:main:991:9901', 'scan_retry_9901', 'message:main:991:scan_retry_../2']) assert.equal(scanRetrySource(value), null);
});

test('only exact definite L1 refusals become generic non-retryable removals, including reload', () => {
  const error = { response: { status: 400, data: { code: 'invalid_media_bytes', definite: true, operation: { state: 'not_committed' } } } };
  assert.equal(definiteMediaRemoval(error), true);
  const decision = sendFailureDecision(error, 0);
  assert.equal(decision.mediaRemoved, true);
  assert.equal(decision.retry, false);
  assert.equal(decision.reason, MEDIA_REMOVED_MESSAGE);
  for (const patch of [{ definite: false }, { operation: { state: 'unknown' } }, { code: 'file_too_large_to_check' }]) {
    assert.equal(definiteMediaRemoval({ response: { ...error.response, data: { ...error.response.data, ...patch } } }), false);
  }
  const row = unsentRow({ id: 'tmp', threadId: 991, text: 'saved original', files: [{ name: 'shape.png' }], reason: MEDIA_REMOVED_MESSAGE }, 999);
  assert.equal(row.mediaRemoved, true);
  assert.equal(row.failRetry, false);
  assert.equal(row.body, 'saved original', 'recovery retains draft without rendering it as delivered');
});
