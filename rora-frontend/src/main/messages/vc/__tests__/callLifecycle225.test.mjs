import test from 'node:test';
import assert from 'node:assert/strict';
import { createCallIntents } from '../lib/callIntent.js';
import { callCard, mergeCallTimeline, sessionFromCard } from '../lib/callLifecycle.js';
import { createRecoveryStore } from '../../../../platform/recoveryStore.js';
import { createSessionBoundary } from '../../../../platform/sessionBoundary.js';
import { sourceFunction } from '../../../../../tests/contracts/cpSourceHarness.mjs';
const target = { scope: 'main', threadId: '991', mode: 'vc' };
function fixture() {
  let disk, durable = true, serial = 0;
  const boundary = createSessionBoundary(); boundary.reset(999);
  const store = createRecoveryStore({ storage: { getItem: () => disk, setItem: (_, value) => { disk = value; }, flush: async () => durable } });
  const create = () => createCallIntents({ store, boundary, uuid: () => `intent-${++serial}` });
  return { boundary, store, create, durable: value => { durable = value; } };
}
test('durable unknown intent survives re-instantiation with exact key/target; no TTL eviction', async () => {
  const f = fixture(), first = await f.create().freeze(999, target), second = await f.create().freeze(999, target);
  assert.deepEqual(first, second); assert.equal(f.store.entries(999, 'call-intent:').length, 1);
  assert.equal(f.store.entries(998, 'call-intent:').length, 0);
});
test('new identity only follows a known terminal/rejected intent and deliberate freeze', async () => {
  const f = fixture(), i = f.create(), first = await i.freeze(999, target);
  await i.receipt(999, target, first.operationId, { sessionId: 901 });
  assert.equal((await i.freeze(999, target)).operationId, first.operationId);
  await i.receipt(999, target, first.operationId, { sessionId: 901, terminal: true });
  assert.notEqual((await i.freeze(999, target)).operationId, first.operationId);
});
test('failed checkpoint/account departure prevents dispatch authorization', async () => {
  const f = fixture(); f.durable(false); await assert.rejects(f.create().freeze(999, target));
  f.boundary.reset(998); await assert.rejects(f.create().freeze(999, target));
});
test('card validator rejects different scope/session, malformed lifecycle and terminal join', () => {
  const card = { kind: 'call', scope: 'main', threadId: '991', sessionId: '901', status: 'ended', canJoin: true };
  assert.equal(callCard(card, target, 901).canJoin, false);
  for (const patch of [{ scope: 'verse' }, { threadId: '992' }, { sessionId: '902' }, { status: 'unknown' }, { lifecycle: { version: 2, state: 'ringing', serverNow: 'bad' } }]) assert.equal(callCard({ ...card, ...patch }, target, 901), null);
  assert.equal(sessionFromCard(card).id, '901');
});
test('timeline merges canonical cards without modifying messages or duplicate message ids', () => {
  const messages = [{ id: '901', body: 'message', createdAt: '2026-11-05T00:00:02Z' }];
  const calls = [{ sessionId: '901', startedAt: '2026-11-05T00:00:01Z' }];
  const merged = mergeCallTimeline(messages, calls);
  assert.equal(merged[0].call, calls[0]); assert.equal(merged[1].message, messages[0]); assert.equal(messages[0].kind, undefined);
});
function startHarness(f, http, { permission = async () => ({ ok: true }), current = () => true } = {}) {
  const notices = [], active = [], exited = [], intents = f.create();
  const callback = sourceFunction('main/messages/vc/hooks/useCallController.js', 'startCall', {
    activeCallThreadId: '991', buildCallScopeParams: () => ({ scope: 'main' }),
    beginCallAttempt: () => ({ current, finish() {} }), nativeSessionBoundary: f.boundary,
    ensureCallPermissions: permission,
    callSessionRef: { current: null }, admissionRef: { current: false }, pendingJoinRef: { current: false }, admissionMediaRef: { current: null },
    setAdmissionOpen() {}, setVcOverlayOpen() {},
    intents, axios: http, callCard, sessionFromCard, setCallSession() {}, setHistoryRevision() {},
    setCallNotice: value => notices.push(value), setExitReceipt: value => exited.push(value),
    selectionRef: { current: { returnTo: { path: '/main/messages' } } },
    acquireTokenAndConnect: async () => { throw Error('Must not connect'); }, refreshActiveCall: async () => {},
    isCallAdmissionRefused: () => false, refuseCallAdmission() {}, normalizeCallFailure: () => ({ message: 'unknown' }),
    setActiveCall: value => active.push(value), toast: { error() {} },
  });
  return { callback, notices, active, exited };
}

