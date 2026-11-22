import test from "node:test";
import assert from "node:assert/strict";
import { doubleTapStarAction, patchWorkStar, SHOWCASE_DOUBLE_TAP_MS, workStarKnown } from "./showcaseWorkStar.js";

// Refinement list 03 (owner, I1): a double tap on a Showcase work stars it and never un-stars it.

test("a double tap stars an unstarred work, only bursts on a starred or settling one, and never sends blind", () => {
  assert.equal(doubleTapStarAction({ canStar: true, known: true, reacted: false }), "star");
  assert.equal(doubleTapStarAction({ canStar: true, known: true, reacted: true }), "burst", "never un-stars");
  assert.equal(doubleTapStarAction({ canStar: true, known: true, reacted: false, pending: true }), "burst");
  assert.equal(doubleTapStarAction({ canStar: true, known: false, reacted: false }), "none", "the like route toggles: an unknown state is never sent");
  assert.equal(doubleTapStarAction({ canStar: false, known: true, reacted: false }), "none", "a public wall has nobody to star with");
  assert.ok(SHOWCASE_DOUBLE_TAP_MS <= 250, "a single tap opens within 250 ms");
});

const work = (stars) => ({ id: "41", raw: { id: 41, engagement: { v: 1, kind: "showcase", stars } } });

test("the work says whether this viewer starred it", () => {
  assert.equal(workStarKnown(work({ count: 3, byMe: false })), true);
  assert.equal(workStarKnown(work({ count: 3 })), false);
  assert.equal(workStarKnown({ id: "41", raw: { starredByMe: true } }), true, "an older projection's flag");
  assert.equal(workStarKnown({ id: "41", raw: {} }), false);
  assert.equal(workStarKnown(null), false);
});

test("a published star is written into the work, so a work opened later shows it", () => {
  const before = work({ count: 3, byMe: false });
  const after = patchWorkStar(before, { reacted: true, reactionCount: 4 });
  assert.deepEqual(after.raw.engagement.stars, { count: 4, byMe: true });
  assert.deepEqual(before.raw.engagement.stars, { count: 3, byMe: false }, "the old work is not mutated");
  assert.equal(patchWorkStar(after, { reacted: true, reactionCount: 4 }), after, "nothing new: the same work");
  assert.equal(patchWorkStar(after, { viewCount: 9 }), after, "no star in the patch");
  const live = patchWorkStar(after, { reactionCount: 6, exact: true });
  assert.deepEqual(live.raw.engagement.stars, { count: 6, byMe: true }, "live stats move the count only");
  const older = patchWorkStar({ id: "41", raw: { stats: { starCount: 1 } } }, { reacted: true, reactionCount: 2 });
  assert.equal(older.raw.starredByMe, true);
  assert.equal(older.raw.stats.starCount, 2);
});
