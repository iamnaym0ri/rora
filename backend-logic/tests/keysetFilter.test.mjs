// #1405: the composite keyset filter the takedown readers send to PostgREST.
import { expect, test } from "vitest";
import { keysetAfter, quotePostgrestValue, readAllAfter } from "../shared/keysetFilter.js";
import { createMemoryTables, logicTree } from "./helpers/memoryTables.mjs";

test("strictly after a tuple: (a > x) OR (a = x AND b > y) OR ..., every value double-quoted with PostgREST's escapes", () => {
  expect(keysetAfter(["due_at", "reference"], { due_at: "2026-11-01T12:00:00+00:00", reference: "TD-ABCDEFGH23" }))
    .toBe('due_at.gt."2026-11-01T12:00:00+00:00",and(due_at.eq."2026-11-01T12:00:00+00:00",reference.gt."TD-ABCDEFGH23")');
  expect(quotePostgrestValue('a,b.c:(d)"e\\f')).toBe('"a,b.c:(d)\\"e\\\\f"');
  expect(quotePostgrestValue(new Date("2026-11-01T12:00:00Z"))).toBe('"2026-11-01T12:00:00.000Z"');
  for (const [cols, row] of [[["a b"], { "a b": 1 }], [[], {}], [["a", "b"], { a: 1 }], [["a"], null]]) expect(() => keysetAfter(cols, row)).toThrow();
});

test("the predicate selects exactly the rows after the cursor in the column order, including values with reserved characters", () => {
  // Rows in byte order of (bucket, object_key, source_table, source_id); keys carry PostgREST's reserved characters.
  const rows = [["b", "x/1.jpg", "t", "1"], ["b", "x/1.jpg", "t", "2"], ["b", "x:2,(b).jpg", "a", "9"], ["b", "x:2,(b).jpg", "a", 'q"\\'], ["c", "a", "a", "0"]]
    .map(([bucket, object_key, source_table, source_id]) => ({ bucket, object_key, source_table, source_id }));
  const cols = ["bucket", "object_key", "source_table", "source_id"];
  expect(rows.filter(logicTree(keysetAfter(cols, rows[1])))).toEqual(rows.slice(2));
  expect(rows.filter(logicTree(keysetAfter(cols, rows[2])))).toEqual(rows.slice(3));
  expect(rows.filter(logicTree(keysetAfter(cols, rows[3])))).toEqual(rows.slice(4));
});

test("readAllAfter reads every row through a 1-row cap while rows before the cursor leave the set, and says limited only past max", async () => {
  const store = createMemoryTables({ t: Array.from({ length: 7 }, (_, i) => ({ k1: "k", k2: String(i), keep: true })) }, { maxRows: 1 });
  let reads = 0;
  const read = async (q) => { if (++reads === 3) store.tables.t.splice(0, 2); const { data } = await q; return data; };
  const all = await readAllAfter(() => store.client.from("t").select("*").eq("keep", true), ["k1", "k2"], { page: 500, max: 100, read });
  expect([all.rows.map((r) => r.k2), all.limited]).toEqual([["0", "1", "2", "3", "4", "5", "6"], false]);
  const capped = await readAllAfter(() => store.client.from("t").select("*"), ["k1", "k2"], { page: 500, max: 3, read: async (q) => (await q).data });
  expect([capped.rows.length, capped.limited]).toEqual([3, true]);
});
