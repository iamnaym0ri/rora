// contracts/messageCursor.js: the (created_at, id) "since" cursor of Main and
// Look Into conversations. The behaviour on real PostgreSQL is proven in
// messagesSinceCursor.pgproof.mjs; this pins the filter the query receives.
//
//   node --test tests/messageCursor.test.mjs

import test from "node:test";
import assert from "node:assert/strict";
import { afterMessageCursor, beforeMessageCursor, parseMessageCursor } from "../roraArch/contracts/messageCursor.js";

function recorder() {
  const calls = [];
  const query = {
    gt(column, value) { calls.push(["gt", column, value]); return query; },
    lt(column, value) { calls.push(["lt", column, value]); return query; },
    or(filter) { calls.push(["or", filter]); return query; },
  };
  return { query, calls };
}

test("a cursor is split at its last bar", () => {
  assert.deepEqual(parseMessageCursor("2026-10-03T21:31:41.986+00:00|5000051"), { ts: "2026-10-03T21:31:41.986+00:00", id: "5000051" });
  assert.deepEqual(parseMessageCursor("2026-10-03T21:31:41.986Z"), { ts: "2026-10-03T21:31:41.986Z", id: null });
  assert.equal(parseMessageCursor(""), null);
  assert.equal(parseMessageCursor(null), null);
});

test("a cursor with a timestamp and an id selects what follows it in (created_at, id) order", () => {
  const { query, calls } = recorder();
  afterMessageCursor(query, { ts: "2026-10-03T21:31:41.986+00:00", id: "5000051" }, { id: "bigint" });
  assert.deepEqual(calls, [["or", 'created_at.gt."2026-10-03T21:31:41.986+00:00",and(created_at.eq."2026-10-03T21:31:41.986+00:00",id.gt.5000051)']]);
});

test("Look Into ids are uuids; microseconds and Z timestamps are accepted", () => {
  const { query, calls } = recorder();
  afterMessageCursor(query, { ts: "2026-10-03T21:31:41.123456Z", id: "0b6f6c1e-8a4f-4c0e-9f1d-2a7d3c9b1e55" }, { id: "uuid" });
  assert.deepEqual(calls, [["or", 'created_at.gt."2026-10-03T21:31:41.123456Z",and(created_at.eq."2026-10-03T21:31:41.123456Z",id.gt.0b6f6c1e-8a4f-4c0e-9f1d-2a7d3c9b1e55)']]);
});

test("without a usable id the comparison is the one it always was", () => {
  for (const cursor of [
    { ts: "2026-10-03T21:31:41.986+00:00", id: null },            // a bare timestamp
    { ts: "2026-10-03T21:31:41.986+00:00", id: "12,id.gt.0" },     // PostgREST syntax in the id
    { ts: "2026-10-03T21:31:41.986+00:00", id: "0b6f6c1e" },       // not this table's id shape
    { ts: 'x",or(id.gt.0)', id: "5" },                             // not a timestamp
  ]) {
    const { query, calls } = recorder();
    afterMessageCursor(query, cursor, { id: "bigint" });
    assert.deepEqual(calls, [["gt", "created_at", cursor.ts]], JSON.stringify(cursor));
  }
});

test("an unknown id type is a programming error", () => {
  assert.throws(() => afterMessageCursor(recorder().query, { ts: "2026-10-03T21:31:41Z", id: "1" }, { id: "text" }), /unknown message id type/);
});

test("older history compares the timestamp and numeric id without dropping microseconds", () => {
  const { query, calls } = recorder();
  beforeMessageCursor(query, parseMessageCursor("2026-10-03T21:31:41.123456+00:00|1000000"));
  assert.deepEqual(calls, [["or", 'created_at.lt."2026-10-03T21:31:41.123456+00:00",and(created_at.eq."2026-10-03T21:31:41.123456+00:00",id.lt.1000000)']]);
});

test("legacy older timestamps and malformed ids keep the safe scalar filter", () => {
  for (const id of [null, "12,id.lt.0", "0b6f6c1e"]) {
    const { query, calls } = recorder();
    beforeMessageCursor(query, { ts: "2026-10-03T21:31:41.986Z", id });
    assert.deepEqual(calls, [["lt", "created_at", "2026-10-03T21:31:41.986Z"]]);
  }
  const { query, calls } = recorder();
  beforeMessageCursor(query, { ts: 'x",or(id.lt.0)', id: "5" });
  assert.deepEqual(calls, [["lt", "created_at", 'x",or(id.lt.0)']]);
});
