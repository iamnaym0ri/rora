// Release 2.2.19 (owner item 17): a touch that moved is never a tap, even when the element saw none of its
// touchmoves (a pull to refresh stops them before they reach a tile).
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadDoubleTap, touch } from './doubleTapHarness.mjs';

test('a pull whose touchmoves never arrived is not a tap', () => {
  const env = loadDoubleTap();
  let singles = 0, doubles = 0;
  const tap = env.hook({ onSingleTap: () => singles++, onDoubleTap: () => doubles++ });
  tap.onTouchStart(touch(200, 300));
  tap.onTouchEnd(touch(200, 560)); // 260px down, no touchmove seen
  env.flush();
  assert.equal(singles, 0);
  assert.equal(env.pending(), 0);
  // ...nor is the click a moved touch can still produce.
  tap.onClick({ preventDefault() {} });
  env.flush();
  assert.equal(singles, 0);
  assert.equal(doubles, 0);
});

test('ten pulls in a row open nothing', () => {
  const env = loadDoubleTap();
  let singles = 0;
  const tap = env.hook({ onSingleTap: () => singles++ });
  for (let pull = 0; pull < 10; pull += 1) {
    tap.onTouchStart(touch(207, 380));
    tap.onTouchEnd(touch(207, 640));
    env.advance(1500);
  }
  env.flush();
  assert.equal(singles, 0);
});

test('a single tap still opens, after the double-tap window', () => {
  const env = loadDoubleTap();
  let singles = 0;
  const tap = env.hook({ onSingleTap: () => singles++, maxDelay: 280 });
  tap.onTouchStart(touch(100, 100));
  tap.onTouchEnd(touch(104, 103)); // a finger's wobble is still a tap
  assert.equal(singles, 0);
  env.flush();
  assert.equal(singles, 1);
});

test('a double tap still fires once and cancels the single tap', () => {
  const env = loadDoubleTap();
  let singles = 0, doubles = 0;
  const tap = env.hook({ onSingleTap: () => singles++, onDoubleTap: () => doubles++, maxDelay: 280 });
  tap.onTouchStart(touch(100, 100)); tap.onTouchEnd(touch(100, 100));
  env.advance(120);
  tap.onTouchStart(touch(102, 101)); tap.onTouchEnd(touch(102, 101));
  env.flush();
  assert.equal(doubles, 1);
  assert.equal(singles, 0);
});

test('a touch that reported its own moves is still not a tap (unchanged)', () => {
  const env = loadDoubleTap();
  let singles = 0;
  const tap = env.hook({ onSingleTap: () => singles++ });
  tap.onTouchStart(touch(100, 100));
  tap.onTouchMove(touch(100, 140));
  tap.onTouchEnd(touch(100, 100)); // came back to where it started
  env.flush();
  assert.equal(singles, 0);
});
