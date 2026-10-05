import test from 'node:test';
import assert from 'node:assert/strict';
import { handlePushTap, readTapPayload, rememberTap, __resetTapMemory, PUSH_PAYLOAD_VERSION } from './pushTap.js';
import { createSessionBoundary } from './sessionBoundary.js';

const TAG = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const OTHER_TAG = '00112233445566778899aabbccddeeff';

const push = (overrides = {}) => ({ data: { v: PUSH_PAYLOAD_VERSION, e: '9001', a: TAG, c: 'mentions', ...overrides } });

function harness(overrides = {}) {
  const calls = { navigated: [], held: [], resolved: [], notices: [] };
  return {
    calls,
    deps: {
      attachmentTag: () => TAG,
      refreshUser: async () => ({ id: 11 }),
      resolveTap: async (ref) => { calls.resolved.push(ref); return { destination: '/verse/quiet-room' }; },
      navigate: async (path) => { calls.navigated.push(path); return true; },
      holdPending: (ref) => { calls.held.push(ref); },
      notify: (message) => { calls.notices.push(message); },
      ...overrides,
    },
  };
}

test('a payload is read strictly, or not at all', () => {
  assert.deepEqual(readTapPayload({ v: '1', e: '12', a: TAG }), { ok: true, eventRef: '12', tag: TAG });

  // v2 (a conversation notification, contract v2) taps exactly like v1.
  assert.deepEqual(readTapPayload({ v: '2', e: '12', a: TAG, g: 'f'.repeat(32), n: '3', s: '0' }), { ok: true, eventRef: '12', tag: TAG });
  // A payload from a newer server. Guessing at an unknown shape is how a
  // client starts routing on fields it does not understand.
  assert.equal(readTapPayload({ v: '3', e: '12', a: TAG }).reason, 'unsupported_version');
  assert.equal(readTapPayload({ v: '1', e: 'not-a-number', a: TAG }).reason, 'malformed');
  assert.equal(readTapPayload({ v: '1', e: '12', a: 'nope' }).reason, 'malformed');
  assert.equal(readTapPayload({ v: '1', e: '../admin', a: TAG }).reason, 'malformed');
  assert.equal(readTapPayload(null).reason, 'malformed');
  assert.equal(readTapPayload('a string').reason, 'malformed');
});

test('a tap asks Rora where to go; the payload never says', async () => {
  __resetTapMemory();
  const h = harness();
  const outcome = await handlePushTap(push(), h.deps);

  assert.equal(outcome, 'navigated');
  assert.deepEqual(h.calls.resolved, ['9001'], 'the opaque reference is what is presented');
  assert.deepEqual(h.calls.navigated, ['/verse/quiet-room'], 'the destination comes back from the server');
});

test("a notification for the previous account on this phone is ignored, not routed", async () => {
  __resetTapMemory();
  // The device holds account B's binding; the push was queued for A.
  const h = harness({ attachmentTag: () => OTHER_TAG });
  const outcome = await handlePushTap(push(), h.deps);

  assert.equal(outcome, 'ignored_other_account');
  assert.deepEqual(h.calls.navigated, [], 'never applied to the wrong inbox');
  assert.deepEqual(h.calls.resolved, [], 'and never even resolved');
  assert.deepEqual(h.calls.held, [], 'and not held for later, because it will never be ours');
});

test('a duplicate tap navigates exactly once', async () => {
  __resetTapMemory();
  const h = harness();
  assert.equal(await handlePushTap(push(), h.deps), 'navigated');
  // Both platforms can deliver the same tap again across a cold start.
  assert.equal(await handlePushTap(push(), h.deps), 'duplicate');
  assert.equal(h.calls.navigated.length, 1);
});

test('a tap arriving before the session resolves is held, then replayed', async () => {
  __resetTapMemory();
  const signedOut = harness({ refreshUser: async () => null });
  assert.equal(await handlePushTap(push(), signedOut.deps), 'pending');
  assert.deepEqual(signedOut.calls.held, ['9001']);
  assert.deepEqual(signedOut.calls.navigated, []);

  // The same notification, once someone is signed in.
  const signedIn = harness();
  assert.equal(await handlePushTap(push(), signedIn.deps), 'navigated');
  assert.deepEqual(signedIn.calls.navigated, ['/verse/quiet-room']);
});

test('a cold start with no registration yet holds the tap rather than dropping it', async () => {
  __resetTapMemory();
  const h = harness({ attachmentTag: () => null });
  assert.equal(await handlePushTap(push(), h.deps), 'pending');
  assert.deepEqual(h.calls.held, ['9001']);
});

test('a failed resolve does not consume a legitimate tap', async () => {
  __resetTapMemory();
  const offline = harness({ resolveTap: async () => { throw new Error('network'); } });
  assert.equal(await handlePushTap(push(), offline.deps), 'retry');
  assert.deepEqual(offline.calls.held, ['9001'], 'held for the next foreground');

  // And the retry works, because the tap was never marked handled.
  const later = harness();
  assert.equal(await handlePushTap(push(), later.deps), 'navigated');
});

test('a notification that is gone says so truthfully and discloses nothing', async () => {
  __resetTapMemory();
  const notFound = Object.assign(new Error('gone'), { response: { status: 404 } });
  const h = harness({ resolveTap: async () => { throw notFound; } });

  assert.equal(await handlePushTap(push(), h.deps), 'unavailable');
  assert.deepEqual(h.calls.navigated, [], 'terminal refusal does not dispatch');
  assert.equal(h.calls.notices.length, 1);
  // Expired, moderated away, deleted and never-yours all read the same.
  assert.ok(!/deleted|removed|moderat|expired|blocked/i.test(h.calls.notices[0]));
  // A 404 IS terminal: this notification is not coming back.
  assert.equal(await handlePushTap(push(), h.deps), 'duplicate');
});

test('the dedupe memory is bounded and never becomes a read-receipt store', async () => {
  __resetTapMemory();
  for (let i = 0; i < 80; i += 1) rememberTap(String(i), TAG);
  // Oldest entries fall out rather than the set growing without limit.
  const h = harness();
  const outcome = await handlePushTap({ data: { v: PUSH_PAYLOAD_VERSION, e: '0', a: TAG } }, h.deps);
  assert.equal(outcome, 'navigated', 'an entry old enough to be evicted may navigate again');
});

test('an account change invalidates a registration in flight', () => {
  // The controller captures a generation before registering and re-checks it
  // after every await; this is the contract it relies on.
  const boundary = createSessionBoundary();
  const generation = boundary.capture();
  let torndown = 0;
  boundary.register(() => { torndown += 1; });

  assert.equal(boundary.current(generation), true);
  boundary.reset(22);
  assert.equal(boundary.current(generation), false, 'a token callback under the old account must be dropped');
  assert.equal(torndown, 1, 'listeners are cleaned up through the boundary, not a second mechanism');
});

test('the client payload version matches the server contract', async () => {
  // The two constants are declared in different runtimes and drift silently.
  const backend = await import('../../../backend-logic/pushArch/pushContract.js');
  assert.equal(PUSH_PAYLOAD_VERSION, String(backend.PUSH_PAYLOAD_VERSION));
});
