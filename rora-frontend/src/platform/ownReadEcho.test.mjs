import test from "node:test";
import assert from "node:assert/strict";
import { createOwnReadEchoFold } from "./ownReadEcho.js";

test("the doorbell right after our own read is folded, once", () => {
  let clock = 1000;
  const fold = createOwnReadEchoFold({ windowMs: 1500, now: () => clock });
  fold.expect("2");
  clock += 400;
  assert.equal(fold.consume("2"), true, "the echo");
  assert.equal(fold.consume("2"), false, "a second doorbell is a real change");
});

test("nothing is folded without a read, for another thread, or after the window", () => {
  let clock = 1000;
  const fold = createOwnReadEchoFold({ windowMs: 1500, now: () => clock });
  assert.equal(fold.consume("2"), false);
  fold.expect("2");
  assert.equal(fold.consume("3"), false, "another conversation");
  clock += 1600;
  assert.equal(fold.consume("2"), false, "too late to be the echo");
});

test("a failed read expects no echo", () => {
  const fold = createOwnReadEchoFold();
  fold.expect(2);
  fold.cancel(2);
  assert.equal(fold.consume("2"), false);
});
