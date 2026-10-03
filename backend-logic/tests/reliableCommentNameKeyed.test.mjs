/**
 * A reliable (Idempotency-Key) comment on a name-keyed predefined Verse post no
 * longer fails with a 500: the authority does not ask the int `verses.verse_id`
 * for a label. Numeric Verse posts are still re-resolved.
 *
 * Run: npx vitest run tests/reliableCommentNameKeyed.test.mjs
 */
import { expect, test, vi } from "vitest";
vi.mock("../shared/db.js", () => ({ supabase: {} }));
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
const { reliableCommentAccess } = await import("../roraArch/reliability/reliableCommentAccess.js");

test("a name-keyed predefined post needs nothing from this authority", async () => {
  const db = { from: () => { throw new Error("no query expected for a name label"); } };
  for (const label of ["aesthetics", "grunge"]) {
    expect(await reliableCommentAccess({}, { id: 5, verse_type: "aesthetics", verse_id: label, user_id: 2 }, 3, { db })).toBe(null);
  }
});

test("a numeric Verse post is still re-resolved, and a missing Verse is refused", async () => {
  const asked = [];
  const db = { from: (table) => ({ select() { return this; }, eq(column, value) { asked.push([table, column, value]); return this; }, maybeSingle: async () => ({ data: null, error: null }) }) };
  await expect(reliableCommentAccess({}, { id: 5, verse_type: "self_verse", verse_id: "42", user_id: 2 }, 3, { db })).rejects.toMatchObject({ status: 403, code: "operation_target_unavailable" });
  expect(asked[0]).toEqual(["verses", "verse_id", "42"]);
});

test("a Main post is not this authority's business", async () => {
  expect(await reliableCommentAccess({}, { id: 5, verse_type: null }, 3, { db: {} })).toBe(null);
});
