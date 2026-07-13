// =====================================================================
// Variant Layer — Phase 3 — W-1 canonical admin-patch builder contract
// =====================================================================
// Proves buildCanonicalAdminMutation (the pure core of the W-1 canonical lane):
// merge coherence, the CRITICAL no-revert property (a second edit must merge onto
// the current canonical surface, not the frozen builder_config), mutation
// classification, and typed rejection. Offline (no DB).
// Run: node backend-logic/tests/variantLayerAdminPatchCanonicalContract.mjs

import assert from "node:assert/strict";
import { buildCanonicalAdminMutation } from "../verseArch/configCore/adminPatchCanonical.js";
import { translateLegacyToCanonical, canonicalToCompilerInput } from "../verseArch/configCore/legacyTranslator.js";

let passed = 0, failed = 0;
function ok(name, fn) {
  try { fn(); passed += 1; console.log(`  ✓ ${name}`); }
  catch (err) { failed += 1; console.error(`  ✗ ${name}\n      ${err && err.message}`); }
}

const RI = { archetype_key: "aesthetic_club", recipe_key: "channel_hub", variant_key: "studio", mode_key: "rooms", starter_key: "s1", recipe_version: "1" };

// A canonical config built the way cutover builds it (builderSurface verbatim).
function makeCanonical(surface) {
  return translateLegacyToCanonical({ builderConfig: surface, recipeInstance: RI, manifest: null }).config;
}

console.log("buildCanonicalAdminMutation — merge + coherence");

ok("design change -> instant/none, afterConfig L0-valid, surface reflects patch", () => {
  const surface = { archetype: "aesthetic_club", recipe: "channel_hub", name: "A", styleProfile: "noir" };
  const merged = { ...surface, styleProfile: "ivory" };
  const out = buildCanonicalAdminMutation({ mergedSurface: merged, recipeInstance: RI, changedKeys: ["styleProfile"] });
  assert.equal(out.mutationClass, "instant");
  assert.equal(out.sideEffectClass, "none");
  assert.equal(out.afterConfig.builderSurface.styleProfile, "ivory");
  assert.equal(out.afterConfig.builderSurface.name, "A");
  assert.deepEqual(out.touchedPaths, [""]);
});

// THE key correctness property: a second edit merges onto the CURRENT canonical
// surface (recovered via canonicalToCompilerInput), so the first edit survives.
ok("second edit does NOT revert the first (merge base = current canonical surface)", () => {
  // rev1: owner set name=A
  const cfgRev1 = makeCanonical({ archetype: "aesthetic_club", recipe: "channel_hub", name: "A", tagline: "X" });
  // rev2: owner changes name -> B (merge onto rev1's surface)
  const base2 = canonicalToCompilerInput(cfgRev1);
  const merged2 = { ...base2, name: "B" };
  const out2 = buildCanonicalAdminMutation({ mergedSurface: merged2, recipeInstance: RI, changedKeys: ["name"] });
  const cfgRev2 = out2.afterConfig;
  assert.equal(cfgRev2.builderSurface.name, "B");
  assert.equal(cfgRev2.builderSurface.tagline, "X"); // untouched field preserved
  // rev3: owner changes tagline -> Y (merge onto rev2's surface, NOT the frozen builder_config)
  const base3 = canonicalToCompilerInput(cfgRev2);
  const merged3 = { ...base3, tagline: "Y" };
  const out3 = buildCanonicalAdminMutation({ mergedSurface: merged3, recipeInstance: RI, changedKeys: ["tagline"] });
  assert.equal(out3.afterConfig.builderSurface.name, "B");   // rev2's name change SURVIVES
  assert.equal(out3.afterConfig.builderSurface.tagline, "Y");
});

ok("behaviorOverrides change -> transactional/compensable", () => {
  const merged = { archetype: "aesthetic_club", recipe: "channel_hub", name: "A", behaviorOverrides: { "feed.sort": { defaultSort: "latest" } } };
  const out = buildCanonicalAdminMutation({ mergedSurface: merged, recipeInstance: RI, changedKeys: [], behaviorsProvided: true });
  assert.equal(out.mutationClass, "transactional");
  assert.equal(out.sideEffectClass, "compensable");
  // overrides derived view carries the behavior id (policy stays verbatim in surface).
  assert.deepEqual(out.afterConfig.overrides, { behaviorIds: ["feed.sort"] });
});

ok("identity key in changedKeys -> migration class", () => {
  const merged = { archetype: "aesthetic_club", recipe: "channel_hub", name: "A" };
  const out = buildCanonicalAdminMutation({ mergedSurface: merged, recipeInstance: RI, changedKeys: ["recipe"] });
  assert.equal(out.mutationClass, "migration");
});

ok("patch descriptor is canonicalize-safe (sorted keys + boolean)", () => {
  const merged = { archetype: "aesthetic_club", recipe: "channel_hub", name: "A", tagline: "T" };
  const out = buildCanonicalAdminMutation({ mergedSurface: merged, recipeInstance: RI, changedKeys: ["tagline", "name"], behaviorsProvided: false });
  assert.deepEqual(out.patch, { changedKeys: ["name", "tagline"], behaviorsChanged: false });
});

ok("unsupported (non-integer) value -> typed unsupported_builder_value", () => {
  const merged = { archetype: "aesthetic_club", recipe: "channel_hub", name: "A", weight: 1.5 };
  assert.throws(() => buildCanonicalAdminMutation({ mergedSurface: merged, recipeInstance: RI, changedKeys: ["weight"] }),
    (e) => e.code === "unsupported_builder_value");
});

ok("identity conflict (surface disagrees with instance) -> identity_conflict", () => {
  const merged = { archetype: "aesthetic_club", recipe: "reader", name: "A" }; // recipe != instance channel_hub
  assert.throws(() => buildCanonicalAdminMutation({ mergedSurface: merged, recipeInstance: RI, changedKeys: ["recipe"] }),
    (e) => e.code === "identity_conflict");
});

console.log(`\nAdmin-patch canonical contract: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
