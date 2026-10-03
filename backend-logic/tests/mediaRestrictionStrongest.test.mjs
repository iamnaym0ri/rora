/**
 * One object published by a mature post and a prohibited post is fenced as
 * prohibited, whatever order the rows come back in (mediaRestrictions.js).
 *
 * The fake applies `order` and `limit` the way PostgREST does, over rows stored
 * mature-first, so an unordered `limit(1)` would answer "mature" here.
 *
 * Run: npx vitest run tests/mediaRestrictionStrongest.test.mjs
 */
import { expect, test, vi } from "vitest";

let rows = [];
const asked = [];
function query() {
  let result = rows.slice();
  const chain = {
    select() { return chain; },
    eq(column, value) { result = result.filter((row) => row[column] === value); return chain; },
    order(column, { ascending = true } = {}) {
      asked.push(["order", column, ascending]);
      result.sort((a, b) => (a[column] < b[column] ? -1 : a[column] > b[column] ? 1 : 0) * (ascending ? 1 : -1));
      return chain;
    },
    limit(n) { asked.push(["limit", n]); return Promise.resolve({ data: result.slice(0, n), error: null }); },
  };
  return chain;
}
vi.mock("../shared/db.js", () => ({ supabase: { from: () => query() } }));
vi.mock("../shared/logger.js", () => ({ logger: { error() {}, warn() {}, info() {} } }));
const { restrictionForObject } = await import("../mediaArch/mediaRestrictions.js");

test("a shared object takes its strongest fence", async () => {
  rows = [
    { bucket: "rora-media", object_key: "users/1/a.png", classification: "mature", post_id: 1 },
    { bucket: "rora-media", object_key: "users/1/a.png", classification: "prohibited", post_id: 2 },
    { bucket: "rora-media", object_key: "users/1/b.png", classification: "mature", post_id: 3 },
  ];
  expect(await restrictionForObject({ bucket: "rora-media", objectKey: "users/1/a.png" })).toBe("prohibited");
  expect(await restrictionForObject({ bucket: "rora-media", objectKey: "users/1/b.png" })).toBe("mature");
  expect(await restrictionForObject({ bucket: "rora-media", objectKey: "users/1/c.png" })).toBe(null);
  expect(asked).toContainEqual(["order", "classification", false]);
  expect(asked).toContainEqual(["limit", 1]);
});
