// =====================================================================
// Variant Layer — Phase 3 — Resolver + Translator + Provider offline contract
// =====================================================================
// Pure, no-DB proof of the Phase 3 configuration engine (brief §25 A/B + §11).
// Run: node backend-logic/tests/variantLayerResolverTranslatorContract.mjs

import assert from "node:assert/strict";
import { configHash } from "../verseArch/configCore/canonicalJson.js";
import { validateConfigL0 } from "../verseArch/configCore/configCoreSchema.js";
import {
  resolveEffectiveConfig,
  computeEffectiveHash,
  RESOLVER_VERSION,
  ResolverError,
  REAL_RELATIONSHIP_CONTRACTS,
} from "../verseArch/configCore/resolverV1.js";
import {
  translateLegacyToCanonical,
  canonicalToCompilerInput,
  legacySourceHash,
  TRANSLATOR_VERSION,
  TranslationError,
} from "../verseArch/configCore/legacyTranslator.js";
import { decideConfigLane, CONFIG_LANES, ConfigProviderError } from "../verseArch/configCore/configProvider.js";

let passed = 0;
let failed = 0;
function ok(name, fn) {
  try {
    fn();
    passed += 1;
    // eslint-disable-next-line no-console
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed += 1;
    // eslint-disable-next-line no-console
    console.error(`  ✗ ${name}\n      ${err && err.message}`);
  }
}

// The seven recipe keys represented among eligible Verses (archetype/recipe).
const SEVEN_RECIPES = [
  { archetype: "hybrid_club", recipe: "channel_hub" },
  { archetype: "hybrid_club", recipe: "open_hours" },
  { archetype: "hybrid_club", recipe: "hearth" },
  { archetype: "editorial_journal", recipe: "reader" },
  { archetype: "gallery_showcase", recipe: "showcase_wall" },
  { archetype: "boards_collections", recipe: "collection_atlas" },
  { archetype: "media_social", recipe: "discovery_loop" },
];

function sampleBuilderConfig(overrides = {}) {
  return {
    archetype: "media_social",
    recipe: "discovery_loop",
    variant: "signal_room",
    mode: "standard",
    styleProfile: "electric",
    designProfile: { accent: "#3355ff", density: "cozy" },
    name: "My Loop",
    tagline: "signals only",
    hero: { type: "color", value: "#101020" },
    accent_color: "#3355ff",
    tone: "electric",
    feedFamily: "text_image",
    feedCompositionMode: "image_first",
    layoutPreset: "mosaic",
    useDrawer: true,
    navbarPreset: "lanes",
    feedSort: "trending",
    defaultSurface: "discover",
    navbar: { slots: [{ id: "discover" }, { id: "featured" }] },
    chatRooms: [],
    features: { signals: true },
    recipeStarter: "seeded",
    behaviorOverrides: { softPresence: { policy: { enabled: true } } },
    ...overrides,
  };
}

function sampleRecipeInstance(overrides = {}) {
  return {
    id: "00000000-0000-0000-0000-000000000001",
    verse_id: 900001,
    archetype_key: "media_social",
    recipe_key: "discovery_loop",
    variant_key: "signal_room",
    mode_key: "standard",
    starter_key: "seeded",
    recipe_version: "1",
    catalog_version: "v2",
    ...overrides,
  };
}

// ─────────────────────────────────────────────────────────────────────
console.log("A. Resolver v1");

ok("A1 same inputs -> byte-identical effective output", () => {
  const { config } = translateLegacyToCanonical({ builderConfig: sampleBuilderConfig(), recipeInstance: sampleRecipeInstance() });
  const a = resolveEffectiveConfig({ config });
  const b = resolveEffectiveConfig({ config });
  assert.equal(configHash(a.effective), configHash(b.effective));
  assert.deepEqual(a.effective, b.effective);
});

ok("A2 same output -> identical effective_hash", () => {
  const { config } = translateLegacyToCanonical({ builderConfig: sampleBuilderConfig(), recipeInstance: sampleRecipeInstance() });
  assert.equal(computeEffectiveHash(config), computeEffectiveHash(config));
});

ok("A2b reordered config keys -> identical effective_hash", () => {
  const { config } = translateLegacyToCanonical({ builderConfig: sampleBuilderConfig(), recipeInstance: sampleRecipeInstance() });
  const reordered = {};
  for (const k of Object.keys(config).reverse()) reordered[k] = config[k];
  assert.equal(computeEffectiveHash(reordered), computeEffectiveHash(config));
});

ok("A3 meaningful effective change -> different effective_hash", () => {
  const { config } = translateLegacyToCanonical({ builderConfig: sampleBuilderConfig(), recipeInstance: sampleRecipeInstance() });
  const changed = JSON.parse(JSON.stringify(config));
  changed.recipeModeKey = "premium";
  assert.notEqual(computeEffectiveHash(changed), computeEffectiveHash(config));
});

