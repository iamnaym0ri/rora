import test from "node:test";
import assert from "node:assert/strict";
import { createThreadLoadOrder } from "./threadLoadOrder.js";

const rows = (...ids) => ids.map((id) => ({ id }));

test("a since load's new message survives an older full load that lands after it", () => {
  const order = createThreadLoadOrder();
  const full = order.start(); // started before message 3 existed
  const since = order.start(); // the echo's since-fetch brings message 3
  order.added(since, ["3"]);
  assert.equal(order.mayMoveCursor(since), true);
  // The older full load lands last with a snapshot of 1 and 2.
  assert.deepEqual(order.keepAfterFull(full, rows("1", "2", "3"), ["1", "2"]), rows("3"), "message 3 stays");
  assert.equal(order.mayMoveCursor(full), false, "the cursor does not move back to message 2");
});

test("a full load that started after the since load wins, deletions included", () => {
  const order = createThreadLoadOrder();
  const since = order.start();
  order.added(since, ["3"]);
  order.mayMoveCursor(since);
  const full = order.start(); // started after: message 3 was deleted meanwhile
  assert.deepEqual(order.keepAfterFull(full, rows("1", "2", "3"), ["1", "2"]), [], "the deleted message goes");
  assert.equal(order.mayMoveCursor(full), true);
});

test("rows a since load brought are forgotten once a full load covers them", () => {
  const order = createThreadLoadOrder();
  const full1 = order.start();
  const since = order.start();
  order.added(since, ["3"]);
  assert.deepEqual(order.keepAfterFull(full1, rows("1", "3"), ["1"]), rows("3"));
  const full2 = order.start();
  assert.deepEqual(order.keepAfterFull(full2, rows("1", "3"), ["1"]), [], "a newer snapshot without 3 removes it");
});

test("loads in order move the cursor in order; a reset forgets everything", () => {
  const order = createThreadLoadOrder();
  const a = order.start(); const b = order.start();
  assert.equal(order.mayMoveCursor(a), true);
  assert.equal(order.mayMoveCursor(b), true);
  assert.equal(order.mayMoveCursor(a), false, "a lands again later: too old");
  order.added(b, ["9"]);
  order.reset();
  const c = order.start();
  assert.deepEqual(order.keepAfterFull(c, rows("9"), []), [], "another conversation keeps nothing");
  assert.equal(order.mayMoveCursor(1), true, "after a reset any load may set the cursor");
});
