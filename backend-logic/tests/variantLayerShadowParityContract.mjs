// =====================================================================
// Variant Layer — Phase 3 — Shadow parity contract (offline, real compiler)
// =====================================================================
// Proves canonicalization is behavior-neutral across all seven recipes and that
// the harness is deterministic, private-safe, and honest about edge cases.
// Run: node backend-logic/tests/variantLayerShadowParityContract.mjs

import assert from "node:assert/strict";
import { computeVerseParity, toAggregateSafe, semanticDiffPaths, PARITY_STATUS } from "../verseArch/configCore/shadowParity.js";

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
    tagline: "a place",
    hero: { type: "color", value: "#101020" },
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

console.log("Shadow parity — behavior neutrality across seven recipes");
for (const pair of SEVEN) {
  ok(`${pair.archetype}/${pair.recipe}: canonicalization is behavior-neutral (PASS)`, () => {
    const r = computeVerseParity({
      templateKey: "aesthetic_club",
      builderConfig: bc(pair),
      recipeInstance: ri(pair),
      opaqueId: 900000,
    });
    assert.equal(r.status, PARITY_STATUS.PASS, `neutrality diffs: ${JSON.stringify(r.neutralityDiffPaths)}`);
    assert.equal(r.neutralityDiffCount, 0);
    assert.match(r.configHash, /^[0-9a-f]{64}$/);
    assert.match(r.effectiveHash, /^[0-9a-f]{64}$/);
    assert.notEqual(r.configHash, r.effectiveHash);
  });
}

console.log("Shadow parity — determinism + private-safety + edge cases");

ok("rerun is deterministic (same hashes + status)", () => {
  const pair = SEVEN[2];
  const a = computeVerseParity({ templateKey: "aesthetic_club", builderConfig: bc(pair), recipeInstance: ri(pair), opaqueId: 1 });
  const b = computeVerseParity({ templateKey: "aesthetic_club", builderConfig: bc(pair), recipeInstance: ri(pair), opaqueId: 1 });
  assert.equal(a.configHash, b.configHash);
  assert.equal(a.effectiveHash, b.effectiveHash);
  assert.equal(a.status, b.status);
});

ok("aggregate-safe result carries no private config/projection", () => {
  const pair = SEVEN[0];
  const r = toAggregateSafe(
    computeVerseParity({ templateKey: "aesthetic_club", builderConfig: bc(pair, { name: "SECRET NAME" }), recipeInstance: ri(pair), opaqueId: 2 })
  );
  const serialized = JSON.stringify(r);
  assert.ok(!serialized.includes("SECRET NAME"), "aggregate-safe result must not contain the verse name");
  assert.ok(!("_canonicalProjection" in r));
  assert.ok(!("_config" in r));
});

ok("no recipe identity -> NOT_CANONICALIZABLE (never guessed)", () => {
  const r = computeVerseParity({
    templateKey: "aesthetic_club",
    builderConfig: { name: "identity-less", hero: { type: "color", value: "#000" } },
    recipeInstance: null,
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
    opaqueId: 5,
  });
  assert.equal(r.status, PARITY_STATUS.NOT_CANONICALIZABLE);
  assert.equal(r.reason, "unsupported_builder_value");
});

ok("stale stored projection is flagged (still PASS on neutrality)", () => {
  const pair = SEVEN[5];
  const r = computeVerseParity({
    templateKey: "aesthetic_club",
    builderConfig: bc(pair),
    recipeInstance: ri(pair),
    storedCompiledPayload: { name: "totally different", routes: { old: true } },
    opaqueId: 6,
  });
  assert.equal(r.status, PARITY_STATUS.PASS); // neutrality holds
  assert.equal(r.storedProjectionStale, true); // stored payload differs -> refresh at cutover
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
