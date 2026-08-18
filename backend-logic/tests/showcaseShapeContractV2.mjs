#!/usr/bin/env node
// Showcase Shape Contract v2 — the successor, and the rendered evidence that
// earns it.
//
// The successor moves ONE relationship from the body-text floor to the
// large-text floor. That classification is a claim about what the recipe
// actually renders, so this suite reads the REAL stylesheets and fails if the
// claim stops being true. A threshold justified by a comment is a threshold
// nobody can check.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { sealShapeContract } from "../verseArch/shapeContracts/shapeContractSchema.js";
import {
  SHOWCASE_AUTHORITIES,
  SHOWCASE_CONTRACT_HASH,
  rawShowcaseContract,
} from "../verseArch/designStudio/core/recipes/showcase/showcaseShapeContract.mjs";
import {
  SHOWCASE_LARGE_TEXT_CONSTRAINT,
  SHOWCASE_LARGE_TEXT_MIN_PX,
  SHOWCASE_LARGE_TEXT_RATIO,
  SHOWCASE_LARGE_TEXT_WEIGHT,
  SHOWCASE_V2_CONTRACT_HASH,
  makeShowcaseContractV2Snapshot,
  rawShowcaseContractV2,
} from "../verseArch/designStudio/core/recipes/showcase/showcaseShapeContractV2.mjs";
import { PRODUCTION_SHAPE_CONTRACT_REGISTRY } from "../verseArch/designStudio/productionContractRegistry.js";
import { designStudioDefaultBindingPolicy } from "../verseArch/designStudio/designStudioDefaultBindingPolicy.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const cssRoot = resolve(ROOT, "rora-frontend/src");
const readCss = (name) => readFileSync(resolve(cssRoot, name), "utf8");

// Every stylesheet that can paint a Showcase root.
const SHOWCASE_CSS = Object.freeze([
  "verse-showcase.css",
  "verse-showcase-cabinet.css",
  "verse-showcase-promenade.css",
]);

/** Every CSS rule body that references one design token. */
function rulesUsingToken(css, token) {
  return [...css.matchAll(/\{([^{}]*)\}/g)]
    .map((match) => match[1])
    .filter((body) => body.includes(token));
}

/** Every px literal a set of rules declares as a font-size. */
function fontSizePixels(rules) {
  return rules
    .flatMap((rule) => [...rule.matchAll(/font-size:\s*([^;]+);?/g)])
    .flatMap((match) => [...match[1].matchAll(/([\d.]+)px/g)].map((m) => Number(m[1])));
}

let passed = 0;
let failed = 0;
function test(name, fn) {
  try { fn(); passed += 1; console.log(`  ✓ ${name}`); }
  catch (error) { failed += 1; console.error(`  ✗ ${name}\n    ${error.message}`); }
}

const propertyOf = (raw, surfaceKey, propertyKey) =>
  raw.presentation.surfaces.find((s) => s.surfaceKey === surfaceKey)
    .properties.find((p) => p.propertyKey === propertyKey);

// ── the delta ───────────────────────────────────────────────────────────────

test("v2 seals to its recorded hash and is not v1", () => {
  const sealed = sealShapeContract(rawShowcaseContractV2(), SHOWCASE_AUTHORITIES);
  assert.equal(sealed.identity.contractHash, SHOWCASE_V2_CONTRACT_HASH);
  assert.notEqual(SHOWCASE_V2_CONTRACT_HASH, SHOWCASE_CONTRACT_HASH);
  assert.equal(makeShowcaseContractV2Snapshot().identity.contractHash, SHOWCASE_V2_CONTRACT_HASH);
});

test("v1 is byte-identical under the successor", () => {
  rawShowcaseContractV2();
  const sealed = sealShapeContract(rawShowcaseContract(), SHOWCASE_AUTHORITIES);
  assert.equal(sealed.identity.contractHash, SHOWCASE_CONTRACT_HASH,
    "deriving v2 mutated the v1 source it was derived from");
});

test("the delta is EXACTLY one relationship and nothing else", () => {
  const v1 = rawShowcaseContract();
  const v2 = rawShowcaseContractV2();
  // Everything except the one property and the source revision must match.
  const scrub = (raw) => {
    const copy = structuredClone(raw);
    propertyOf(copy, "verse_identity", "verseTitleColor").accessibility = "<delta>";
    copy.metadata.sourceRevision = "<delta>";
    return JSON.stringify(copy);
  };
  assert.equal(scrub(v1), scrub(v2),
    "the successor changes something beyond verse_identity.verseTitleColor");
});

test("the corrected relationship is large text at 3:1 on the same bed", () => {
  const property = propertyOf(rawShowcaseContractV2(), "verse_identity", "verseTitleColor");
  assert.deepEqual(property.accessibility, {
    constraintKeys: [SHOWCASE_LARGE_TEXT_CONSTRAINT],
    contrastAgainst: { surfaceKey: "wall_canvas", propertyKey: "wallBackground" },
    minimumContrastRatio: SHOWCASE_LARGE_TEXT_RATIO,
  });
});

