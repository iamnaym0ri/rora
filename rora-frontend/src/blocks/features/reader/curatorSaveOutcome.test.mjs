import test from 'node:test';
import assert from 'node:assert/strict';
import { curatorSaveOutcome as outcome } from './curatorSaveOutcome.js';
const options = { kind: 'profile', subaccountId: '99' };
const curator = { subaccountId: '99', displayName: 'Fixture', bio: 'zqxv-canary', links: [] };
const success = data => ({ status: 'fulfilled', value: { status: 200, data } });
const failure = (status, code, extra = {}) => ({ status: 'rejected', reason: { response: { status, data: { code, ...extra } } } });
test('confirmed profile and favourite writes retain their separate canonical values', () => {
  assert.equal(outcome(success({ ok: true, curator }), options).value, curator);
  assert.deepEqual(outcome(success({ ok: true, favouriteWorkIds: [] }), { kind: 'favourites' }).value, []);
});
test('a 202, wrong owner, missing projection, or unacknowledged success cannot clear edits', () => {
  for (const result of [success({ ok: true }), success({ ok: true, curator: { ...curator, subaccountId: '98' } }),
    success({ curator }), { status: 'fulfilled', value: { status: 202, data: { ok: true, curator } } },
    success({ ok: true, code: 'content_held', curator }), success({ ok: true, held: true, curator })]) {
    assert.equal(outcome(result, options).saved, false);
    assert.match(outcome(result, options).message, /couldn't be confirmed/);
  }
});
test('unknown favourite outcomes cannot turn into an empty canonical list', () => {
  for (const data of [{ ok: true }, { ok: true, favouriteWorkIds: [null] }, { ok: true, favouriteWorkIds: 'bad' }]) {
    assert.equal(outcome(success(data), { kind: 'favourites' }).saved, false);
  }
});
test('only the exact refused contract gets fixed safe copy and local guidelines', () => {
  const result = outcome(failure(422, 'content_refused', { error: 'untrusted', guidelinesPath: 'https://untrusted.invalid' }), options);
  assert.equal(result.message, "This message can't be sent");
  assert.equal(result.guidelinesPath, '/community-guidelines');
  for (const result of [failure(503, 'content_refused'), failure(422, 'other'), failure(422, 'content_refused', { committed: true })]) {
    assert.equal(outcome(result, options).guidelinesPath, undefined);
  }
  assert.match(outcome(failure(422, 'content_refused', { committed: true }), options).message, /couldn't be confirmed/);
});
test('screening outage and transport uncertainty remain distinct', () => {
  assert.equal(outcome(failure(503, 'text_screening_unavailable'), options).message, "This can't be sent right now. Try again.");
  for (const result of [failure(500, 'internal'), { status: 'rejected', reason: Error('lost') }]) {
    assert.match(outcome(result, options).message, /couldn't be confirmed/);
  }
});
