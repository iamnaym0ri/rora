// Variant Layer — Design Studio — the Showcase Shape Contract SUCCESSOR (v2).
//
// WHY A SUCCESSOR EXISTS AT ALL
// -----------------------------
// The correction below is a change to NORMATIVE contract value space, and
// normative bytes are never edited in place. The v1 contract at
// `sha256:bc84f2ec375f25aeac1112de278345fc4b6d657265a5c9747d1fd3719c056936`
// stays exactly as it is, stays registered, and remains a valid historical
// identity: anything ever bound to it keeps resolving to it, byte for byte.
//
// THE ONE CHANGE, AND NOTHING ELSE
// --------------------------------
// THE WALL NAME IS LARGE TEXT, AND WAS BEING HELD TO THE BODY-TEXT FLOOR.
// `verse_identity.verseTitleColor` declared `minimumContrastRatio: 4.5`, the
// WCAG 2.2 AA floor for normal-size text. The coordinate colours the wall's own
// `h1` in all three layouts, and the SMALLEST size any of them renders it at, in
// any band this recipe ships, is:
//
//   Home Rail   `.sw-mast.wall h1`   clamp(54px,7.6vw,116px)          -> 54px
//                                    ≤ phone: clamp(34px,11vw,46px)   -> 34px
//   Cabinet     `.sw h1.sc-title`    min(clamp(30px,3.4vw,50px),54px) -> 30px
//                                    ≤ 699.98px: 30px                 -> 30px
//   Promenade   `.sw .sp-verse-title` clamp(34px,4.4vw,72px)          -> 34px
//                                    ≤ 699.98px: clamp(32px,11vw,46px)-> 32px
//
// The floor across every layout and every band is 30px at weight 500. WCAG 2.2
// defines large-scale text as 18pt (24px), or 14pt (18.66px) bold, so this
// coordinate qualifies as large text EVERYWHERE — by a 6px margin at its
// smallest — and its correct floor is 3:1.
//
// This is deliberately narrow, and narrower than it may look. The two other
// heading coordinates on this recipe are NOT large text and keep 4.5:1:
// `works_heading.worksTitleColor` and `featuring_heading.featuringTitleColor`
// both render through `h2.sw-collh`, whose Cabinet floor is 22px — under the
// 24px large-text threshold — and `rail_sections.sectionTitleColor` renders at
// 12–15px. No owner's palette preference has ever been a reason to relax a
// body-text relationship, and none is here.
//
// The classification is guarded, not asserted: the v2 contract suite reads the
// real stylesheets and fails if any band's floor ever drops below 24px or the
// weight ever leaves the large-text range. If the recipe stops rendering the
// wall name as large text, the proof stops passing and this successor must be
// re-reviewed.
//
// WHAT IS *NOT* HERE
// ------------------
// No new coordinate. No new surface, control, scope, target, preset, paint mode,
// bound, responsive class, font enum, or mutable structure of any kind. Every
// immutable invariant, protected semantic key, cross-surface allowlist entry,
// profile payload field and preset is carried across untouched. The schema
// version stays 1.3.0 and the presentation capability stays 1.1.0, because
// neither region's SHAPE changed — only one value inside one of them.
//
// Notably, and unlike Channel Hub v2, this successor does NOT widen any font
// vocabulary. Showcase's enums were not part of the finding that produced it,
// and bundling an unrelated change into a normative successor is exactly how a
// reviewed delta stops being reviewable.
//
// HOW IT IS BUILT
// ---------------
// v2 is derived from `rawShowcaseContract()` by an explicit, asserted
// transformation rather than a copy. A copy drifts silently; a transformation
// that verifies what it is about to change cannot. Every step states the value
// it expects to find and throws at module load if the v1 contract has moved
// underneath it, so the successor can never quietly stop applying the change
// that was approved.
//
// NOTHING IS BOUND BY THIS FILE. Registering a contract is source authority: it
// stamps no `runtime_flags.designStudio`, and `resolveForRecipeInstance` returns
// null for every instance that does not already carry an exact binding. Every
// Showcase Verse stays exactly where it is.

import { parseSealedShapeContractSnapshot } from "../../logic/shapeContractSchema.mjs";
import {
  SHOWCASE_AUTHORITIES,
  rawShowcaseContract,
} from "./showcaseShapeContract.mjs";

export const SHOWCASE_V2_SOURCE_REVISION = "variant-layer.alignment.showcase.v2";

