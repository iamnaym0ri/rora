import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceFunction } from '../../../../../tests/contracts/cpSourceHarness.mjs';
import { callCard } from '../lib/callLifecycle.js';

test('explicit Video on an existing connected voice session opens the camera; voice/repeated video do not toggle it off', async () => {
  let requests = 0, opened = 0;
  const runtime = { mediaState: { camEnabled: false }, toggleCamera: async () => { requests++; runtime.mediaState.camEnabled = true; } };
  const join = sourceFunction('main/messages/vc/hooks/useCallController.js', 'joinCall', {
    callRefusedRef: { current: false }, roomStatus: 'connected', callSession: { id: 123 },
    setVcOverlayOpen: () => opened++, runtime,
  });
  await join({ camEnabled: false }); assert.equal(requests, 0);
  await join({ camEnabled: true }); await join({ camEnabled: true });
  assert.equal(requests, 1); assert.equal(opened, 3);
});

test('fresh-token retry forwards saved camera and explicit mute, with permission before token', async () => {
  const order = []; let options;
  const attempt = { current: () => true, finish() {} };
  const retry = sourceFunction('main/messages/vc/hooks/useCallController.js', 'retryCallConnection', {
    buildCallScopeParams: () => ({ scope: 'main' }), callSession: { id: 123 }, activeCall: null,
    selectionRef: { current: { threadId: 991 } }, lkSession: { token: 'fixture' },
    pendingJoinRef: { current: false }, callCard,
    axios: { get: async () => { order.push('state'); return { data: { call: { kind: 'call', sessionId: 123, scope: 'main', threadId: 991, status: 'active', canJoin: true } } }; } },
    beginCallAttempt: () => attempt, clearRoomError() {}, runtime: { getMediaIntent: () => ({ micEnabled: false, camEnabled: true }) },
    ensureCallPermissions: async value => { order.push(value); return { ok: true }; },
    acquireTokenAndConnect: async (_id, _scope, _session, value) => { order.push('token'); options = value; return { ok: true }; },
  });
  await retry(); assert.equal(options.camEnabled, true); assert.equal(options.micEnabled, false);
  assert.deepEqual(order, ['state', { audio: false, video: true }, 'token']);
});

test('token-to-room boundary honors explicit mute instead of re-enabling the microphone', async () => {
  let captured;
  const connect = sourceFunction('main/messages/vc/hooks/useCallController.js', 'connectToTokenRoom', {
    setLkSession() {}, setVcOverlayOpen() {}, setCallNotice() {}, setCallSession() {},
    connectRoom: async options => { captured = options; return { ok: true }; },
  });
  await connect({ status: 'ready', wsUrl: 'fixture', token: 'fixture' }, null,
    { micEnabled: false, camEnabled: true, attempt: { current: () => true } });
  assert.equal(captured.micEnabled, false); assert.equal(captured.camEnabled, true);
});