ok("A4 config_hash and effective_hash are distinct (D-018)", () => {
  const { config } = translateLegacyToCanonical({ builderConfig: sampleBuilderConfig(), recipeInstance: sampleRecipeInstance() });
  const cfgH = configHash(config);
  const effH = computeEffectiveHash(config);
  assert.notEqual(cfgH, effH);
  assert.match(effH, /^[0-9a-f]{64}$/);
});

ok("A5 activeClamps deterministic + empty by default (no fake clamp)", () => {
  const { config } = translateLegacyToCanonical({ builderConfig: sampleBuilderConfig(), recipeInstance: sampleRecipeInstance() });
  const r = resolveEffectiveConfig({ config });
  assert.deepEqual(r.activeClamps, []);
  // real supplied constraints -> deterministically sorted
  const r2 = resolveEffectiveConfig({
    config,
    platformConstraints: [
      { clampKey: "zeta", reason: "z" },
      { clampKey: "alpha", reason: "a" },
    ],
  });
  assert.deepEqual(r2.activeClamps.map((c) => c.clampKey), ["alpha", "zeta"]);
});

ok("A6 availability reasons deterministic + L2/L3 not active", () => {
  const { config } = translateLegacyToCanonical({ builderConfig: sampleBuilderConfig(), recipeInstance: sampleRecipeInstance() });
  const r = resolveEffectiveConfig({ config });
  const byFeature = Object.fromEntries(r.availability.map((a) => [a.feature, a]));
  assert.equal(byFeature.l2_recipe_contract.available, false);
  assert.equal(byFeature.l3_capability_delegation.available, false);
  // sorted
  const feats = r.availability.map((a) => a.feature);
  assert.deepEqual(feats, [...feats].sort());
});

ok("A7 legacy_open does not clamp (permit_all envelope)", () => {
  const { config } = translateLegacyToCanonical({ builderConfig: sampleBuilderConfig(), recipeInstance: sampleRecipeInstance() });
  const r = resolveEffectiveConfig({ config });
  assert.equal(r.relationshipContractKey, "legacy_open");
  assert.equal(r.effective.relationshipContract.envelope, "permit_all");
  assert.deepEqual(r.activeClamps, []);
});

ok("A8 unsupported/real relationship key rejects explicitly", () => {
  const { config } = translateLegacyToCanonical({ builderConfig: sampleBuilderConfig(), recipeInstance: sampleRecipeInstance() });
  for (const key of REAL_RELATIONSHIP_CONTRACTS) {
    const c = { ...config, relationshipContractKey: key };
    assert.throws(() => resolveEffectiveConfig({ config: c }), (e) => e instanceof ResolverError && e.code === "relationship_contract_not_active");
  }
  const unknown = { ...config, relationshipContractKey: "made_up" };
  assert.throws(() => resolveEffectiveConfig({ config: unknown }), (e) => e instanceof ResolverError && e.code === "unknown_relationship_contract");
});

ok("A9 capabilities reflect owner-only enforcement, not L3 delegation", () => {
  const { config } = translateLegacyToCanonical({ builderConfig: sampleBuilderConfig(), recipeInstance: sampleRecipeInstance() });
  const r = resolveEffectiveConfig({ config });
  assert.equal(r.capabilities.model, "owner_only");
  assert.equal(r.capabilities.delegatedRoles, false);
  assert.equal(r.capabilities.l3Active, false);
});

ok("A10 resolverVersion participates in effective output", () => {
  const { config } = translateLegacyToCanonical({ builderConfig: sampleBuilderConfig(), recipeInstance: sampleRecipeInstance() });
  const r = resolveEffectiveConfig({ config });
  assert.equal(r.effective.resolverVersion, RESOLVER_VERSION);
});

// ─────────────────────────────────────────────────────────────────────
console.log("B. Translator");

ok("B11 all seven recipes translate to L0-valid canonical config", () => {
  for (const { archetype, recipe } of SEVEN_RECIPES) {
    const bc = sampleBuilderConfig({ archetype, recipe, variant: undefined });
    const ri = sampleRecipeInstance({ archetype_key: archetype, recipe_key: recipe, variant_key: null });
    const { config } = translateLegacyToCanonical({ builderConfig: bc, recipeInstance: ri });
    assert.equal(config.identity.archetypeKey, archetype);
    assert.equal(config.identity.recipeKey, recipe);
    assert.equal(config.relationshipContractKey, "legacy_open");
    assert.equal(config.layoutProfile.key, `${recipe}.canonical`);
    // must pass L0 structural validation
    validateConfigL0(config);
  }
});