test("every other text relationship keeps the 4.5 body-text floor", () => {
  const v2 = rawShowcaseContractV2();
  for (const [surfaceKey, propertyKey] of [
    ["works_heading", "worksTitleColor"],
    ["featuring_heading", "featuringTitleColor"],
    ["rail_sections", "sectionTitleColor"],
  ]) {
    assert.equal(propertyOf(v2, surfaceKey, propertyKey).accessibility.minimumContrastRatio, 4.5,
      `${surfaceKey}.${propertyKey} must not inherit the large-text allowance`);
  }
});

// ── the rendered evidence ───────────────────────────────────────────────────

test("large-text classification uses the SMALLEST rendered size, in every layout", () => {
  // Derived from the COORDINATE, not from a hand-listed set of selectors: every
  // CSS rule that paints with this coordinate's token is a place it renders, and
  // a selector list goes stale the first time a layout renames a class.
  // `clamp(a,b,c)` and `min(x,y)` both bottom out at their smallest px literal.
  const sources = SHOWCASE_CSS.map(readCss).join("\n");
  const sizes = fontSizePixels(rulesUsingToken(sources, "--swz-verse-title-color"));
  // The home-rail h1 is sized on `.sw-mast.wall h1`, a rule that does not itself
  // carry the token, so its bands are read explicitly and folded in.
  const homeRail = [...readCss("verse-showcase.css")
    .matchAll(/\.sw-mast\.wall h1\s*\{[^}]*?font-size:\s*([^;]+);/g)]
    .flatMap((match) => [...match[1].matchAll(/([\d.]+)px/g)].map((m) => Number(m[1])));
  const all = [...sizes, ...homeRail];
  assert.ok(all.length >= 4, `expected every band, saw ${all.length}`);
  const smallest = Math.min(...all);
  assert.ok(
    smallest >= SHOWCASE_LARGE_TEXT_MIN_PX,
    `smallest rendered wall title is ${smallest}px, below the ${SHOWCASE_LARGE_TEXT_MIN_PX}px `
    + "large-text floor \u2014 the 3:1 classification is no longer earned",
  );
});

test("the wall title's weight is the one the large-text floor was chosen for", () => {
  for (const [name, css, selector] of [
    ["home rail", readCss("verse-showcase.css"), /\.sw-mast\.wall h1\s*\{[^}]*?font-weight:\s*(\d+)/],
    ["cabinet", readCss("verse-showcase-cabinet.css"), /h1\.sc-title\s*\{[^}]*?font-weight:\s*(\d+)/],
    ["promenade", readCss("verse-showcase-promenade.css"), /\.sp-verse-title\s*\{[^}]*?font-weight:\s*(\d+)/],
  ]) {
    const match = selector.exec(css);
    assert.ok(match, `${name} wall title no longer declares a weight`);
    assert.equal(Number(match[1]), SHOWCASE_LARGE_TEXT_WEIGHT, `${name} weight moved`);
  }
});

test("the heading coordinates that KEEP 4.5 really do render below the large-text floor", () => {
  const sources = SHOWCASE_CSS.map(readCss).join("\n");
  for (const token of ["--swz-works-title-color", "--swz-featuring-title-color"]) {
    const sizes = fontSizePixels(rulesUsingToken(sources, token));
    assert.ok(sizes.length > 0, `no sized rule paints with ${token}`);
    const smallest = Math.min(...sizes);
    assert.ok(
      smallest < SHOWCASE_LARGE_TEXT_MIN_PX,
      `${token} now renders no smaller than ${smallest}px. If it has become large `
      + "text everywhere, that is a separate, separately reviewed correction \u2014 it is "
      + "not covered by this successor.",
    );
  }
});

// ── registration, and the gate ──────────────────────────────────────────────

test("both Showcase contracts are registered and distinguishable", () => {
  const showcase = PRODUCTION_SHAPE_CONTRACT_REGISTRY.list()
    .filter((c) => c.identity.recipeKey === "showcase_wall");
  assert.deepEqual(showcase.map((c) => c.identity.contractHash).sort(),
    [SHOWCASE_CONTRACT_HASH, SHOWCASE_V2_CONTRACT_HASH].sort());
});

test("the successor is REGISTERED AND UNBOUND — new Verses still get v1", () => {
  const descriptor = designStudioDefaultBindingPolicy.descriptorForRecipeInstance({
    archetypeKey: "gallery_showcase",
    recipeKey: "showcase_wall",
    recipeVersion: "1",
    instanceStatus: "active",
  });
  assert.equal(descriptor?.shapeContractBinding?.contractHash, SHOWCASE_CONTRACT_HASH,
    "the default binding moved to v2 — binding is a separate, explicit authorization");
});

console.log(`\nshowcaseShapeContractV2: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
