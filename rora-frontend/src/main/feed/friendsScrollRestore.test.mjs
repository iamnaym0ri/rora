import test from 'node:test';
import assert from 'node:assert/strict';
import { createFriendsScrollRestore } from './friendsScrollRestore.js';

function list({ connected = true, height = 535, width = 360, total = 1090, accept = true, maxScrollTop } = {}) {
  let top = 0;
  const writes = [];
  return { isConnected: connected, clientHeight: height, clientWidth: width, scrollHeight: total, maxScrollTop, writes,
    get scrollTop() { return top; },
    set scrollTop(value) { writes.push(value); if (accept) top = Math.min(value, this.maxScrollTop ?? this.scrollHeight - this.clientHeight); },
  };
}
const pending = current => createFriendsScrollRestore({ scrollTop: 219, current: current || (() => true) });

const androidTarget = 10.311111450195312;
const fractionalReturn = () => createFriendsScrollRestore({ scrollTop: androidTarget, current: () => true });

test('Android fractional end position can exceed the integer scroll range', () => {
  const restore = fractionalReturn();
  const node = list({ height: 208, width: 349, total: 218, maxScrollTop: androidTarget });
  assert.equal(restore.restore(() => node), true);
  assert.deepEqual(node.writes, [androidTarget]);
  assert.equal(node.scrollTop, androidTarget);
});

test('a browser-rounded result within one CSS pixel completes without fighting later scrolling', () => {
  const restore = fractionalReturn();
  const node = list({ height: 208, total: 218 });
  assert.equal(restore.restore(() => node), true);
  assert.equal(node.scrollTop, 10);
  node.scrollTop = 4;
  assert.equal(restore.restore(() => node), true);
  assert.equal(node.scrollTop, 4);
  assert.deepEqual(node.writes, [androidTarget, 4]);
});

test('a range short by more than rounding tolerance stays pending without assignment', () => {
  const restore = fractionalReturn();
  const node = list({ height: 208, total: 217, maxScrollTop: androidTarget });
  assert.equal(restore.restore(() => node), false);
  assert.deepEqual(node.writes, []);
  node.scrollHeight = 218;
  assert.equal(restore.restore(() => node), true);
  assert.equal(node.scrollTop, androidTarget);
});

test('rounding eligibility cannot complete a rejected or excessively clamped assignment', () => {
  const restore = fractionalReturn();
  const rejected = list({ height: 208, total: 218, accept: false });
  assert.equal(restore.restore(() => rejected), false);
  assert.deepEqual(rejected.writes, [androidTarget]);
  const clamped = list({ height: 208, total: 218, maxScrollTop: 8 });
  assert.equal(restore.restore(() => clamped), false);
  assert.equal(clamped.scrollTop, 8);
  clamped.maxScrollTop = androidTarget;
  assert.equal(restore.restore(() => clamped), true);
  assert.deepEqual(clamped.writes, [androidTarget, androidTarget]);
  assert.equal(clamped.scrollTop, androidTarget);
});

test('a subpixel target cannot complete at zero just because it falls within rounding tolerance', () => {
  const restore = createFriendsScrollRestore({ scrollTop: 0.311111450195312, current: () => true });
  const node = list({ height: 208, total: 208 });
  assert.equal(restore.restore(() => node), false);
  assert.equal(node.scrollTop, 0);
  node.maxScrollTop = 0.311111450195312;
  assert.equal(restore.restore(() => node), true);
  assert.equal(node.scrollTop, 0.311111450195312);
});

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
