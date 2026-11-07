import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceFunction } from './cpSourceHarness.mjs';
import { callCard } from '../../src/main/messages/vc/lib/callLifecycle.js';

const tick = () => new Promise(resolve => setImmediate(resolve));
function history({ enabled = true, hidden = false, answer } = {}) {
  const calls = [], timers = new Map(), events = new Map(), cleanups = [];
  let state, next = 0, generation = 1, active = true, activity;
  const document = { visibilityState: hidden ? 'hidden' : 'visible',
    addEventListener: (name, callback) => events.set(name, callback), removeEventListener: name => events.delete(name) };
  const hook = sourceFunction('main/messages/vc/hooks/useCallHistory.js', 'useCallHistory', {
    useRef: current => ({ current }), useEffect: fn => cleanups.push(fn()),
    useState: value => { state = value; return [state, fn => { state = typeof fn === 'function' ? fn(state) : fn; }]; },
    nativeSessionBoundary: { account: () => 999, capture: () => generation, current: g => g === generation, onReset: () => () => {} },
    axios: { get: async (url, config) => { calls.push({ url, config }); return { data: answer ? await answer() : { available: true, calls: [], pagination: { hasMore: false } } }; } },
    setTimeout: (fn, ms) => { const id = ++next; timers.set(id, { fn, ms }); return id; }, clearTimeout: id => timers.delete(id),
    document, callCard, isMediaActive: () => active,
    observeMediaActivity: fn => { activity = fn; fn(active); return () => { activity = null; }; },
  });
  hook({ scope: 'main', threadId: '991' }, enabled, 0, 999);
  return { calls, timers, background: value => { active = !value; activity?.(active); }, state: () => state, invalidate: () => generation++,
    hide: value => { document.visibilityState = value ? 'hidden' : 'visible'; events.get('visibilitychange')?.(); },
    stop: () => cleanups.forEach(fn => fn?.()) };
}
test('completed history has a sixty-second cadence, with no immediate duplicate', async () => {
  const h = history(); await tick(); assert.equal(h.calls.length, 1);
  assert.deepEqual([...h.timers.values()].map(x => x.ms), [60000]); h.stop(); assert.equal(h.timers.size, 0);
});
test('active history refreshes more often without changing server join authority', async () => {
  const h = history({ answer: () => ({ available: true, calls: [{ kind: 'call', sessionId: '8', scope: 'main', threadId: '991', status: 'active', canJoin: false }], pagination: { hasMore: false } }) });
  await tick(); assert.equal([...h.timers.values()][0].ms, 15000); assert.equal(h.state().cards[0].canJoin, false); h.stop();
});
test('closed or hidden consumers issue no history requests', async () => {
  for (const args of [{ enabled: false }, { hidden: true }]) { const h = history(args); await tick(); assert.equal(h.calls.length, 0); assert.equal(h.timers.size, 0); h.stop(); }
});
test('unmount aborts the transport; late data cannot update or schedule', async () => {
  let finish; const h = history({ answer: () => new Promise(resolve => { finish = resolve; }) });
  await tick(); h.stop(); assert.equal(h.calls[0].config.signal?.aborted, true);
  finish({ available: true, calls: [], pagination: { hasMore: false } }); await tick(); assert.equal(h.timers.size, 0);
});
test('fast foreground return waits for cancellation, then revalidates immediately', async () => {
  let finish; const h = history({ answer: () => new Promise(resolve => { finish = resolve; }) });
  await tick(); h.hide(true); h.hide(false); assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].config.signal?.aborted, true);
  finish({ available: true, calls: [], pagination: { hasMore: false } }); await tick();
  assert.equal([...h.timers.values()][0].ms, 0); assert.equal(h.state().busy, false); h.stop();
});
test('account generation loss cannot publish an earlier history response', async () => {
  let finish; const h = history({ answer: () => new Promise(resolve => { finish = resolve; }) });
  await tick(); h.invalidate(); finish({ available: true, calls: [{ kind: 'call', sessionId: '8', scope: 'main', threadId: '991', status: 'active', canJoin: true }], pagination: { hasMore: false } });
  await tick(); assert.deepEqual(h.state().cards, []); assert.equal(h.timers.size, 0); h.stop();
});
test('history failure backs off and never grants a join', async () => {
  const h = history({ answer: () => { throw Error('untrusted fixture error'); } }); await tick();
  assert.equal([...h.timers.values()][0].ms, 60000); assert.equal(h.state().error, 'Call history is unavailable. Try again.'); assert.deepEqual(h.state().cards, []); h.stop();
});

test('native background stops reads even when the document stays visible', async () => {
  const h = history(); await tick(); h.background(true); assert.equal(h.timers.size, 0);
  h.background(false); await tick(); assert.equal(h.calls.length, 2); h.stop();
});
