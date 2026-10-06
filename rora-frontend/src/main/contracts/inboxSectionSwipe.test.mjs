import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  adjacentSection,
  canStartSectionSwipe,
  SECTION_SWIPE,
  sectionForKey,
  sectionSwipeDecision,
  sectionSwipeOffset,
} from "../inbox/inboxSectionSwipe.js";

/**
 * Swiping between the inbox overlay's sections (8B Main acceptance §2A; owner:
 * left is the next section, right the previous one, both phones). Six sections
 * (All, Unread, Requests, Content, Mentions, Social); a 384 px wide list, the
 * A16's layout width.
 *
 * Run: node --test src/main/contracts/inboxSectionSwipe.test.mjs
 */

const COUNT = 6;
const WIDTH = 384;

test("left brings the next section, right the previous one, and the ends stop", () => {
  assert.equal(adjacentSection(0, COUNT, -10), 1);
  assert.equal(adjacentSection(3, COUNT, 10), 2);
  assert.equal(adjacentSection(0, COUNT, 10), null, "no section before the first");
  assert.equal(adjacentSection(COUNT - 1, COUNT, -10), null, "no wrap after the last");
});

test("a swipe never starts in the strips the back gestures own", () => {
  assert.equal(canStartSectionSwipe({ clientX: 20, viewportWidth: WIDTH, count: COUNT }), false, "left edge: swipe-back");
  assert.equal(canStartSectionSwipe({ clientX: WIDTH - 10, viewportWidth: WIDTH, count: COUNT }), false, "right edge: system back");
  assert.equal(canStartSectionSwipe({ clientX: SECTION_SWIPE.EDGE_GUARD_PX + 1, viewportWidth: WIDTH, count: COUNT }), true);
  assert.equal(canStartSectionSwipe({ clientX: 200, viewportWidth: WIDTH, count: 1 }), false, "one section: nothing to swipe to");
});

test("the list follows the finger, and only a little past the first or last section", () => {
  assert.equal(sectionSwipeOffset({ dx: -120, index: 2, count: COUNT, width: WIDTH }), -120);
  assert.equal(sectionSwipeOffset({ dx: 100, index: 0, count: COUNT, width: WIDTH }), 100 * SECTION_SWIPE.BOUNDARY_RESISTANCE);
  assert.equal(sectionSwipeOffset({ dx: -100, index: COUNT - 1, count: COUNT, width: WIDTH }), -100 * SECTION_SWIPE.BOUNDARY_RESISTANCE);
  assert.equal(sectionSwipeOffset({ dx: -1000, index: 2, count: COUNT, width: WIDTH }), -WIDTH * SECTION_SWIPE.MAX_OFFSET_FRACTION);
});

test("with Reduce Motion nothing slides, but a long swipe still changes section", () => {
  assert.equal(sectionSwipeOffset({ dx: -150, index: 2, count: COUNT, width: WIDTH, reducedMotion: true }), 0);
  assert.deepEqual(sectionSwipeDecision({ dx: -150, speed: 0.2, index: 2, count: COUNT, width: WIDTH }), { action: "next", index: 3 });
});

test("a short slow swipe settles back; a long one or a flick changes section", () => {
  const commit = Math.max(SECTION_SWIPE.COMMIT_MIN_PX, WIDTH * SECTION_SWIPE.COMMIT_FRACTION);
  assert.deepEqual(sectionSwipeDecision({ dx: -(commit - 1), speed: 0.1, index: 1, count: COUNT, width: WIDTH }), { action: "cancel", index: 1 });
  assert.deepEqual(sectionSwipeDecision({ dx: -commit, speed: 0.1, index: 1, count: COUNT, width: WIDTH }), { action: "next", index: 2 });
  assert.deepEqual(sectionSwipeDecision({ dx: 30, speed: 0.6, index: 1, count: COUNT, width: WIDTH }), { action: "previous", index: 0 });
  assert.deepEqual(sectionSwipeDecision({ dx: 20, speed: 2, index: 1, count: COUNT, width: WIDTH }), { action: "cancel", index: 1 }, "a twitch is not a flick");
});

test("swiping past either end changes nothing", () => {
  assert.deepEqual(sectionSwipeDecision({ dx: 300, speed: 2, index: 0, count: COUNT, width: WIDTH }), { action: "cancel", index: 0 });
  assert.deepEqual(sectionSwipeDecision({ dx: -300, speed: 2, index: COUNT - 1, count: COUNT, width: WIDTH }), { action: "cancel", index: COUNT - 1 });
});

test("the tabs answer arrow keys, Home and End without swiping", () => {
  assert.equal(sectionForKey("ArrowRight", 2, COUNT), 3);
  assert.equal(sectionForKey("ArrowLeft", 0, COUNT), 0);
  assert.equal(sectionForKey("ArrowRight", COUNT - 1, COUNT), COUNT - 1);
  assert.equal(sectionForKey("Home", 4, COUNT), 0);
  assert.equal(sectionForKey("End", 1, COUNT), COUNT - 1);
  assert.equal(sectionForKey("Enter", 1, COUNT), null);
});

// The wiring lives in the overlay component; these stop a later edit quietly undoing it.
const overlay = readFileSync(new URL("../components/MainInboxOverlay.jsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../main.css", import.meta.url), "utf8");

test("the overlay swipes through the shared sideways tracker and keeps the tabs as tabs", () => {
  assert.match(overlay, /return trackSidewaysSwipe\(surface, \{/);
  assert.match(overlay, /canStartSectionSwipe\(\{ clientX: touch\.clientX, viewportWidth: window\.innerWidth, count \}\)/);
  assert.match(overlay, /if \(state\.selectMode \|\| !list/);
  assert.match(overlay, /role="tab"\s+aria-selected=\{active\}\s+aria-controls="main-inbox-panel"\s+tabIndex=\{active \? 0 : -1\}/);
  assert.match(overlay, /role="tabpanel"/);
  assert.match(overlay, /data-swipe-ignore=""/, "the app's swipe-back never starts on the list");
});

test("Reduce Motion: no slide in the script or the styles", () => {
  assert.match(overlay, /setEnterFrom\(reducedMotion \? null :/);
  assert.match(css, /\.main-inbox-list\[data-enter\],/);
  assert.match(css, /\.main-inbox-list \{\s*touch-action: pan-y;\s*\}/);
});
