import assert from "node:assert/strict";
import { resolveSharedVerseContentPath } from "../sharedContentNavigation.js";

const reader = resolveSharedVerseContentPath({
  contentId: "91",
  recipeKey: "reader",
  verseSlug: "night-library",
  defaultSurface: "feed",
});
assert.equal(reader, "/verse/night-library/feed?work=91");

const showcase = resolveSharedVerseContentPath({
  contentId: "42",
  navTarget: { params: { slug: "studio-wall", recipeKey: "showcase_wall", defaultSurface: "feed" } },
});
assert.equal(showcase, "/verse/studio-wall/feed?work=42");

const generic = resolveSharedVerseContentPath({
  contentId: "7",
  verseSlug: "field-notes",
  defaultSurface: "feed",
  recipeKey: "collection_atlas",
});
assert.equal(generic, "/verse/field-notes/feed?focusPostId=7");

const canonical = resolveSharedVerseContentPath({
  contentId: "7",
  enterVerseUrl: "/verse/exact-instance/archive?work=7",
  verseSlug: "wrong",
});
assert.equal(canonical, "/verse/exact-instance/archive?work=7");

assert.equal(resolveSharedVerseContentPath({ enterVerseUrl: "https://evil.invalid/verse/x" }), "");

console.log("sharedContentNavigation.contract: 5/5 passed");
