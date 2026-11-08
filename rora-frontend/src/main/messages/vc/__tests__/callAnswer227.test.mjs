import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceFunction } from '../../../../../tests/contracts/cpSourceHarness.mjs';
import { callCard, sessionFromCard } from '../lib/callLifecycle.js';
import { isCallAdmissionRefused } from '../lib/vcFormat.js';

const card = { kind: 'call', sessionId: 91, scope: 'main', threadId: '99', status: 'active', canJoin: true, video: true };
function fixture({ canonical = card, account = 30, incomingAccount = 30, failure, boundaryAfter = null } = {}) {
  const order = []; let live = true;
  const attempt = { current: () => live, finish() { order.push('finished'); } };
  const bindings = {
    callSessionRef: { current: null }, callFlightRef: { current: null }, admissionRef: { current: false },
    pendingJoinRef: { current: false }, admissionMediaRef: { current: null },
    selectionRef: { current: { account } }, callContextRef: { current: '' }, callRefusedRef: { current: false },
    isMediaActive: () => true, nativeSessionBoundary: { account: () => account },
    setSelection() {}, setCallRefused() {}, setAdmissionOpen() {}, setVcOverlayOpen: () => order.push('overlay'),
    beginCallAttempt: () => attempt, callCard, sessionFromCard, isCallAdmissionRefused,
    refuseCallAdmission: () => order.push('refused'), setCallNotice: () => order.push('notice'), setCanonicalCard() {},
    setCallSession() {}, setHistoryRevision() {}, normalizeCallFailure: () => ({ message: 'unavailable' }),
    toast: { error() {} }, activeCallThreadId: '99', buildCallScopeParams: () => ({ scope: 'main' }),
    refreshActiveCall: async () => order.push('refresh'), activeCall: { id: 91 }, callSession: null, roomStatus: 'idle',
    axios: {
      get: async () => { order.push('state'); if (boundaryAfter === 'state') live = false; return { data: { call: canonical } }; },
      post: async () => { order.push('join'); if (failure) throw { response: failure }; },
    },
    ensureCallPermissions: async options => { order.push(options); if (boundaryAfter === 'permission') live = false; return { ok: true }; },
    acquireTokenAndConnect: async (_id, _scope, _session, options) => order.push({ connectVideo: options.camEnabled }),
  };
  return { order, bindings, incoming: { account: incomingAccount, sessionId: '91', threadId: '99', video: !canonical?.video } };
}

for (const name of ['answerIncomingCall', 'joinCall']) for (const video of [true, false]) {
  test(`${name}: canonical video=${video}, overlay then state then OS capture then join/token`, async () => {
    const f = fixture({ canonical: { ...card, video } });
    const run = sourceFunction('main/messages/vc/hooks/useCallController.js', name, f.bindings);
    await run(name === 'joinCall' ? { card: { ...card, video: !video } } : f.incoming);
    assert.deepEqual(f.order.slice(0, 5), ['overlay', 'state', { video }, 'join', { connectVideo: video }]);
  });
}
for (const name of ['answerIncomingCall', 'joinCall']) {
  for (const [status, code] of [[400, 'call_ended'], [403, 'call_not_allowed'], [404, 'call_unknown']]) {
    test(`${name}: terminal ${status}/${code} never requests a token or refresh/retry`, async () => {
      const f = fixture({ failure: { status, data: { code } } });
      await sourceFunction('main/messages/vc/hooks/useCallController.js', name, f.bindings)(name === 'joinCall' ? { card } : f.incoming);
      assert.ok(f.order.includes('refused')); assert.equal(f.order.filter(x => x === 'join').length, 1);
      assert.ok(!f.order.some(x => x?.connectVideo != null || x === 'refresh'));
    });
  }
  for (const boundaryAfter of ['state', 'permission']) test(`${name}: departure after ${boundaryAfter} cannot join`, async () => {
    const f = fixture({ boundaryAfter });
    await sourceFunction('main/messages/vc/hooks/useCallController.js', name, f.bindings)(name === 'joinCall' ? { card } : f.incoming);
    assert.ok(!f.order.includes('join'));
  });
}
test('a displayed Answer bound to a former account does not read or capture', async () => {
  const f = fixture({ incomingAccount: 28 });
  await sourceFunction('main/messages/vc/hooks/useCallController.js', 'answerIncomingCall', f.bindings)(f.incoming);
  assert.deepEqual(f.order, []);
});
test('terminal typing does not mistake an outage, wrong status or bare refusal for a receipt', () => {
  for (const response of [undefined, { status: 503, data: { code: 'call_ended' } }, { status: 403, data: {} }]) {
    assert.equal(isCallAdmissionRefused({ response }), false);
  }
});
