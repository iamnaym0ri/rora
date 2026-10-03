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
