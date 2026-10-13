import test from 'node:test';
import assert from 'node:assert/strict';
import { createFriendsScrollRestore } from './friendsScrollRestore.js';

function list({ connected = true, height = 535, width = 360, total = 1090, accept = true } = {}) {
  let top = 0;
  const writes = [];
  return { isConnected: connected, clientHeight: height, clientWidth: width, scrollHeight: total, writes,
    get scrollTop() { return top; },
    set scrollTop(value) { writes.push(value); if (accept) top = Math.min(value, this.scrollHeight - this.clientHeight); },
  };
}
const pending = current => createFriendsScrollRestore({ scrollTop: 219, current: current || (() => true) });

test('detached zero-layout node cannot consume the saved 219; live replacement restores it', () => {
  const restore = pending();
  let node = list({ connected: false, height: 0, width: 0, total: 0 });
  assert.equal(restore.restore(() => node), false);
  assert.deepEqual(node.writes, []);
  node = list();
  assert.equal(restore.restore(() => node), true);
  assert.equal(node.scrollTop, 219);
});

test('hidden, short and rejected layouts keep the target pending until it can be applied', () => {
  const restore = pending();
  for (const node of [list({ height: 0 }), list({ total: 600 }), list({ accept: false })]) {
    assert.equal(restore.restore(() => node), false);
  }
  const live = list();
  assert.equal(restore.restore(() => live), true);
  assert.equal(live.scrollTop, 219);
});

test('completion belongs to the live node; a later layout callback cannot undo its user scroll', () => {
  const restore = pending();
  let node = list();
  assert.equal(restore.restore(() => node), true);
  node.scrollTop = 310;
  assert.equal(restore.restore(() => node), true);
  assert.equal(node.scrollTop, 310);
  node = list(); // portal replacement before a user gesture cancels the return
  assert.equal(restore.restore(() => node), true);
  assert.equal(node.scrollTop, 219);
});

test('dismissal/user intent and invalidated session permanently retire pending restoration', () => {
  const cancelled = pending(); cancelled.cancel();
  const node = list();
  assert.equal(cancelled.restore(() => node), false);
  let current = false;
  const stale = pending(() => current);
  assert.equal(stale.restore(() => node), false);
  current = true;
  assert.equal(stale.restore(() => node), false);
  assert.deepEqual(node.writes, []);
});

test('a node replaced during assignment cannot mark its successor restored', () => {
  const restore = pending(), next = list();
  let node = list();
  Object.defineProperty(node, 'scrollTop', { get: () => 219, set: () => { node = next; } });
  assert.equal(restore.restore(() => node), false);
  assert.equal(restore.restore(() => node), true);
  assert.equal(node.scrollTop, 219);
});
