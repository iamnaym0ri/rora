import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FULL_ZOOM, clampFullZoom, zoomAbout, isFullViewExitSwipe } from '../src/blocks/features/showcase/useShowcaseFullZoom.js';

// A 384×216 work on a 384×832 phone stage (owner, 25 Oct: the full view zooms).
const BOX = { width: 384, height: 216, boxW: 384, boxH: 832 };

test('only a deliberate right swipe exits; vertical, left, short and cancelled gestures do not', () => {
  const start = { x: 100, y: 200 };
  assert.equal(isFullViewExitSwipe(start, { x: 190, y: 210 }), true);
  for (const end of [{ x: 171, y: 200 }, { x: 20, y: 200 }, { x: 190, y: 300 }]) {
    assert.equal(isFullViewExitSwipe(start, end), false);
  }
  assert.equal(isFullViewExitSwipe({ ...start, cancelled: true }, { x: 300, y: 200 }), false);
  assert.equal(isFullViewExitSwipe(null, { x: 300, y: 200 }), false);
});

test('a full-screen work zooms between 1× and 5× and never leaves its own edges', () => {
  assert.deepEqual(clampFullZoom({ scale: 0.4, x: 90, y: -40 }, BOX), { scale: 1, x: 0, y: 0 });
  assert.equal(clampFullZoom({ scale: 9, x: 0, y: 0 }, BOX).scale, FULL_ZOOM.MAX);
  // At 4× the work is 1536×864: it may move 576px sideways and 16px up or down.
  assert.deepEqual(clampFullZoom({ scale: 4, x: 900, y: -100 }, BOX), { scale: 4, x: 576, y: -16 });
  assert.deepEqual(clampFullZoom({ scale: 4, x: -120, y: 10 }, BOX), { scale: 4, x: -120, y: 10 });
});

test('zooming keeps the point under the fingers or the tap where it was', () => {
  const at = { x: -92, y: -116 };
  const view = zoomAbout({ scale: 1, x: 0, y: 0 }, FULL_ZOOM.DOUBLE_TAP, at, at);
  assert.deepEqual(view, { scale: 2.5, x: 138, y: 174 });
  // The content point under `at` before and after: (at - t) / s.
  assert.equal((at.x - view.x) / view.scale, at.x);
  // A pinch that also moves its midpoint carries the work with it.
  const moved = zoomAbout({ scale: 2, x: 10, y: 0 }, 3, { x: 0, y: 0 }, { x: 30, y: 0 });
  assert.deepEqual(moved, { scale: 3, x: 45, y: 0 });
});
