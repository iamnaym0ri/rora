// Release 2.2.19c follow-up (owner: "the failed test from last time still isnt gone, there is an x on the available
// friends"). A share the server definitely refused sent nothing: its record must not block that recipient for good.
// Uncertain records keep their protection (they may have been sent).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REFUSED_SHARE_LABEL, deliverShares, recipientDeliveryState, refusedShare, shareDeliveryState } from '../main/feed/shareDelivery.js';

const fields = { friendId: 8, contentId: '3529', contentType: 'verse_post' };
const refused = { id: 'old-op', state: 'failed', attempts: 1, at: Date.now(), failureStatus: 404, failureCode: 'ERR_BAD_REQUEST', snapshot: { fields } };
const uncertain = { id: 'old-op', state: 'unknown', attempts: 1, at: Date.now(), failureStatus: 403, snapshot: { fields } };

test('a refused share is recognised; uncertain, committed and removing records are not', () => {
  assert.equal(refusedShare(refused), true);
  assert.equal(refusedShare({ ...refused, stopped: true }), true);
  assert.equal(refusedShare(uncertain), false);
  assert.equal(refusedShare({ ...refused, committedUnavailable: true }), false);
  assert.equal(refusedShare({ ...refused, removal: 'pending' }), false);
  assert.equal(refusedShare(null), false);
});

test('a refused recipient can be tried again; one who cannot access the post, or an uncertain one, cannot', () => {
  assert.deepEqual(recipientDeliveryState(refused), { retry: true, label: REFUSED_SHARE_LABEL });
  assert.equal(recipientDeliveryState({ ...refused, failureCode: 'share_recipient_post_access_denied' }).retry, false);
  assert.equal(recipientDeliveryState(uncertain).retry, false);
  // The saved-operation rule itself is unchanged: re-running the same refused operation stays refused.
  assert.equal(shareDeliveryState(refused).retry, false);
});

function fakeHandle(row) {
  const calls = { clear: 0, prepare: [], send: 0 };
  let current = row;
  return { calls, handle: {
    get: () => current,
    clear: () => { calls.clear += 1; if (current && current.state !== 'failed' && current.state !== 'confirmed') return false; current = null; return true; },
    prepare: async body => { calls.prepare.push(body); current = { id: 'new-op', state: 'pending', attempts: 0, snapshot: { fields: body } }; return { row: current }; },
    send: async () => { calls.send += 1; current = { ...current, state: 'confirmed' };
      return { data: { shared: true, committed: true, messageId: 55, threadId: 90, operationId: 'new-op', deliveredToUserId: 8 } }; },
  } };
}

test('tapping a refused recipient sends afresh: the old record goes, a new operation is prepared and sent', async () => {
  const { handle, calls } = fakeHandle(refused);
  const progress = {};
  const results = await deliverShares([{ handle, friend: { userId: 8 } }], { contentId: '3529', contentType: 'verse_post', owns: () => true,
    progress: (id, state) => { progress[id] = state; } });
  assert.deepEqual(results, [true]);
  assert.equal(calls.clear >= 1, true);
  assert.deepEqual(calls.prepare, [{ friendId: 8, contentId: '3529', contentType: 'verse_post' }]);
  assert.equal(calls.send, 1);
  assert.equal(progress[8].status, 'sent');
});

test('an uncertain record is never cleared or re-sent as new', async () => {
  const { handle, calls } = fakeHandle(uncertain);
  const progress = {};
  const results = await deliverShares([{ handle, friend: { userId: 8 } }], { contentId: '3529', contentType: 'verse_post', owns: () => true,
    progress: (id, state) => { progress[id] = state; } });
  assert.deepEqual(results, [false]);
  assert.equal(calls.prepare.length, 0);
  assert.equal(calls.send, 0);
  assert.equal(progress[8].status, 'failed');
  assert.equal(progress[8].retry, false);
});

test('a fresh share that is refused again shows the try-again state, not a dead end', async () => {
  const { handle } = fakeHandle(null);
  handle.send = async () => { const error = Object.assign(new Error('404'), { response: { status: 404 } });
    // What reliableActions records for an explicit refusal of a first POST.
    const row = handle.get(); Object.assign(row, { state: 'failed', failureStatus: 404 }); throw error; };
  const progress = {};
  await deliverShares([{ handle, friend: { userId: 8 } }], { contentId: '3529', contentType: 'verse_post', owns: () => true,
    progress: (id, state) => { progress[id] = state; } });
  assert.deepEqual(progress[8], { status: 'failed', retry: true, label: REFUSED_SHARE_LABEL });
});
