import test from "node:test";
import assert from "node:assert/strict";
import { afterSteadyFrame } from "./motionPreference.js";

// Refinement list 03 (owner, I2): an animation waits for steady frames, so its first frames are drawn.

function frames(times) {
  const queue = [];
  const win = { requestAnimationFrame: (fn) => { queue.push(fn); return queue.length; }, cancelAnimationFrame: () => {} };
  const run = () => { for (const time of times) { const fn = queue.shift(); if (!fn) return; fn(time); } };
  return { win, run, pending: () => queue.length };
}

test("it starts on the first frame that follows its previous one closely", () => {
  const { win, run } = frames([1000, 1050, 1067, 1083]);
  const started = [];
  afterSteadyFrame((time) => started.push(time), { win });
  run();
  assert.deepEqual(started, [1067], "the 50 ms frame (a heavy mount) is waited out");
});

test("it starts at the latest after maxMs, and can be cancelled", () => {
  const slow = frames([1000, 1060, 1120, 1180, 1240]);
  const started = [];
  afterSteadyFrame((time) => started.push(time), { win: slow.win, maxMs: 200 });
  slow.run();
  assert.deepEqual(started, [1240]);
  const cancelled = frames([1000, 1016]);
  const none = [];
  const cancel = afterSteadyFrame((time) => none.push(time), { win: cancelled.win });
  cancel();
  cancelled.run();
  assert.deepEqual(none, []);
});

test("without animation frames it starts at once", () => {
  let started = 0;
  afterSteadyFrame(() => { started += 1; }, { win: {} });
  assert.equal(started, 1);
});
