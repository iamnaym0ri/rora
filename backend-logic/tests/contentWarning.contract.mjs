// THE AUTHOR'S CONTENT WARNING SURVIVES THE ROUND TRIP.
//
//   node tests/contentWarning.contract.mjs
//
// The composer writes it, the feed projects it, the card blurs on it. Each of
// those three existed on its own for months and none of them was connected to
// the next, so this pins the join rather than any one end of it.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readContentWarning, isSensitiveMetadata } from "../verseArch/contracts/contentWarning.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");

// ── What an author's mark means on the way in ───────────────────────────────

assert.equal(readContentWarning(true), true);
assert.equal(readContentWarning(false), false);

// The create route has no schema, so these are the forms a client can actually
// send. Storing the string "true" and then testing `=== true` is how an
// author's mark used to be accepted and then ignored.
for (const yes of ["true", "TRUE", " true ", "1", "yes"]) {
  assert.equal(readContentWarning(yes), true, `"${yes}" is an author saying yes`);
}
for (const no of ["false", "0", "no", "", "   "]) {
  assert.equal(readContentWarning(no), false, `"${no}" is an author saying no`);
}

// Anything unrecognised is not a warning. It must never throw — an unparseable
// value on a post must not take down the create route.
for (const junk of [null, undefined, {}, [], "banana", NaN, 7]) {
  assert.equal(readContentWarning(junk), false);
}

// ── What a stored post means on the way out ─────────────────────────────────

assert.equal(isSensitiveMetadata({ contentWarning: true }), true);
assert.equal(isSensitiveMetadata({ contentWarning: false }), false);

// Posts written before the warning existed carry no key. They are not
// sensitive, which is exactly what they have always displayed as: reading them
// this way relabels no production content.
assert.equal(isSensitiveMetadata({}), false);
assert.equal(isSensitiveMetadata(null), false);
assert.equal(isSensitiveMetadata(undefined), false);

// Strict on purpose. A truthy non-boolean is a write that went wrong, and
// guessing at it is how a half-built feature looks like it works.
assert.equal(isSensitiveMetadata({ contentWarning: "true" }), false);
assert.equal(isSensitiveMetadata({ contentWarning: 1 }), false);

// ── The join itself ────────────────────────────────────────────────────────

const verseService = read("verseArch/verseService.js");

// Both write paths normalise rather than passing the raw value through.
assert.doesNotMatch(verseService, /contentWarning: meta\.contentWarning \?\? false/,
  "the raw-value write is what dropped the string forms");
assert.ok(
  (verseService.match(/contentWarning: readContentWarning\(meta\.contentWarning\)/g) || []).length >= 2,
  "the create path and the update path both normalise",
);

// Phase 7.5: both write paths also fence the post's media, because keeping a
// marked post out of a feed does nothing to a media URL that resolves without a
// session and is publicly cacheable.
assert.equal(
  (verseService.match(/await recordPostMediaRestriction\(/g) || []).length, 2,
  "create and update each re-fence the post's objects",
);

// The projection runs for every manifest, because the blur is in the shared
// feed card rather than in any one recipe. Phase 7.5 replaced the
// disclosure-only `enrichFeedItemsSensitivity` with `applyContentAccess`, which
// still emits `sensitive` and additionally withholds a post from a viewer who
// may not have it. Asserted by running it rather than by matching its name: the
// previous version of this check matched source text, and a source match cannot
// tell whether the thing it names does anything.
assert.match(verseService, /const access = await applyContentAccess\(responseItems, req\)/);
assert.doesNotMatch(verseService, /enrichFeedItemsSensitivity\(/, "the superseded projection has no callers left");

{
  const { applyContentAccess } = await import("../roraArch/services/contentAccessService.js");
  const marked = { id: 1, body: "marked", metadata: { contentWarning: true } };
  const plain = { id: 2, body: "plain", metadata: {} };
  const metadataOf = (item) => item.metadata;

  // An adult still receives the marked post, and still receives it flagged, so
  // the card's blur and `feed.showSensitive` behave exactly as they did.
  const adultRow = { birth_date: "1990-01-01" };
  const { viewerEligibility } = await import("../roraArch/contracts/contentEligibility.js");
  const asAdult = await applyContentAccess([marked, plain], { viewerEligibility: viewerEligibility(adultRow) }, { metadataOf });
  assert.equal(asAdult.items.length, 2);
  assert.equal(asAdult.items[0].sensitive, true, "an adult sees it, flagged for the blur");
  assert.equal(asAdult.items[0].body, "marked", "and the body is really there");
  assert.equal(asAdult.items[1].sensitive, false);

  // A sixteen-year-old does not receive the body at all. This is the part the
  // blur never did: `sensitive` was the only signal, and one client setting
  // turned it off.
  const teenRow = { birth_date: new Date(Date.now() - 16 * 365.25 * 864e5).toISOString().slice(0, 10) };
  const asTeen = await applyContentAccess([marked, plain], { viewerEligibility: viewerEligibility(teenRow) }, { metadataOf });
  assert.equal(asTeen.removed, 1);
  assert.equal(asTeen.items[0].body, undefined, "no body reaches a viewer who may not have it");
  assert.equal(asTeen.items[0].restricted, true);
  assert.equal(asTeen.items[1].body, "plain", "ordinary content is untouched");
}

// The reader end. A default of `true` here is the unsafe state holding while
// the answer is unknown, which is what shipped.
const feedBlock = read("../rora-frontend/src/blocks/features/feedBlock.jsx");
assert.match(feedBlock, /showSensitive=\{verseSettings\?\.feed\?\.showSensitive \?\? false\}/);
assert.match(feedBlock, /showSensitive = false,/);
assert.match(feedBlock, /const isSensitiveBlurred = item\.sensitive && !showSensitive/);

// The declared default the two ends must agree on.
const declaration = read("verseArch/contracts/verseSettingsDeclaration.js");
assert.match(declaration, /path: "feed\.showSensitive"/);
assert.match(declaration, /defaultValue: false/);

console.log("content warning contract: passed");
