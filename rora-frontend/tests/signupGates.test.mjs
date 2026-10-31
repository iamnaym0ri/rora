import test from 'node:test';
import assert from 'node:assert/strict';
import { signupGateFailure, signupCountryUnavailable, birthdayAlreadyCompleted } from '../src/pages/auth/signupGates.js';

const failure = (status, code, rest = {}) => ({ response: { status, data: { code, ...rest } } });
test('country and adult-state gates require their exact status and code', () => {
  for (const code of ['country_not_available', 'region_requires_adult']) {
    assert.equal(signupGateFailure(failure(403, code)), code);
    for (const status of [200, 409, 428, 500, '403', undefined]) assert.equal(signupGateFailure(failure(status, code)), null);
  }
  assert.equal(signupGateFailure(failure(428, 'region_required')), 'region_required');
  for (const status of [200, 403, 500, '428']) assert.equal(signupGateFailure(failure(status, 'region_required')), null);
  for (const error of [null, {}, { response: {} }, failure(403, 'unknown')]) assert.equal(signupGateFailure(error), null);
});
test('advisory country probe does not infer a refusal from missing or unrelated data', () => {
  assert.equal(signupCountryUnavailable({ available: false, code: 'country_not_available' }), true);
  for (const payload of [undefined, {}, { available: false }, { code: 'country_not_available' }, { available: 'false', code: 'country_not_available' }, { available: true, code: 'country_not_available' }, { available: false, code: 'region_requires_adult' }]) assert.equal(signupCountryUnavailable(payload), false);
});
test('a repeated birthday save is complete only with explicit locked acknowledgment', () => {
  assert.equal(birthdayAlreadyCompleted(failure(409, 'birthday_locked', { birthdayRequired: false })), true);
  for (const error of [null, {}, failure(409, 'birthday_locked'), failure(409, 'birthday_locked', { birthdayRequired: true }), failure(409, 'birthday_locked', { birthdayRequired: 'false' }), failure(403, 'birthday_locked', { birthdayRequired: false }), failure(409, 'eligibility_review_required', { birthdayRequired: false })]) assert.equal(birthdayAlreadyCompleted(error), false);
});
