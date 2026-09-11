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

// DELEGATED IMAGE CLOSURE. This gate used to answer 302 with the Storage URL,
// which handed the browser the private Storage host and — for a private object —
// a signed URL: a bearer credential that outlived the Work-visibility check that
// produced it. The gate now STREAMS, so the visibility decision and the byte
// delivery are the same request and no Storage URL exists on the wire.
//
// The two headers are unchanged and still deliberate: helmet's global
// `same-origin` CORP would otherwise stop the app origin's <img> from using an
// authorized response at all.
const headers = new Map();
let redirect = null;
let streamed = null;
const response = {
  set(name, value) { headers.set(name, value); return this; },
  setHeader(name, value) { headers.set(name, value); return this; },
  redirect(status, url) { redirect = { status, url }; return this; },
  status() { return this; },
  json() { return this; },
  get headersSent() { return false; },
  destroy() {},
};
await showcaseRoutesTest.streamImageAccess(
  { method: "GET", headers: {}, on() {} },
  response,
  { target: { bucket: "rora-resource-private", objectKey: "verse/1/x.png", mimeType: "image/png" } },
  { publicScope: false },
  // The streamer is injected so this stays a pure contract test with no network.
  { streamStorageObject: async (args) => { streamed = args; } },
);
assert.equal(headers.get("Cache-Control"), "private, no-store");
assert.equal(headers.get("Cross-Origin-Resource-Policy"), "cross-origin");
assert.equal(redirect, null, "the gate must never redirect a browser to Storage");
assert.equal(streamed.bucket, "rora-resource-private");
assert.equal(streamed.objectKey, "verse/1/x.png");
assert.equal(streamed.contentType, "image/png");
assert.equal(streamed.cacheControl, "private, no-store");

console.log("main feed reliability contract: ok");
