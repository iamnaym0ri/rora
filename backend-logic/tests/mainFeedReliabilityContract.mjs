import assert from "node:assert/strict";
import { __test as friendsCornerTest } from "../roraArch/services/friendsCornerService.js";
import { __test as showcaseRoutesTest } from "../verseArch/recipes/showcaseRoutes.js";

assert.ok(
  friendsCornerTest.FRIEND_VERSE_SELECT.split("publication:")[0].includes("created_at"),
  "Friends Corner must use the canonical verses.created_at birth timestamp",
);
assert.ok(
  friendsCornerTest.FRIEND_VERSE_SELECT.includes("profile_verse_publications!inner(audience,status,created_at)"),
  "Friends Corner publication timestamp must travel with the publication authority",
);

const metadata = new Map();
const baseVerse = {
  verse_id: 214,
  slug: "shower",
  template_key: "self_verse",
  builder_config: { name: "shower" },
};
const objectPublication = friendsCornerTest.shapeVersePost({
  ...baseVerse,
  created_at: "2026-06-28T12:00:00.000Z",
  publication: { created_at: "2026-08-25T12:00:00.000Z" },
}, metadata);
assert.equal(objectPublication.createdAt, "2026-06-28T12:00:00.000Z");
const arrayPublication = friendsCornerTest.shapeVersePost({
  ...baseVerse,
  publication: [{ created_at: "2026-08-24T12:00:00.000Z" }],
}, metadata);
// Compatibility fallback only; the live schema now guarantees row.created_at.
assert.equal(arrayPublication.createdAt, "2026-08-24T12:00:00.000Z");

const headers = new Map();
let redirect = null;
const response = {
  set(name, value) { headers.set(name, value); return this; },
  redirect(status, url) { redirect = { status, url }; return this; },
};
showcaseRoutesTest.sendImageAccess(
  response,
  { access: { url: "https://storage.example.test/signed-work-image" } },
  { publicScope: false },
);
assert.equal(headers.get("Cache-Control"), "private, no-store");
assert.equal(headers.get("Cross-Origin-Resource-Policy"), "cross-origin");
assert.deepEqual(redirect, { status: 302, url: "https://storage.example.test/signed-work-image" });

console.log("main feed reliability contract: ok");
