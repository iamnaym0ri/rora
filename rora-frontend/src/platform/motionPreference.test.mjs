import test from "node:test";
import assert from "node:assert/strict";
import { exitMs, prefersReducedMotion, REDUCED_FADE_MS, REDUCED_MOTION_QUERY, slideMs } from "./motionPreference.js";

// Reduced motion (8B Main closure): the half of it that JavaScript moves.
const windowWith = (matches) => ({ matchMedia: (query) => ({ matches: query === REDUCED_MOTION_QUERY && matches }) });

test("reads prefers-reduced-motion, and is off whenever it cannot tell", () => {
  assert.equal(prefersReducedMotion(windowWith(true)), true);
  assert.equal(prefersReducedMotion(windowWith(false)), false);
  assert.equal(prefersReducedMotion(null), false, "no window (tests, server rendering)");
  assert.equal(prefersReducedMotion({}), false, "no matchMedia");
  assert.equal(prefersReducedMotion({ matchMedia: () => { throw new Error("blocked"); } }), false);
});

test("with motion allowed every duration is exactly the default", () => {
  for (const ms of [0, 160, 220, 260, 300]) {
    assert.equal(slideMs(ms, false), ms);
    assert.equal(exitMs(ms, false), ms);
  }
});

test("with motion reduced nothing slides, and an overlay leaves within the short fade", () => {
  assert.equal(slideMs(220, true), 0);
  assert.equal(exitMs(260, true), REDUCED_FADE_MS);
  assert.equal(exitMs(120, true), 120, "never longer than the default");
  assert.equal(REDUCED_FADE_MS, 160);
});
