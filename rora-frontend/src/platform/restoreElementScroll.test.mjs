import test from 'node:test';
import assert from 'node:assert/strict';
import { restoreElementScroll } from './restoreElementScroll.js';
import { buildDeepLinkOrigin, deepLinkRestoreState, rememberDeepLinkOrigin, readPendingDeepLinkOrigin, DEEP_LINK_RESTORE_STATE_KEY } from '../main/utils/deepLinkReturn.js';

function element() {
  const node = new EventTarget();
  Object.assign(node, { isConnected: true, scrollTop: 0, clientHeight: 400, scrollHeight: 500, children: [{}] });
  return node;
}
test('waits for a measurable list, then stops observing', () => {
  const node = element(); let callback; let stopped = false;
  class Observer { constructor(fn) { callback = fn; } observe() {} disconnect() { stopped = true; } }
  const cancel = restoreElementScroll(node, 650, { observe: Observer });
  assert.equal(node.scrollTop, 100);
  node.scrollHeight = 1300; callback();
  assert.equal(node.scrollTop, 650); assert.equal(stopped, true);
  node.scrollTop = 720; callback(); assert.equal(node.scrollTop, 720);
  cancel();
});
test('a new gesture cancels restoration; late content cannot overwrite movement', () => {
  const node = element(); let callback;
  class Observer { constructor(fn) { callback = fn; } observe() {} disconnect() {} }
  const cancel = restoreElementScroll(node, 650, { observe: Observer });
  node.dispatchEvent(new Event('touchstart')); node.scrollTop = 45;
  node.scrollHeight = 1800; callback(); assert.equal(node.scrollTop, 45);
  cancel();
});
test('cleanup of a detached route cannot restore onto a replacement element', () => {
  const node = element(); let callback;
  class Observer { constructor(fn) { callback = fn; } observe() {} disconnect() {} }
  const cancel = restoreElementScroll(node, 650, { observe: Observer });
  cancel(); node.scrollHeight = 1800; node.scrollTop = 0; callback();
  assert.equal(node.scrollTop, 0);
});
test('Main shell capture retains precise Hub offset and account scope through exit', () => {
  const store = new Map();
  globalThis.window = { sessionStorage: { getItem: key => store.get(key), setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key) } };
  try {
    const location = { pathname: '/main/verses', state: { openVerseHub: true } };
    rememberDeepLinkOrigin(buildDeepLinkOrigin(location, { scrollY: 418.84, scrollOwner: 'verseHub', accountId: 30 }));
    rememberDeepLinkOrigin(buildDeepLinkOrigin(location, { scrollY: 0 }));
    const origin = readPendingDeepLinkOrigin({ consume: true });
    const restored = deepLinkRestoreState(origin)[DEEP_LINK_RESTORE_STATE_KEY];
    assert.equal(restored.scrollY, 418.84); assert.equal(restored.scrollOwner, 'verseHub'); assert.equal(restored.accountId, '30');
    assert.equal(store.size, 0);
  } finally { delete globalThis.window; }
});
