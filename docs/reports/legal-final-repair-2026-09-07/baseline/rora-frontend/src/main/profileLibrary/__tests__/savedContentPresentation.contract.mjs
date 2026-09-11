import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  getSavedDestination,
  getSavedInteractionEndpoints,
  getSavedMediaItems,
  packetFromSaved,
} from "../savedContentPresentation.js";

const item = {
  id: 41,
  contentId: 77,
  contentType: "showcase_wall_post",
  sourceVerseKey: "showcase_wall",
  savedAt: "2026-08-26T12:00:00.000Z",
  mediaSnapshot: {
    version: 2,
    preview: { url: "/media/cover.jpg", kind: "image" },
    packet: {
      packetId: "showcase_wall:showcase_wall_post:77",
      verse: { verseKey: "showcase_wall", slug: "studio-one", recipeKey: "showcase_wall" },
      content: { contentId: 77, contentType: "showcase_wall_post" },
      enterVerseUrl: "/verse/studio-one/wall?work=77",
      payload: {
        text: "A work",
        media: [{ url: "/media/cover.jpg", type: "image" }],
        stats: { likeCount: 3 },
        actions: [
          { key: "comment", endpoint: "/rora/main/feed/posts/77/interaction" },
          { key: "enter_verse", endpoint: "/verse/studio-one/wall?work=77" },
        ],
      },
      meta: { createdAt: "2026-08-25T12:00:00.000Z", isSaved: false },
    },
  },
};

const packet = packetFromSaved(item);
assert.equal(packet.meta.isSaved, true, "saved snapshots must rehydrate as saved");
assert.equal(packet.meta.createdAt, item.savedAt, "saved profile ordering timestamp must remain stable");
assert.equal(getSavedDestination(item, packet), "/verse/studio-one/wall?work=77", "canonical packet deep links must win");
assert.equal(getSavedMediaItems(packet, item)[0].url, "/media/cover.jpg", "native packet media must survive profile projection");
assert.deepEqual(getSavedInteractionEndpoints(packet, item), {
  postEndpoint: "/rora/main/feed/posts/77/interaction",
  getEndpoint: "/rora/main/feed/posts/77/interactions",
});

assert.equal(getSavedDestination({
  contentId: 9,
  sourceVerseKey: "reader",
  navTarget: { verseKey: "essay-room", params: { slug: "essay-room", recipeKey: "reader", defaultSurface: "archive", postId: 9 } },
}, {}), "/verse/essay-room/archive?work=9", "Reader fallback links must use the native work coordinate");

assert.equal(getSavedDestination({
  contentId: 10,
  sourceVerseKey: "collection_atlas",
  navTarget: { verseKey: "field-notes", params: { slug: "field-notes", recipeKey: "collection_atlas", defaultSurface: "atlas", postId: 10 } },
}, {}), "/verse/field-notes/atlas?focusPostId=10", "feed-native recipes must retain focusPostId fallback coordinates");

const testDir = fileURLToPath(new URL(".", import.meta.url));
const recipeCards = await readFile(new URL("../../components/renderers/RecipePacketCards.jsx", import.meta.url), "utf8");
assert.doesNotMatch(recipeCards, /tone="(?:reader|showcase)"\s+showActions=\{false\}/, "Reader and Showcase must expose joined-feed save actions");

const focusOverlay = await readFile(new URL("../SavedContentFocusOverlay.jsx", import.meta.url), "utf8");
assert.match(focusOverlay, /<Heart\b/, "saved focus overlay must expose like");
assert.match(focusOverlay, /<MessageCircle\b/, "saved focus overlay must expose comments");
for (const label of ["Share", "Unsave", "View Inside Verse"]) {
  assert.match(focusOverlay, new RegExp(label), `saved focus overlay must expose ${label}`);
}
assert.ok(testDir, "test path should resolve");

console.log("Saved content presentation contract — passed");
