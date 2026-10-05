// Unit tests for the PROPOSED ownReadEcho.js (exact echo correlation). They
// would replace rora-frontend/src/platform/ownReadEcho.test.mjs with the module.
// The end-to-end proof is backend-logic/tests/messagesReadEcho.pgproof.mjs
// (RORA_READ_ECHO_SERVER=ring RORA_SHARED_CLIENT_VARIANT=proposed).
//
//   node --test backend-logic/tests/fixtures/readEchoProposal/ownReadEcho.test.mjs

import test from "node:test";
import assert from "node:assert/strict";
import { classifyThreadEvent, createOwnReadEchoFold } from "./ownReadEcho.js";

const clockFold = (options = {}) => {
  const clock = { t: 1000 };
  let n = 0;
  return { clock, fold: createOwnReadEchoFold({ windowMs: 30_000, now: () => clock.t, mint: () => `echo-id-${String(++n).padStart(8, "0")}`, ...options }) };
};

test("only the doorbell that carries our read's echo id is folded, once", () => {
  const { fold } = clockFold();
  const id = fold.expect("2");
  assert.equal(classifyThreadEvent(fold, "2", "UPDATE", "someone-elses-ring"), "doorbell", "an edit, a delete, a message or another reader");
  assert.equal(classifyThreadEvent(fold, "2", "UPDATE", null), "doorbell", "a frame without a ring (a server without the protocol)");
  assert.equal(classifyThreadEvent(fold, "2", "UPDATE", id), "echo");
  assert.equal(classifyThreadEvent(fold, "2", "UPDATE", id), "doorbell", "the same id twice is not an echo again");
});

test("order does not matter: the echo may come before or after other doorbells and before the read's answer", () => {
  const { fold } = clockFold();
  const first = fold.expect("2");
  const second = fold.expect("2");
  assert.equal(classifyThreadEvent(fold, "2", "UPDATE", second), "echo", "the later read's echo first");
  assert.equal(classifyThreadEvent(fold, "2", "UPDATE", "edit-ring"), "doorbell");
  assert.equal(classifyThreadEvent(fold, "2", "UPDATE", first), "echo", "then the earlier read's");
});

test("an echo that never comes costs nothing; one that comes after the window is a reread", () => {
  const { clock, fold } = clockFold();
  const lost = fold.expect("2");
  assert.equal(classifyThreadEvent(fold, "2", "UPDATE", "edit-ring"), "doorbell", "nothing is held for a missing echo");
  clock.t += 30_001;
  assert.equal(classifyThreadEvent(fold, "2", "UPDATE", lost), "doorbell", "too late: reread");
});

test("a resync is never folded; ids belong to their conversation; a failed read's id is dropped", () => {
  const { fold } = clockFold();
  const id = fold.expect("2");
  assert.equal(classifyThreadEvent(fold, "2", "RESYNC", id), "resync");
  assert.equal(classifyThreadEvent(fold, "3", "UPDATE", id), "doorbell", "another conversation");
  fold.cancel("2", id);
  assert.equal(classifyThreadEvent(fold, "2", "UPDATE", id), "doorbell", "the read failed: its id cannot ring");
});

test("expired ids are pruned when a new read starts", () => {
  const { clock, fold } = clockFold();
  fold.expect("2"); fold.expect("2");
  clock.t += 30_001;
  fold.expect("2");
  assert.equal(fold.pending(), 1);
});

test("the default ids are random, url-safe and 22 characters", () => {
  const fold = createOwnReadEchoFold();
  const ids = new Set(Array.from({ length: 50 }, () => fold.expect("2")));
  assert.equal(ids.size, 50);
  for (const id of ids) assert.match(id, /^[A-Za-z0-9_-]{22}$/);
});
