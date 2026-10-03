/**
 * S2 review — the byte fence must see every object the SQL authority binds to a
 * post (media_value_references_v1 over media, metadata.media, metadata.attachments,
 * explicit key fields and the /media/owned/<id> upload fallback).
 *
 * Run: npx vitest run tests/mediaFenceCoverage.test.mjs
 */
import { expect, test, vi } from "vitest";

const writes = [];
let ownedRows = [];
function from(table) {
  const chain = {
    _table: table, _op: null, _in: null,
    select() { return chain; },
    delete() { chain._op = "delete"; return chain; },
    eq() { return chain._op === "delete" ? Promise.resolve({ error: null }) : chain; },
    in(column, values) { chain._in = values; return Promise.resolve({ data: ownedRows.filter((r) => values.includes(r.id)), error: null }); },
    upsert(rows) { writes.push(...rows); return Promise.resolve({ error: null }); },
  };
  return chain;
}
vi.mock("../shared/db.js", () => ({ supabase: { from } }));
vi.mock("../shared/logger.js", () => ({ logger: { error() {}, warn() {}, info() {} } }));
const { objectsForPost, ownedMediaIdsForPost, recordPostMediaRestriction } = await import("../mediaArch/mediaRestrictions.js");

const ID = "0f2b8a6e-4c1d-4e5f-9a7b-1c2d3e4f5a6b";

test("explicit key fields count (Verse entries always carry storagePath)", () => {
  const objects = objectsForPost({ media: [{ url: `/media/owned/${ID}`, storagePath: "verse/a/posts/1/x.jpg" }] });
  expect(objects).toContainEqual({ bucket: "rora-media", objectKey: "verse/a/posts/1/x.jpg" });
});

test("metadata.media and metadata.attachments count, as the SQL binder reads them", () => {
  const objects = objectsForPost({ metadata: {
    media: [{ storageObjectKey: "k2", storageBucket: "rora-media" }],
    attachments: [{ objectKey: "k3" }],
  } });
  expect(objects).toEqual(expect.arrayContaining([
    { bucket: "rora-media", objectKey: "k2" }, { bucket: "rora-media", objectKey: "k3" },
  ]));
});

test("the /media/owned/<id> fallback is recognised, relative or absolute, with a query", () => {
  expect(ownedMediaIdsForPost({ media: [{ url: `/media/owned/${ID}` }, `https://api.example.test/media/owned/${ID.toUpperCase()}?v=2`] }))
    .toEqual([ID]);
});

test("recordPostMediaRestriction fences an object named only by /media/owned/<id>", async () => {
  ownedRows = [{ id: ID, bucket: "rora-media", object_key: "only/by/id.jpg" }];
  writes.length = 0;
  const result = await recordPostMediaRestriction(7, "mature", { media: [{ url: `/media/owned/${ID}` }] });
  expect(result).toEqual({ ok: true, restricted: 1 });
  expect(writes).toEqual([expect.objectContaining({ bucket: "rora-media", object_key: "only/by/id.jpg", classification: "mature", post_id: 7 })]);
});

test("general writes no rows and asks for nothing", async () => {
  writes.length = 0;
  expect(await recordPostMediaRestriction(8, "general", { media: [{ url: `/media/owned/${ID}`, storagePath: "x" }] })).toEqual({ ok: true, restricted: 0 });
  expect(writes).toEqual([]);
});
