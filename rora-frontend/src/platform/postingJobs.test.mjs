import test from 'node:test';
import assert from 'node:assert/strict';
import { createPostingJobs, POSTING_UNKNOWN, POSTING_REFUSED } from './postingJobs.js';
import { createSessionBoundary } from './sessionBoundary.js';
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
function fixture() {
  const boundary = createSessionBoundary(); boundary.reset(30);
  const revoked = [], successes = [];
  const jobs = createPostingJobs({ boundary, url: { createObjectURL: () => 'blob:fixture', revokeObjectURL: value => revoked.push(value) }, onPosted: () => successes.push('Posted') });
  return { jobs, boundary, revoked, successes, start: submit => jobs.start({ key: 'original', account: 30, file: new Blob(['shape']), submit }) };
}
test('job survives subscriber/composer teardown; actual progress caps below receipt; success releases thumbnail', async () => {
  const h = fixture(), pending = deferred(); let update;
  const off = h.jobs.subscribe(() => {});
  const result = h.start(progress => { update = progress; return pending.promise; }); await Promise.resolve();
  off(); update(45); assert.equal(h.jobs.snapshot()[0].percent, 45);
  update(100); assert.equal(h.jobs.snapshot()[0].percent, 90);
  pending.resolve({ id: 8 }); await result;
  assert.deepEqual(h.jobs.snapshot(), []); assert.deepEqual(h.revoked, ['blob:fixture']); assert.deepEqual(h.successes, ['Posted']);
});
test('failure is persistent, no timer/retry; explicit retry serialized on the same closure', async () => {
  const h = fixture(); let attempts = 0; const second = deferred();
  await h.start(() => { if (++attempts === 1) throw Error('secret/raw failure'); return second.promise; });
  assert.equal(h.jobs.snapshot()[0].message, POSTING_UNKNOWN); assert.equal(attempts, 1);
  const a = h.jobs.retry('original'), b = h.jobs.retry('original'); assert.equal(a, b);
  await Promise.resolve(); assert.equal(attempts, 2); second.resolve({ id: 7 }); await a;
  assert.equal(h.successes.length, 1);
});
test('definite refusal uses generic wording; dismiss retires only UI bytes', async () => {
  const h = fixture();
  await h.start(() => { throw Object.assign(Error('private detector data'), { postingRefused: true }); });
  assert.equal(h.jobs.snapshot()[0].message, POSTING_REFUSED);
  h.jobs.dismiss('original'); assert.deepEqual(h.jobs.snapshot(), []); assert.equal(h.revoked.length, 1);
});
test('account change drops callbacks, bytes and retry; late success produces no notice', async () => {
  const h = fixture(), pending = deferred(); let sends = 0;
  const result = h.start(() => { sends++; return pending.promise; }); await Promise.resolve();
  h.boundary.reset(28); pending.resolve({ id: 7 }); await result; await h.jobs.retry('original');
  assert.equal(sends, 1); assert.deepEqual(h.successes, []); assert.deepEqual(h.jobs.snapshot(), []); assert.equal(h.revoked.length, 1);
});
test('file-size refusal shows the plain size outcome, never a rules violation or raw server detail', async () => {
  const h = fixture();
  await h.start(() => { throw Object.assign(Error('private details'), { response: { status: 400, data: { code: 'file_too_large_to_check' } } }); });
  assert.equal(h.jobs.snapshot()[0].message, 'This file is too large to check. Your draft is kept.');
  assert.equal(h.successes.length, 0);
});
