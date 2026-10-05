import test from "node:test";
import assert from "node:assert/strict";
import { classifyThreadEvent, createOwnReadEchoFold } from "./ownReadEcho.js";

const clockFold = () => {
  const clock = { t: 1000 };
  return { clock, fold: createOwnReadEchoFold({ windowMs: 1500, now: () => clock.t }) };
};

test("the doorbell right after our own read is the echo, once", () => {
  const { clock, fold } = clockFold();
  fold.expect("2");
  clock.t += 400;
  assert.equal(classifyThreadEvent(fold, "2", "UPDATE"), "echo");
  assert.equal(classifyThreadEvent(fold, "2", "UPDATE"), "doorbell", "a second doorbell is a real change");
});

test("a new message ringing before the echo is still fetched, and the echo then rereads", () => {
  // Order on the wire: our read is sent, a second incoming message rings,
  // then our read's own echo rings. The first ring is taken for the echo but
  // fetches what is newer than the cursor, which is that message; the real
  // echo rereads everything, so nothing is lost either way.
  const { clock, fold } = clockFold();
  fold.expect("2");
  clock.t += 200;
  assert.equal(classifyThreadEvent(fold, "2", "UPDATE"), "echo", "since-fetch: the new message arrives");
  clock.t += 300;
  assert.equal(classifyThreadEvent(fold, "2", "UPDATE"), "doorbell", "full reread");
});

test("a resync is never folded and leaves the expected echo armed", () => {
  const { clock, fold } = clockFold();
  fold.expect("2");
  assert.equal(classifyThreadEvent(fold, "2", "RESYNC"), "resync");
  clock.t += 300;
  assert.equal(classifyThreadEvent(fold, "2", "UPDATE"), "echo");
});

test("nothing is folded without a read, for another thread, after the window, or after a failed read", () => {
  const { clock, fold } = clockFold();
  assert.equal(classifyThreadEvent(fold, "2", "UPDATE"), "doorbell");
  fold.expect("2");
  assert.equal(classifyThreadEvent(fold, "3", "UPDATE"), "doorbell", "another conversation");
  clock.t += 1600;
  assert.equal(classifyThreadEvent(fold, "2", "UPDATE"), "doorbell", "too late to be the echo");
  fold.expect(2);
  fold.cancel(2);
  assert.equal(classifyThreadEvent(fold, "2", "UPDATE"), "doorbell", "the read failed: no echo expected");
});

// 8B round 3: a Main doorbell carries no kind, so a fold is only right when
// the server confirms the read moved the mark (the read answer's `changed`).

test("a read confirmed to have moved the mark keeps its fold, whichever lands first", () => {
  const { clock, fold } = clockFold();
  fold.expect("2");
  clock.t += 100;
  assert.equal(classifyThreadEvent(fold, "2", "UPDATE"), "echo", "the echo lands before the read's answer");
  assert.equal(fold.settle("2", true), false, "confirmed: nothing to reread");
  fold.expect("2");
  assert.equal(fold.settle("2", true), false, "the answer lands first");
  clock.t += 100;
  assert.equal(classifyThreadEvent(fold, "2", "UPDATE"), "echo", "then the echo is folded");
});

test("an unconfirmed read rereads a doorbell it already folded: it may have been an edit or a delete", () => {
  for (const moved of [false, undefined]) {
    const { clock, fold } = clockFold();
    fold.expect("2");
    clock.t += 100;
    assert.equal(classifyThreadEvent(fold, "2", "UPDATE"), "echo");
    assert.equal(fold.settle("2", moved), true, `moved ${String(moved)}: the folded doorbell is reread`);
    assert.equal(fold.settle("2", moved), false, "only once");
  }
});

test("an unconfirmed read closes the window: a doorbell after its answer is a full reread", () => {
  const { clock, fold } = clockFold();
  fold.expect("2");
  assert.equal(fold.settle("2", false), false, "nothing folded yet");
  clock.t += 100;
  assert.equal(classifyThreadEvent(fold, "2", "UPDATE"), "doorbell");
});

test("a failed read rereads a doorbell it folded, and a new read starts clean", () => {
  const { clock, fold } = clockFold();
  fold.expect("2");
  clock.t += 100;
  assert.equal(classifyThreadEvent(fold, "2", "UPDATE"), "echo");
  assert.equal(fold.cancel("2"), true);
  fold.expect("2");
  assert.equal(fold.settle("2", false), false, "the earlier fold belonged to the earlier read");
});

test("window edges: folded at exactly the window, not one millisecond after", () => {
  const { clock, fold } = clockFold();
  fold.expect("2");
  clock.t += 1500;
  assert.equal(classifyThreadEvent(fold, "2", "UPDATE"), "echo");
  fold.expect("2");
  clock.t += 1501;
  assert.equal(classifyThreadEvent(fold, "2", "UPDATE"), "doorbell");
  assert.equal(fold.settle("2", false), false, "an expired window folded nothing");
});
