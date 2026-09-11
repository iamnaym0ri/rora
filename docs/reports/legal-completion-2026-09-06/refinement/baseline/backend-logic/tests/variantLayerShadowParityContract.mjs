// =====================================================================
// Variant Layer — Phase 3 — Shadow / three-way parity contract (offline)
// =====================================================================
// Proves canonicalization is behavior-neutral across all seven recipes, that the
// fresh projections are VALID persisted-shape payloads (numeric id, previewMode
// false, top-level manifest — the Phase 3 recovery contract), that the three-way
// (D-025) classifier is correct, and that the harness is deterministic + private.
// Run: node backend-logic/tests/variantLayerShadowParityContract.mjs

import assert from "node:assert/strict";
import {
  computeVerseParity, toAggregateSafe, semanticDiffPaths, PARITY_STATUS, PARITY_CLASS,
} from "../verseArch/configCore/shadowParity.js";

let passed = 0;
let failed = 0;
function ok(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  ✗ ${name}\n      ${err && err.message}`);
  }
}

const VID = 900001; // a real positive numeric verse id for the compile boundary

const SEVEN = [
  { archetype: "hybrid_club", recipe: "hearth" },
  { archetype: "hybrid_club", recipe: "open_hours" },
  { archetype: "media_social", recipe: "discovery_loop" },
  { archetype: "boards_collections", recipe: "collection_atlas" },
  { archetype: "chat_community", recipe: "channel_hub" },
  { archetype: "editorial_journal", recipe: "reader" },
  { archetype: "gallery_showcase", recipe: "showcase_wall" },
];

function bc({ archetype, recipe }, overrides = {}) {
  return {
    archetype,
    recipe,
    name: `${recipe} space`,
    slug: `${recipe.replace(/_/g, "-")}-space`,
    tagline: "a place",
    tone: "expressive",
    privacy: "public",
    hero: { type: "palette", value: "#7c5cff" },
    designProfile: { accent: "blue" },
    behaviorOverrides: {},
    ...overrides,
  };
}
function ri({ archetype, recipe }, overrides = {}) {
  return {
    archetype_key: archetype,
    recipe_key: recipe,
    variant_key: null,
    mode_key: null,
    recipe_version: "1",
    ...overrides,
  };
}

console.log("Shadow parity — behavior neutrality + VALID persisted shape across seven recipes");
for (const pair of SEVEN) {
  ok(`${pair.archetype}/${pair.recipe}: neutral (PASS) with valid persisted projections`, () => {
    const r = computeVerseParity({
      templateKey: "aesthetic_club",
      builderConfig: bc(pair),
      recipeInstance: ri(pair),
      verseId: VID,
      opaqueId: 900000,
    });
    assert.equal(r.status, PARITY_STATUS.PASS, `neutrality diffs: ${JSON.stringify(r.neutralityDiffPaths)}`);
    assert.equal(r.neutralityDiffCount, 0);
    assert.equal(r.bEqualsC, true);
    assert.match(r.configHash, /^[0-9a-f]{64}$/);
    assert.match(r.effectiveHash, /^[0-9a-f]{64}$/);
    assert.notEqual(r.configHash, r.effectiveHash);
    // The fresh projections MUST be valid persisted payloads (Phase 3 recovery).
    for (const proj of [r._canonicalProjection, r._legacyProjection]) {
      assert.equal(proj.id, VID, "projection id must be the numeric verse id");
      assert.equal(proj.previewMode, false, "projection must not be preview-shaped");
      assert.ok(proj.manifest && typeof proj.manifest === "object", "projection must carry a top-level manifest");
      assert.ok(!("valid" in proj && "payload" in proj), "projection must not be the compiler wrapper");
    }
  });
}

console.log("Shadow parity — three-way (D-025) classification");

ok("A = B = C -> NEUTRAL", () => {
  const pair = SEVEN[4];
  // First compile the correct stored payload (A) so A === C.
  const c = computeVerseParity({ templateKey: "aesthetic_club", builderConfig: bc(pair), recipeInstance: ri(pair), verseId: VID })._canonicalProjection;
  const r = computeVerseParity({
    templateKey: "aesthetic_club", builderConfig: bc(pair), recipeInstance: ri(pair),
    storedCompiledPayload: c, verseId: VID,
  });
  assert.equal(r.status, PARITY_STATUS.PASS);
  assert.equal(r.threeWayClass, PARITY_CLASS.NEUTRAL);
  assert.equal(r.storedValid, true);
  assert.equal(r.aEqualsC, true);
});

ok("stored WRAPPER (the incident shape), B=C -> SERVED_INVALID_REFRESH", () => {
  const pair = SEVEN[5];
  const wrapper = { valid: true, warnings: [], payload: { id: "some-slug", previewMode: true, manifest: {}, routes: {} } };
  const r = computeVerseParity({
    templateKey: "aesthetic_club", builderConfig: bc(pair), recipeInstance: ri(pair),
    storedCompiledPayload: wrapper, verseId: VID,
  });
  assert.equal(r.status, PARITY_STATUS.PASS); // neutrality holds (B=C)
  assert.equal(r.storedValid, false);
  assert.equal(r.storedShape, "wrapper");
  assert.equal(r.storedProjectionStale, true);
  assert.equal(r.threeWayClass, PARITY_CLASS.SERVED_INVALID_REFRESH);
});

ok("A valid but different, B=C -> SERVED_WILL_CHANGE", () => {
  const pair = SEVEN[3];
  const c = computeVerseParity({ templateKey: "aesthetic_club", builderConfig: bc(pair), recipeInstance: ri(pair), verseId: VID })._canonicalProjection;
  const differentButValid = { ...c, name: "an older served name" }; // still valid shape, different content
  const r = computeVerseParity({
    templateKey: "aesthetic_club", builderConfig: bc(pair), recipeInstance: ri(pair),
    storedCompiledPayload: differentButValid, verseId: VID,
  });
  assert.equal(r.storedValid, true);
  assert.equal(r.aEqualsC, false);
  assert.equal(r.threeWayClass, PARITY_CLASS.SERVED_WILL_CHANGE);
});

console.log("Shadow parity — determinism + private-safety + edge cases");

ok("rerun is deterministic (same hashes + status)", () => {
  const pair = SEVEN[2];
  const a = computeVerseParity({ templateKey: "aesthetic_club", builderConfig: bc(pair), recipeInstance: ri(pair), verseId: VID, opaqueId: 1 });
  const b = computeVerseParity({ templateKey: "aesthetic_club", builderConfig: bc(pair), recipeInstance: ri(pair), verseId: VID, opaqueId: 1 });
  assert.equal(a.configHash, b.configHash);
  assert.equal(a.effectiveHash, b.effectiveHash);
  assert.equal(a.status, b.status);
  assert.deepEqual(a._canonicalProjection, b._canonicalProjection);
});

ok("aggregate-safe result carries no private config/projection", () => {
  const pair = SEVEN[0];
  const r = toAggregateSafe(
    computeVerseParity({ templateKey: "aesthetic_club", builderConfig: bc(pair, { name: "SECRET NAME" }), recipeInstance: ri(pair), verseId: VID, opaqueId: 2 })
  );
  const serialized = JSON.stringify(r);
  assert.ok(!serialized.includes("SECRET NAME"), "aggregate-safe result must not contain the verse name");
  assert.ok(!("_canonicalProjection" in r));
  assert.ok(!("_legacyProjection" in r));
  assert.ok(!("_config" in r));
});

ok("no recipe identity -> NOT_CANONICALIZABLE (never guessed)", () => {
  const r = computeVerseParity({
    templateKey: "aesthetic_club",
    builderConfig: { name: "identity-less", hero: { type: "color", value: "#000" } },
    recipeInstance: null,
    verseId: VID,
    opaqueId: 3,
  });
  assert.equal(r.status, PARITY_STATUS.NOT_CANONICALIZABLE);
  assert.equal(r.reason, "no_recipe_identity");
});

ok("identity conflict -> NOT_CANONICALIZABLE", () => {
  const r = computeVerseParity({
    templateKey: "aesthetic_club",
    builderConfig: bc({ archetype: "editorial_journal", recipe: "reader" }),
    recipeInstance: ri({ archetype: "media_social", recipe: "discovery_loop" }),
    verseId: VID,
    opaqueId: 4,
  });
  assert.equal(r.status, PARITY_STATUS.NOT_CANONICALIZABLE);
  assert.equal(r.reason, "identity_conflict");
});

ok("non-integer builder value -> NOT_CANONICALIZABLE (unsupported_builder_value)", () => {
  const pair = SEVEN[2];
  const r = computeVerseParity({
    templateKey: "aesthetic_club",
    builderConfig: bc(pair, { designProfile: { opacity: 0.5 } }),
    recipeInstance: ri(pair),
    verseId: VID,
    opaqueId: 5,
  });
  assert.equal(r.status, PARITY_STATUS.NOT_CANONICALIZABLE);
  assert.equal(r.reason, "unsupported_builder_value");
});

ok("missing numeric verseId -> NOT_CANONICALIZABLE (projection_invalid)", () => {
  const pair = SEVEN[1];
  const r = computeVerseParity({
    templateKey: "aesthetic_club", builderConfig: bc(pair), recipeInstance: ri(pair),
    verseId: null, opaqueId: "v#opaque",
  });
  assert.equal(r.status, PARITY_STATUS.NOT_CANONICALIZABLE);
  assert.match(r.reason, /^projection_invalid:/);
});

ok("semanticDiffPaths ignores volatile keys + reports only paths", () => {
  const a = { name: "x", updatedAt: 1, nested: { compiledAt: 2, v: 1 } };
  const b = { name: "x", updatedAt: 999, nested: { compiledAt: 888, v: 1 } };
  assert.deepEqual(semanticDiffPaths(a, b), []);
  const c = { name: "x", nested: { v: 2 } };
  const paths = semanticDiffPaths(a, c);
  assert.deepEqual(paths, ["/nested/v"]);
});

console.log(`\nShadow parity contract: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