ok("B12 known legacy variant -> explicit legacy origin provenance", () => {
  const { config } = translateLegacyToCanonical({
    builderConfig: sampleBuilderConfig({ variant: "signal_room" }),
    recipeInstance: sampleRecipeInstance({ variant_key: "signal_room" }),
  });
  assert.equal(config.origin.variantPresetKey, "legacy:discovery_loop:signal_room");
  assert.equal(config.origin.variantPresetVersion, "legacy");
  assert.equal(config.origin.legacyVariantKey, "signal_room");
});

ok("B13 unknown/absent variant -> explicit legacy provenance, no modern preset", () => {
  const { config } = translateLegacyToCanonical({
    builderConfig: sampleBuilderConfig({ variant: undefined }),
    recipeInstance: sampleRecipeInstance({ variant_key: null }),
  });
  assert.equal(config.origin.variantPresetKey, "legacy:discovery_loop");
  assert.equal(config.origin.variantPresetVersion, "legacy");
  assert.ok(!("legacyVariantKey" in config.origin));
});

ok("B14 Mode preserved verbatim", () => {
  const { config } = translateLegacyToCanonical({
    builderConfig: sampleBuilderConfig({ mode: "premium" }),
    recipeInstance: sampleRecipeInstance({ mode_key: "premium" }),
  });
  assert.equal(config.recipeModeKey, "premium");
});

ok("B15 designProfile tokens preserved (verbatim in compiler surface)", () => {
  const tokens = { accent: "#abcdef", density: "spacious", extra: 3 };
  const { config } = translateLegacyToCanonical({
    builderConfig: sampleBuilderConfig({ designProfile: tokens, styleProfile: "ink" }),
    recipeInstance: sampleRecipeInstance(),
  });
  // structured view carries the style-profile key/version...
  assert.equal(config.designProfile.key, "ink");
  assert.equal(config.designProfile.version, "1");
  // ...and the actual token object is preserved verbatim for the compiler.
  assert.deepEqual(config.builderSurface.designProfile, tokens);
});

ok("B16 behaviorOverrides preserved (verbatim surface + sorted id view)", () => {
  const bo = { softPresence: { policy: { enabled: false } }, drops: { policy: { max: 5 } } };
  const { config } = translateLegacyToCanonical({
    builderConfig: sampleBuilderConfig({ behaviorOverrides: bo }),
    recipeInstance: sampleRecipeInstance(),
  });
  // resolver-facing view = sorted overridden behavior ids
  assert.deepEqual(config.overrides.behaviorIds, ["drops", "softPresence"]);
  // full policy payloads preserved verbatim for the compiler
  assert.deepEqual(config.builderSurface.behaviorOverrides, bo);
});

ok("B16b builder_config with a non-integer number is rejected typed", () => {
  assert.throws(
    () =>
      translateLegacyToCanonical({
        builderConfig: sampleBuilderConfig({ designProfile: { opacity: 0.5 } }),
        recipeInstance: sampleRecipeInstance(),
      }),
    (e) => e instanceof TranslationError && e.code === "unsupported_builder_value"
  );
});

ok("B17 missing optional fields -> permit_all defaults, no invented restriction", () => {
  const bc = { archetype: "editorial_journal", recipe: "reader", name: "bare" };
  const ri = sampleRecipeInstance({ archetype_key: "editorial_journal", recipe_key: "reader", variant_key: null, mode_key: null, starter_key: null });
  const { config } = translateLegacyToCanonical({ builderConfig: bc, recipeInstance: ri });
  assert.deepEqual(config.participationPolicy, { envelope: "permit_all" });
  assert.ok(!("recipeModeKey" in config)); // no mode -> field omitted
  validateConfigL0(config);
});

ok("B18 identity conflict rejects (builder_config disagrees with instance)", () => {
  assert.throws(
    () =>
      translateLegacyToCanonical({
        builderConfig: sampleBuilderConfig({ recipe: "reader", archetype: "editorial_journal" }),
        recipeInstance: sampleRecipeInstance({ recipe_key: "discovery_loop", archetype_key: "media_social" }),
      }),
    (e) => e instanceof TranslationError && e.code === "identity_conflict"
  );
});

ok("B19 no recipe identity -> refuse to guess (PINNED_LEGACY territory)", () => {
  assert.throws(
    () => translateLegacyToCanonical({ builderConfig: { name: "identity-less" }, recipeInstance: null }),
    (e) => e instanceof TranslationError && e.code === "no_recipe_identity"
  );
});

ok("B20 translation is pure + versioned; provenance carries versions", () => {
  const bc = sampleBuilderConfig();
  const a = translateLegacyToCanonical({ builderConfig: bc, recipeInstance: sampleRecipeInstance() });
  const b = translateLegacyToCanonical({ builderConfig: bc, recipeInstance: sampleRecipeInstance() });
  assert.equal(configHash(a.config), configHash(b.config));
  assert.equal(a.provenance.translatorVersion, TRANSLATOR_VERSION);
  assert.equal(a.provenance.legacySourceHash, legacySourceHash(bc));
  assert.match(a.provenance.legacySourceHash, /^[0-9a-f]{64}$/);
});

