// Release 2.2.19 (owner item 20): confetti only after a confirmed feedback send, none with Reduce Motion.
import test from 'node:test';
import assert from 'node:assert/strict';
import { celebrateFeedbackSent, feedbackSendError, sendFeedback } from '../../src/main/support/feedbackCelebration.js';

const button = { getBoundingClientRect: () => ({ left: 200, top: 700, width: 120, height: 44 }) };
const view = { innerWidth: 414, innerHeight: 896 };

test('a confirmed send bursts once, from the top centre of its Send button', async () => {
  const bursts = [];
  const celebrated = await sendFeedback(async () => ({ status: 201 }), button, { reduced: false, burst: point => bursts.push(point), view });
  assert.equal(celebrated, true);
  assert.deepEqual(bursts, [{ x: 260, y: 700 }]);
});

test('a failed send never bursts, and the failure reaches the caller', async () => {
  const bursts = [];
  await assert.rejects(sendFeedback(async () => { throw Object.assign(Error('400'), { response: { status: 400 } }); }, button, { reduced: false, burst: point => bursts.push(point), view }));
  assert.equal(bursts.length, 0);
});

test('nothing bursts before the send is confirmed', async () => {
  const bursts = [];
  let confirm;
  const pending = sendFeedback(() => new Promise(resolve => { confirm = resolve; }), button, { reduced: false, burst: point => bursts.push(point), view });
  await Promise.resolve();
  assert.equal(bursts.length, 0);
  confirm();
  await pending;
  assert.equal(bursts.length, 1);
});

test('Reduce Motion: no confetti, the caller confirms as before', async () => {
  const bursts = [];
  assert.equal(await sendFeedback(async () => ({}), button, { reduced: true, burst: point => bursts.push(point), view }), false);
  assert.equal(celebrateFeedbackSent(button, { reduced: true, burst: point => bursts.push(point), view }), false);
  assert.equal(bursts.length, 0);
});

test('without a button the burst rises from the lower middle of the screen', () => {
  const bursts = [];
  celebrateFeedbackSent(null, { reduced: false, burst: point => bursts.push(point), view });
  assert.equal(bursts[0].x, 207);
  assert.ok(Math.abs(bursts[0].y - 896 * 0.7) < 1e-9);
});

test('a refused send names the problem instead of "Invalid request body"', () => {
  assert.match(feedbackSendError({ response: { status: 400, data: { error: 'Invalid request body' } } }), /too long/);
  assert.equal(feedbackSendError({ response: { status: 429, data: { error: 'Too many feedback submissions' } } }), 'Too many feedback submissions');
  assert.equal(feedbackSendError({}), 'Something went wrong. Please try again.');
});

test("the 2.2.19 API's field message is shown as it is; an older API's generic body keeps the hint", () => {
  const field = { response: { status: 400, data: { code: 'validation_error', message: 'Keep the subject to 200 characters or fewer.', field: 'subject' } } };
  assert.equal(feedbackSendError(field), 'Keep the subject to 200 characters or fewer.');
  const older = { response: { status: 400, data: { code: 'validation_error', message: 'Invalid request body' } } };
  assert.match(feedbackSendError(older), /too long or incomplete/);
  const other = { response: { status: 400, data: { code: 'bad_origin', message: 'Something internal' } } };
  assert.match(feedbackSendError(other), /too long or incomplete/);
});
