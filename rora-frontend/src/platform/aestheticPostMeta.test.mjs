// Release 2.2.17, owner item 15: editing an Aesthetic post failed with "Invalid request body". The edit route's
// schema is mirrored here (zod is not a frontend dependency), so the composer's meta is proven to pass it.
import test from "node:test";
import assert from "node:assert/strict";
import { cleanPostMeta } from "../verses/aestheticPhone/aestheticPostMeta.js";

// backend-logic/verseArch/schemas/versePostUpdateSchema.js, field by field.
function passesUpdateSchema(meta) {
  const optString = (v) => v === undefined || (typeof v === "string" && v.trim().length >= 1);
  const optBool = (v) => v === undefined || typeof v === "boolean";
  const tagList = (v, max) => v === undefined || (Array.isArray(v) && v.length <= max && v.every((t) => typeof t === "string" && t.length <= 50));
  return Number.isInteger(Number(meta.postId)) && Number(meta.postId) > 0
    && typeof meta.verseType === "string" && meta.verseType.trim().length >= 1
    && optString(meta.verseId)
    && (meta.caption === undefined || (typeof meta.caption === "string" && meta.caption.length <= 2000))
    && (meta.hashtags === undefined || typeof meta.hashtags === "string" || tagList(meta.hashtags, Infinity))
    && (meta.visibility === undefined || ["public", "private", "followers"].includes(meta.visibility))
    && (meta.primaryAesthetic === undefined || optString(meta.primaryAesthetic) || (Number.isInteger(meta.primaryAesthetic) && meta.primaryAesthetic > 0))
    && tagList(meta.vibeTags, 24)
    && optBool(meta.allowComments) && optBool(meta.allowRemix) && optBool(meta.contentWarning)
    && (meta.coverIndex === undefined || (Number.isInteger(meta.coverIndex) && meta.coverIndex >= 0))
    && (meta.mediaMeta === undefined || Array.isArray(meta.mediaMeta));
}

const composerEdit = (over = {}) => ({
  verseId: null, verseType: "aesthetic", caption: "new caption", location: "", mood: "",
  primaryAesthetic: null, vibeTags: ["soft"], hashtags: [], visibility: "public", contentWarning: false,
  allowComments: true, showLikes: true, allowRemix: true, style: { layout: "carousel", grain: 20 },
  coverIndex: 0, mediaMeta: [{ id: "a", existing: true, removed: false }], postId: 42, ...over,
});

test("the composer's raw edit meta is what the server refused (RED)", () => {
  assert.equal(passesUpdateSchema(composerEdit()), false, "verseId: null and primaryAesthetic: null fail .optional()");
});

test("a caption-only edit passes the edit schema", () => {
  assert.equal(passesUpdateSchema(cleanPostMeta(composerEdit())), true);
});

test("tags, settings, cover and media edits all pass", () => {
  const cases = [
    { vibeTags: Array.from({ length: 30 }, (_, i) => `tag${i}`) },
    { vibeTags: ["x".repeat(80)], hashtags: ["y".repeat(80)] },
    { visibility: "everyone" },
    { visibility: "followers", contentWarning: 1 },
    { primaryAesthetic: "  dark-academia " },
    { coverIndex: -1 },
    { coverIndex: "2" },
    { caption: "z".repeat(2500) },
    { mediaMeta: [{ id: "a", existing: true }, { id: "b", existing: false, url: null }, { id: "c", existing: true, removed: true }] },
    { verseId: "" },
  ];
  for (const over of cases) {
    const cleaned = cleanPostMeta(composerEdit(over));
    assert.equal(passesUpdateSchema(cleaned), true, JSON.stringify(over).slice(0, 80));
  }
});

test("existing and removed media flags pass through unchanged (existing images are not re-scanned)", () => {
  const mediaMeta = [{ id: "a", existing: true, removed: false }, { id: "b", existing: false }, { id: "c", existing: true, removed: true }];
  assert.deepEqual(cleanPostMeta(composerEdit({ mediaMeta })).mediaMeta, mediaMeta);
});

test("a real primary aesthetic and verse id are kept", () => {
  const cleaned = cleanPostMeta(composerEdit({ verseId: "v-1", primaryAesthetic: "grunge" }));
  assert.equal(cleaned.verseId, "v-1");
  assert.equal(cleaned.primaryAesthetic, "grunge");
});