ok("B21 unsupported override attempting identity mutation rejects", () => {
  assert.throws(
    () =>
      translateLegacyToCanonical({
        builderConfig: sampleBuilderConfig({ behaviorOverrides: { recipe: { policy: {} } } }),
        recipeInstance: sampleRecipeInstance(),
      }),
    (e) => e instanceof TranslationError && e.code === "unsupported_override"
  );
});

// ─────────────────────────────────────────────────────────────────────
console.log("C. Round-trip projection parity");

ok("C1 canonicalToCompilerInput restores builder_config faithfully", () => {
  const bc = sampleBuilderConfig();
  const { config } = translateLegacyToCanonical({ builderConfig: bc, recipeInstance: sampleRecipeInstance() });
  const restored = canonicalToCompilerInput(config);
  // every compiler-relevant field survives the round-trip
  for (const key of Object.keys(bc)) {
    assert.deepEqual(restored[key], bc[key], `field ${key} must round-trip`);
  }
});

ok("C2 round-trip stable across translate->restore->translate", () => {
  const bc = sampleBuilderConfig();
  const { config: c1 } = translateLegacyToCanonical({ builderConfig: bc, recipeInstance: sampleRecipeInstance() });
  const restored = canonicalToCompilerInput(c1);
  const { config: c2 } = translateLegacyToCanonical({ builderConfig: restored, recipeInstance: sampleRecipeInstance() });
  assert.equal(configHash(c1), configHash(c2));
});

ok("C3 D-023 structured identity WINS over a divergent envelope", () => {
  const bc = sampleBuilderConfig();
  const { config } = translateLegacyToCanonical({ builderConfig: bc, recipeInstance: sampleRecipeInstance() });
  // Corrupt the compatibility envelope so it disagrees with structured identity.
  const tampered = {
    ...config,
    builderSurface: { ...config.builderSurface, archetype: "hijacked_archetype", recipe: "hijacked_recipe" },
  };
  const restored = canonicalToCompilerInput(tampered);
  // Structured identity must overlay the tampered surface (structured wins).
  assert.equal(restored.archetype, config.identity.archetypeKey);
  assert.equal(restored.recipe, config.identity.recipeKey);
  assert.notEqual(restored.archetype, "hijacked_archetype");
});

// ─────────────────────────────────────────────────────────────────────
console.log("D. Authority-aware provider lanes");

ok("D1 predefined lane isolates from Config Core", () => {
  const r = decideConfigLane({ isPredefined: true, builderConfig: sampleBuilderConfig() });
  assert.equal(r.lane, CONFIG_LANES.PREDEFINED);
  assert.equal(r.effective, null);
  assert.equal(r.canonicalConfig, null);
});

ok("D2 canonical lane reads canonical only + resolves", () => {
  const { config } = translateLegacyToCanonical({ builderConfig: sampleBuilderConfig(), recipeInstance: sampleRecipeInstance() });
  const r = decideConfigLane({ authority: "canonical", isPredefined: false, canonicalConfig: config });
  assert.equal(r.lane, CONFIG_LANES.CANONICAL);
  assert.match(r.effectiveHash, /^[0-9a-f]{64}$/);
  assert.equal(r.effectiveHash, computeEffectiveHash(config));
});

ok("D3 canonical authority with no config rejects (never falls through)", () => {
  assert.throws(
    () => decideConfigLane({ authority: "canonical", isPredefined: false, canonicalConfig: null }),
    (e) => e instanceof ConfigProviderError && e.code === "canonical_config_missing"
  );
});

ok("D4 pinned-legacy lane uses builder_config, no translation/init", () => {
  const r = decideConfigLane({ authority: "legacy", pinnedLegacy: true, isPredefined: false, builderConfig: sampleBuilderConfig() });
  assert.equal(r.lane, CONFIG_LANES.PINNED_LEGACY);
  assert.equal(r.canonicalConfig, null);
});

ok("D5 eligible-legacy lane translates in-memory (adapter, no write)", () => {
  const r = decideConfigLane({
    authority: "legacy",
    isPredefined: false,
    builderConfig: sampleBuilderConfig(),
    recipeInstance: sampleRecipeInstance(),
  });
  assert.equal(r.lane, CONFIG_LANES.TRANSLATED_LEGACY);
  assert.match(r.effectiveHash, /^[0-9a-f]{64}$/);
  // compiler input is byte-identical to builder_config (projection unchanged)
  assert.deepEqual(r.compilerInput, sampleBuilderConfig());
});

// ─────────────────────────────────────────────────────────────────────
console.log(`\nResolver/Translator/Provider contract: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