// The reviewed large-text floor and the rendered evidence that earns it. The
// numbers are stated here so the contract suite can assert against the real
// stylesheet rather than against a comment.
export const SHOWCASE_LARGE_TEXT_RATIO = 3;
export const SHOWCASE_LARGE_TEXT_MIN_PX = 24;
export const SHOWCASE_LARGE_TEXT_WEIGHT = 500;
export const SHOWCASE_LARGE_TEXT_CONSTRAINT = "text.readable.large";

function expect(condition, what) {
  if (!condition) {
    throw new Error(
      `Showcase v2 successor: the v1 contract no longer matches the reviewed shape (${what}). `
      + "Re-review the delta before regenerating the successor.",
    );
  }
}

function surfaceOf(raw, surfaceKey) {
  const surface = raw.presentation.surfaces.find((entry) => entry.surfaceKey === surfaceKey);
  expect(!!surface, `surface "${surfaceKey}" is missing`);
  return surface;
}

function propertyOf(raw, surfaceKey, propertyKey) {
  const property = surfaceOf(raw, surfaceKey).properties
    .find((entry) => entry.propertyKey === propertyKey);
  expect(!!property, `property "${surfaceKey}.${propertyKey}" is missing`);
  return property;
}

export function rawShowcaseContractV2() {
  const raw = structuredClone(rawShowcaseContract());

  // ── The wall name is large text ───────────────────────────────────────────
  const verseTitleColor = propertyOf(raw, "verse_identity", "verseTitleColor");
  expect(
    verseTitleColor.accessibility.minimumContrastRatio === 4.5,
    "verseTitleColor no longer declares the 4.5 body-text floor this successor corrects",
  );
  expect(
    (verseTitleColor.accessibility.contrastAgainst?.surfaceKey || "verse_identity") === "wall_canvas"
    && verseTitleColor.accessibility.contrastAgainst?.propertyKey === "wallBackground",
    "verseTitleColor no longer reads on the wall bed",
  );
  verseTitleColor.accessibility = {
    constraintKeys: [SHOWCASE_LARGE_TEXT_CONSTRAINT],
    contrastAgainst: { surfaceKey: "wall_canvas", propertyKey: "wallBackground" },
    minimumContrastRatio: SHOWCASE_LARGE_TEXT_RATIO,
  };

  // Every OTHER text relationship keeps its body-text floor, asserted here so a
  // future edit cannot widen this correction by accident. These three are the
  // reason the change is narrow: they render below the large-text threshold.
  for (const [surfaceKey, propertyKey] of [
    ["works_heading", "worksTitleColor"],
    ["featuring_heading", "featuringTitleColor"],
    ["rail_sections", "sectionTitleColor"],
  ]) {
    expect(
      propertyOf(raw, surfaceKey, propertyKey).accessibility.minimumContrastRatio === 4.5,
      `${surfaceKey}.${propertyKey} must keep the 4.5 normal-text floor`,
    );
  }

  // Showcase declares no responsive contrast pairs, so there is no per-class
  // relationship to move with the property-level one. Asserted rather than
  // assumed: if the recipe ever gains one for this coordinate, it would ship at
  // 4.5 while the property sat at 3 — the exact split verdict that made one
  // conflict read as two problems on Channel Hub.
  const pairs = raw.presentation.responsiveApplicability?.contrastPairs || [];
  expect(
    !pairs.some((pair) =>
      pair.foreground.surfaceKey === "verse_identity"
      && pair.foreground.propertyKey === "verseTitleColor"),
    "a responsive contrast pair now judges the wall name and must move with it",
  );

  raw.metadata.sourceRevision = SHOWCASE_V2_SOURCE_REVISION;
  return raw;
}

// The sealed self-hash of `rawShowcaseContractV2()`, recorded exactly the way
// v1's is: sha256 needs Node, so the digest is a constant here and the contract
// suite re-derives it on every backend run and asserts byte equality. Editing
// the successor without regenerating this string fails that suite immediately.
export const SHOWCASE_V2_CONTRACT_HASH =
  "sha256:430f7c8dfd590c13474f490ef674f3184ded4ed72d7ad6b3c9640e522fe50f1c";

export function showcaseContractV2Input() {
  const raw = rawShowcaseContractV2();
  return {
    ...raw,
    identity: { ...raw.identity, contractHash: SHOWCASE_V2_CONTRACT_HASH },
  };
}

/**
 * Browser-safe snapshot, identical in kind to v1's: the same structural parse,
 * skipping only the sha256 recompute. It grants no authority.
 */
export function makeShowcaseContractV2Snapshot() {
  return parseSealedShapeContractSnapshot(showcaseContractV2Input(), SHOWCASE_AUTHORITIES);
}
