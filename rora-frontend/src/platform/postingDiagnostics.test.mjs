import test from 'node:test';
import assert from 'node:assert/strict';
import { createPostingDiagnostics } from './postingDiagnostics.js';
import { createPostingJobs } from './postingJobs.js';
import { createSessionBoundary } from './sessionBoundary.js';
test('posting diagnostics use only the four metadata fields and deduplicate retries, never owner logs', async () => {
  const boundary = createSessionBoundary(); boundary.reset(30);
  const calls = [];
  const report = createPostingDiagnostics({ boundary, releaseId: 'fixture-build', http: { post: async (...args) => { calls.push(args); throw Error('collector unavailable'); } } });
  const jobs = createPostingJobs({ boundary, onUnconfirmed: report });
  await jobs.start({ key: 'private-operation', account: 30, submit: async () => { throw Error('private draft, bytes and filename'); } });
  await jobs.retry('private-operation'); await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.length, 1); assert.equal(calls[0][0], '/rora/main/platform/client-errors');
  assert.deepEqual(calls[0][1], { surface: '/verses/:verseId/composer', errorClass: 'PostingUnconfirmed', message: 'Publication could not be confirmed.', releaseId: 'fixture-build' });
  assert.doesNotMatch(JSON.stringify(calls), /private|owner|caption|filename/);
  for (const error of [Object.assign(Error(), { postingRefused: true }), Object.assign(Error(), { postingOutcome: 'removed' })]) {
    await jobs.start({ key: String(calls.length) + error.postingOutcome, account: 30, submit: async () => { throw error; } });
  }
  assert.equal(calls.length, 1);
});
test('account departure before deferred diagnostics dispatch cancels the request', async () => {
  const boundary = createSessionBoundary(); boundary.reset(30); let calls = 0;
  const report = createPostingDiagnostics({ boundary, http: { post: async () => { calls++; } } });
  report(); boundary.reset(28); await new Promise(resolve => setImmediate(resolve)); assert.equal(calls, 0);
});
