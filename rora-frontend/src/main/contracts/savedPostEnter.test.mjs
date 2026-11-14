// Release 2.2.18 (owner item 5): a saved post shows its saved counts and an Enter that lands on that post.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getSavedDestination, getSavedStats } from "../profileLibrary/savedContentPresentation.js";

test("the counts are the saved snapshot's, never guessed", () => {
  assert.deepEqual(getSavedStats({ payload: { stats: { likeCount: 12, commentCount: 3, shareCount: 1 } } }), { likeCount: 12, commentCount: 3, shareCount: 1 });
  assert.deepEqual(getSavedStats({ payload: { stats: { likeCount: "x", commentCount: -2 } } }), { likeCount: 0, commentCount: 0, shareCount: 0 });
  assert.deepEqual(getSavedStats({}), { likeCount: 0, commentCount: 0, shareCount: 0 });
});

test("Enter deep-links to the post itself, as the joined feed does", () => {
  assert.equal(getSavedDestination({}, { enterVerseUrl: "/verse/aesthetics/feed/item?postId=4870" }), "/verse/aesthetics/feed/item?postId=4870");
  assert.equal(getSavedDestination({ contentId: "4870", sourceVerseKey: "aesthetics" }, { content: { contentId: "4870" }, verse: { verseKey: "aesthetics" } }),
    "/verse/aesthetics?focusPostId=4870");
});

test("the strip's Enter opens the Verse, not the saved post's own overlay, and remembers where it came from", () => {
  const source = readFileSync(new URL("../profileLibrary/ProfileVerseLibrary.jsx", import.meta.url), "utf8");
  assert.match(source, /className="main-profile-saved-enter"[\s\S]{0,200}onClick=\{\(event\) => \{ event\.stopPropagation\(\); enter\(\); \}\}/);
  assert.match(source, /const origin = rememberDeepLinkOrigin\(buildDeepLinkOrigin\(\{ \.\.\.location, state: \{ \.\.\.\(location\.state \|\| \{\}\), profileStream: "saved" \} \}\)\);/);
  const profile = readFileSync(new URL("../sections/ProfileSection.jsx", import.meta.url), "utf8");
  assert.match(profile, /location\.state\?\.profileStream === "saved" \? location\.state\?\.roraDeepLinkRestore\?\.createdAt/, "the Verse's Back reopens Saved");
  assert.match(source, /navigate\(toClientPath\(safeTarget\), \{\s+state: deepLinkDestinationState\(origin,/);
});
