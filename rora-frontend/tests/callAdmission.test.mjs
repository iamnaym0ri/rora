import test from 'node:test';
import assert from 'node:assert/strict';
import { isCallAdmissionRefused, normalizeCallFailure } from '../src/main/messages/vc/lib/vcFormat.js';

test('only the exact typed policy refusal terminates admission', () => {
  const error = (status, code) => ({ response: { status, data: { code, error: 'private policy details' } } });
  assert.equal(isCallAdmissionRefused(error(403, 'call_not_allowed')), true);
  for (const sample of [null, {}, error(500, 'call_not_allowed'), error(403, 'membership_failed'), error(403, 'not_allowed')]) {
    assert.equal(isCallAdmissionRefused(sample), false);
  }
  assert.equal(normalizeCallFailure(error(403, 'call_not_allowed')).message, "This call isn't available.");
  assert.equal(normalizeCallFailure(error(503, 'internal_error')).message, 'Call service is unavailable right now.');
});
