import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deliverNotice, noticePayload, noticeFailure, ownsTakedownOutcome, TAKEDOWN_ENDPOINT } from './takedownSubmission.js';
const fixture = JSON.parse(readFileSync(new URL('../../../../docs/reports/platform-sweep-2026-10/server/contracts/takedown-fixtures.json', import.meta.url)));
const payload = fixture.cases.submitted.request.body;
const answer = { ...fixture.cases.submitted.response.body, reference: 'TD-0123456789' };
const failure = name => ({ response: { status: fixture.cases[name].response.status, data: fixture.cases[name].response.body } });

test('form produces the exact anonymous server fixture, omitting optional empty phone', () => {
  assert.deepEqual(noticePayload({ ...payload, contentLocations: payload.contentLocations.join('\n') }, payload.clientRequestId), payload);
  assert.throws(() => noticePayload({ ...payload, contentLocations: 'x\n'.repeat(21) }, payload.clientRequestId), /1–20/);
});
test('first submission sends once; recovery retrieves receipt without a second notice', async () => {
  const calls = [];
  const http = { post: async (...args) => { calls.push(args); return { data: answer }; } };
  assert.equal((await deliverNotice(http, payload)).reference, answer.reference);
  assert.equal((await deliverNotice(http, payload, { recover: true })).reference, answer.reference);
  assert.deepEqual(calls.map(c => c[0]), [TAKEDOWN_ENDPOINT, `${TAKEDOWN_ENDPOINT}/lookup`]);
  assert.deepEqual(calls[1][1], { clientRequestId: payload.clientRequestId });
});
test('missing lookup resends exactly the frozen body and id; lookup failure never resends', async () => {
  const calls = [];
  const http = { post: async (url, body) => { calls.push([url, body]); if (url.endsWith('/lookup')) throw failure('lookupMissing'); return { data: answer }; } };
  await deliverNotice(http, payload, { recover: true });
  assert.equal(calls.length, 2); assert.equal(calls[1][1], payload);
  let count = 0;
  await assert.rejects(deliverNotice({ post: async () => { count++; throw failure('unavailable'); } }, payload, { recover: true }));
  assert.equal(count, 1);
});
test('ambiguous POST is never automatically replayed; receipt must be recognizable', async () => {
  let count = 0;
  await assert.rejects(deliverNotice({ post: async () => { count++; throw Error('timeout'); } }, payload));
  assert.equal(count, 1);
  await assert.rejects(deliverNotice({ post: async () => ({ data: {} }) }, payload), /could not be confirmed/);
});
test('only validation allows editing; conflict, busy and unavailable keep the original request', () => {
  assert.equal(noticeFailure(failure('validation')).editable, true);
  for (const name of ['conflict', 'unavailable', 'rateLimited']) assert.equal(noticeFailure(failure(name)).editable, false);
  assert.equal(ownsTakedownOutcome({ method: 'post', roraTakedownOutcome: true }, TAKEDOWN_ENDPOINT), true);
  assert.equal(ownsTakedownOutcome({ method: 'post', roraTakedownOutcome: true }, '/rora/main/messages/send'), false);
});
