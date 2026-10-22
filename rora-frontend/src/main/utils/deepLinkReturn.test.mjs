import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDeepLinkOrigin, createActiveDeepLinkReturn, deepLinkDestinationState,
  deepLinkRestoreState, normalizeDeepLinkOrigin, readPendingDeepLinkOrigin,
  rememberDeepLinkOrigin, resolveDeepLinkOrigin, DEEP_LINK_RESTORE_STATE_KEY,
} from './deepLinkReturn.js';

const start = Date.UTC(2026, 9, 21);
const location = { pathname: '/main/verses', search: '?tab=joined', state: { openVerseHub: true } };
const hub = () => buildDeepLinkOrigin(location, { scrollY: 220, scrollOwner: 'verseHub', accountId: 30 });
function clock(t) {
  let now = start;
  t.mock.method(Date, 'now', () => now);
  return ms => { now = start + ms; };
}

test('an active visit returns its exact origin after 28 minutes, once, with a fresh restoration timestamp', t => {
  const advance = clock(t);
  const incoming = hub();
  const exit = createActiveDeepLinkReturn(resolveDeepLinkOrigin(deepLinkDestinationState(incoming)));
  advance(28 * 60 * 1000);
  // The same bytes are stale as an external handoff, but this mounted visit
  // acquired them while fresh. Main's account check still sees account 30.
  assert.equal(deepLinkRestoreState(incoming), null);
  assert.deepEqual(exit(), {
    path: '/main/verses?tab=joined',
    state: { openVerseHub: true, [DEEP_LINK_RESTORE_STATE_KEY]: {
      focusId: null, scrollY: 220, scrollOwner: 'verseHub', accountId: '30', createdAt: Date.now(),
    } },
  });
  assert.equal(exit(), null);
});

test('ten-minute admission boundary remains exact; a new mount cannot revive a stale handoff', t => {
  const advance = clock(t);
  const origin = hub();
  advance(600000);
  assert.ok(createActiveDeepLinkReturn(origin));
  advance(600001);
  assert.equal(normalizeDeepLinkOrigin(origin), null);
  assert.equal(createActiveDeepLinkReturn(origin), null);
  assert.deepEqual(deepLinkDestinationState(origin), {});
});

test('stale pending handoffs are removed even while a captured visit remains usable', t => {
  const advance = clock(t);
  const values = new Map();
  globalThis.window = { sessionStorage: {
    getItem: key => values.get(key), setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key),
  } };
  t.after(() => { delete globalThis.window; });
  rememberDeepLinkOrigin(hub());
  const exit = createActiveDeepLinkReturn(resolveDeepLinkOrigin());
  advance(600001);
  assert.equal(readPendingDeepLinkOrigin(), null);
  assert.equal(values.size, 0);
  assert.equal(exit().state[DEEP_LINK_RESTORE_STATE_KEY].scrollY, 220);
});

test('capture retains path validation, strips recursive handoffs and cannot relabel the origin account', t => {
  clock(t);
  for (const path of ['', '//elsewhere.example', 'https://elsewhere.example', 'javascript:alert(1)']) {
    assert.equal(createActiveDeepLinkReturn({ ...hub(), path }), null);
  }
  const incoming = hub();
  incoming.state.roraDeepLinkReturn = { path: '/wrong' };
  incoming.state.roraDeepLinkRestore = { scrollY: 0 };
  const exit = createActiveDeepLinkReturn(incoming);
  incoming.accountId = '28'; incoming.path = '/wrong'; incoming.scrollY = 0;
  const destination = exit();
  assert.equal(destination.path, '/main/verses?tab=joined');
  assert.equal(destination.state.roraDeepLinkReturn, undefined);
  assert.equal(destination.state.roraDeepLinkRestore.accountId, '30');
  assert.equal(destination.state.roraDeepLinkRestore.scrollY, 220);
});

test('conversation state and focus target survive a long visit without changing pending-link semantics', t => {
  const advance = clock(t);
  const exit = createActiveDeepLinkReturn(buildDeepLinkOrigin({ pathname: '/main/messages', state: {
    messageThreadReturn: { threadId: 'fixture-thread', anchorId: 'fixture-message' },
  } }, { focusId: 'shared-work', scrollY: 418.84 }));
  advance(2 * 60 * 60 * 1000);
  const destination = exit();
  assert.deepEqual(destination.state.messageThreadReturn, { threadId: 'fixture-thread', anchorId: 'fixture-message' });
  assert.equal(destination.state.roraDeepLinkRestore.focusId, 'shared-work');
  assert.equal(destination.state.roraDeepLinkRestore.scrollY, 418.84);
});