test('native permission refusal prevents create and durable intent allocation; video asks for both', async () => {
  const f = fixture(), sent = [], requested = [];
  const harness = startHarness(f, { post: (...args) => sent.push(args) }, {
    permission: async args => { requested.push(args); return { ok: false, message: 'Camera or microphone access is off.' }; },
  });
  await harness.callback({ camEnabled: true });
  assert.deepEqual(requested, [{ video: true }]); assert.equal(sent.length, 0);
  assert.equal(f.store.entries(999, 'call-intent:').length, 0); assert.match(harness.notices.at(-1), /access is off/);
});

test('permission answer after background/account departure cannot create or join', async () => {
  const f = fixture(), sent = []; let finish, current = true;
  const harness = startHarness(f, { post: (...args) => sent.push(args) }, {
    permission: () => new Promise(resolve => { finish = resolve; }), current: () => current,
  });
  const pending = harness.callback(); current = false; finish({ ok: true }); await pending;
  assert.equal(sent.length, 0); assert.equal(f.store.entries(999, 'call-intent:').length, 0);
});
test('actual start: lost create response replays same durable intent; ended receipt never joins', async () => {
  const f = fixture(), sent = []; let fail = true;
  const http = { post: async (url, body) => { sent.push({ url, body }); if (fail) throw Error('lost'); return { data: { session: { id: 901, status: 'ended' } } }; } };
  await startHarness(f, http).callback(); fail = false;
  const second = startHarness(f, http); await second.callback();
  assert.equal(sent.length, 2); assert.deepEqual(sent[0], sent[1]); assert.equal(second.exited[0].sessionId, 901);
});
test('actual start: a known session reads canonical status first; 404/503 never creates', async () => {
  for (const status of [404, 503]) {
    const f = fixture(), i = f.create(), intent = await i.freeze(999, target), posts = [];
    await i.receipt(999, target, intent.operationId, { sessionId: 901 });
    const harness = startHarness(f, { get: async () => { throw { response: { status } }; }, post: (...args) => posts.push(args) });
    await harness.callback(); assert.equal(posts.length, 0); assert.equal(harness.exited.length, 0);
  }
});
test('actual competing intent conflict offers explicit Join without joining or connecting', async () => {
  const f = fixture(), sent = [];
  const harness = startHarness(f, { post: async url => { sent.push(url); throw { response: { status: 409, data: { code: 'call_already_active', session: { id: 902 } } } }; } });
  await harness.callback(); assert.deepEqual(sent, ['/rora/main/calls/create']); assert.equal(harness.active[0].id, 902);
  assert.match(harness.notices.at(-1), /Choose Join/);
});

test('confirmed session ending retires only its own intent, never a newer session', async () => {
  const f = fixture(), i = f.create(), first = await i.freeze(999, target);
  await i.receipt(999, target, first.operationId, { sessionId: 901 });
  await i.complete(999, target, 902);
  assert.equal((await i.freeze(999, target)).operationId, first.operationId);
  await i.complete(999, target, 901);
  assert.notEqual((await i.freeze(999, target)).operationId, first.operationId);
});
