// Verse Recipe Instance Persistence (2026-05-22)
// ----------------------------------------------------------------------------
// Pure-helper contract tests for the recipe instance service.
//
// Covers:
//   - extractRecipeIdentity: precedence of compiled manifest over builder
//     config; degraded paths (no recipe present, missing archetype, malformed
//     builder config); design profile passthrough.
//   - computeStarterExpected: counts and key listings from manifest
//     starterStructure.
//   - buildStarterIndex: index shape, channel sub-map keying.
//   - computeDriftSummary: classification of starter_seed vs owner_created vs
//     missing starter rows; has_drift latch.
//
// No database connectivity required: every helper is invoked against
// synthetic builder_config / compiled_payload literals.

import {
  extractRecipeIdentity,
  computeStarterExpected,
  buildStarterIndex,
  computeDriftSummary,
  RECIPE_ORIGIN_KIND,
} from "../verseArch/services/recipeInstanceService.js";

let passed = 0;
let failed = 0;
const failures = [];

function assert(label, value) {
  if (value) { passed += 1; return; }
  failed += 1;
  failures.push(`✗ ${label}`);
}

function eq(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures.push(`✗ ${label}\n    expected: ${JSON.stringify(expected)}\n    actual:   ${JSON.stringify(actual)}`);
  ok ? (passed += 1) : (failed += 1);
}

// ─── Fixtures ─────────────────────────────────────────────────────────────

const builderConfigBase = {
  archetype: "chat_community",
  recipe:    "channel_hub",
  variant:   "public_community",
  mode:      "default",
  recipeStarter: "cozy_crew",
  designProfile: { palette: "violet" },
  name: "Test Verse",
  slug: "test-verse",
};

const compiledPayloadBase = {
  manifest: {
    runtime: { archetype: "chat_community" },
    recipe: {
      key: "channel_hub",
      starter: "cozy_crew",
      variant: { key: "public_community" },
      mode: { key: "default" },
      starterStructure: {
        chatrooms: [
          {
            slug: "main",
            name: "main",
            channels: [
              { slug: "general",     name: "general" },
              { slug: "introductions", name: "introductions" },
            ],
          },
          {
            slug: "lounge",
            name: "lounge",
            channels: [
              { slug: "off-topic", name: "off-topic" },
            ],
          },
        ],
      },
    },
  },
};

// ─── extractRecipeIdentity ────────────────────────────────────────────────

{
  const id = extractRecipeIdentity({
    builderConfig: builderConfigBase,
    compiledPayload: compiledPayloadBase,
  });
  assert("identity hasRecipe=true on a recipe-built verse", id.hasRecipe === true);
  eq("identity.archetypeKey",   id.archetypeKey, "chat_community");
  eq("identity.recipeKey",      id.recipeKey,    "channel_hub");
  eq("identity.variantKey",     id.variantKey,   "public_community");
  eq("identity.modeKey",        id.modeKey,      "default");
  eq("identity.starterKey",     id.starterKey,   "cozy_crew");
  eq("identity.designProfile",  id.designProfile, { palette: "violet" });
}

{
  // No recipe key anywhere → hasRecipe=false
  const id = extractRecipeIdentity({
    builderConfig:  { archetype: "chat_community", name: "no-recipe" },
    compiledPayload: { manifest: { runtime: { archetype: "chat_community" } } },
  });
  assert("identity hasRecipe=false when no recipe key present", id.hasRecipe === false);
}

{
  // Compiled manifest wins when builder config recipe key is empty string
  const id = extractRecipeIdentity({
    builderConfig: { archetype: "", recipe: "", name: "x" },
    compiledPayload: compiledPayloadBase,
  });
  assert("identity falls back to compiled manifest for recipe identity", id.hasRecipe === true);
  eq("identity.recipeKey from manifest", id.recipeKey, "channel_hub");
  eq("identity.archetypeKey from manifest runtime", id.archetypeKey, "chat_community");
}

{
  // No archetype anywhere → hasRecipe=false (we require both)
  const id = extractRecipeIdentity({
    builderConfig: { recipe: "channel_hub" },
    compiledPayload: { manifest: { recipe: { key: "channel_hub" } } },
  });
  assert("identity hasRecipe=false when archetype missing", id.hasRecipe === false);
}

// ─── computeStarterExpected ───────────────────────────────────────────────

{
  const exp = computeStarterExpected(compiledPayloadBase);
  eq("starterExpected.rooms",        exp.rooms,    2);
  eq("starterExpected.channels",     exp.channels, 3);
  eq("starterExpected.roomKeys",     exp.roomKeys.sort(), ["lounge", "main"]);
  eq("starterExpected.channelKeys",  exp.channelKeys.sort(), [
    "lounge/off-topic",
    "main/general",
    "main/introductions",
  ]);
}

{
  // No starter structure → zeros, not undefineds
  const exp = computeStarterExpected({ manifest: { recipe: { key: "x" } } });
  eq("starterExpected zero when no starterStructure", exp, {
    rooms: 0, channels: 0, roomKeys: [], channelKeys: [],
  });
}

{
  // No manifest at all → zeros
  const exp = computeStarterExpected(null);
  eq("starterExpected zero when payload null", exp, {
    rooms: 0, channels: 0, roomKeys: [], channelKeys: [],
  });
}

// ─── buildStarterIndex ────────────────────────────────────────────────────

{
  const idx = buildStarterIndex(compiledPayloadBase);
  assert("buildStarterIndex returns a Map", idx instanceof Map);
  assert("buildStarterIndex includes 'main' room", idx.has("main"));
  assert("buildStarterIndex includes 'lounge' room", idx.has("lounge"));
  const mainEntry = idx.get("main");
  assert("starter index 'main' has channel sub-map", mainEntry.channels instanceof Map);
  assert("starter index 'main' channels has 'general'", mainEntry.channels.has("general"));
  assert("starter index 'main' channels has 'introductions'", mainEntry.channels.has("introductions"));
}

{
  const idx = buildStarterIndex({ manifest: { recipe: { key: "x" } } });
  assert("buildStarterIndex returns null when no starterStructure", idx === null);
}

// ─── computeDriftSummary ──────────────────────────────────────────────────

{
  // Perfect parity: all starter rooms + channels are live and stamped
  // correctly.
  const liveRooms = [
    { id: 1, recipe_origin_key: "main",    recipe_origin_kind: RECIPE_ORIGIN_KIND.STARTER_SEED },
    { id: 2, recipe_origin_key: "lounge",  recipe_origin_kind: RECIPE_ORIGIN_KIND.STARTER_SEED },
  ];
  const liveChannels = [
    { id: 11, recipe_origin_key: "main/general",         recipe_origin_kind: RECIPE_ORIGIN_KIND.STARTER_SEED },
    { id: 12, recipe_origin_key: "main/introductions",   recipe_origin_kind: RECIPE_ORIGIN_KIND.STARTER_SEED },
    { id: 13, recipe_origin_key: "lounge/off-topic",     recipe_origin_kind: RECIPE_ORIGIN_KIND.STARTER_SEED },
  ];
  const drift = computeDriftSummary({
    compiledPayload: compiledPayloadBase,
    liveRooms,
    liveChannels,
  });
  assert("drift.has_drift=false at parity", drift.has_drift === false);
  eq("drift.starter_expected.rooms at parity",    drift.starter_expected.rooms, 2);
  eq("drift.live_starter_present.rooms at parity", drift.live_starter_present.rooms, 2);
  eq("drift.live_owner_added at parity", drift.live_owner_added, { rooms: 0, channels: 0 });
  eq("drift.missing_starter empty at parity", drift.missing_starter, { rooms: [], channels: [] });
}

{
  // A starter room is missing → drift.has_drift = true
  const liveRooms = [
    { id: 1, recipe_origin_key: "main", recipe_origin_kind: RECIPE_ORIGIN_KIND.STARTER_SEED },
    // 'lounge' missing
  ];
  const drift = computeDriftSummary({
    compiledPayload: compiledPayloadBase,
    liveRooms,
    liveChannels: [],
  });
  assert("drift.has_drift=true when starter room missing", drift.has_drift === true);
  assert("drift.missing_starter.rooms includes 'lounge'",
    drift.missing_starter.rooms.includes("lounge"));
}

{
  // Owner-created rows tracked separately
  const liveRooms = [
    { id: 1, recipe_origin_key: "main",   recipe_origin_kind: RECIPE_ORIGIN_KIND.STARTER_SEED },
    { id: 2, recipe_origin_key: "lounge", recipe_origin_kind: RECIPE_ORIGIN_KIND.STARTER_SEED },
    { id: 3, recipe_origin_key: "vips",   recipe_origin_kind: RECIPE_ORIGIN_KIND.OWNER_CREATED },
  ];
  const drift = computeDriftSummary({
    compiledPayload: compiledPayloadBase,
    liveRooms,
    liveChannels: [
      { id: 11, recipe_origin_key: "main/general",       recipe_origin_kind: RECIPE_ORIGIN_KIND.STARTER_SEED },
      { id: 12, recipe_origin_key: "main/introductions", recipe_origin_kind: RECIPE_ORIGIN_KIND.STARTER_SEED },
      { id: 13, recipe_origin_key: "lounge/off-topic",   recipe_origin_kind: RECIPE_ORIGIN_KIND.STARTER_SEED },
      { id: 14, recipe_origin_key: "vips/strategy",      recipe_origin_kind: RECIPE_ORIGIN_KIND.OWNER_CREATED },
      { id: 15, recipe_origin_key: "lounge/games",       recipe_origin_kind: RECIPE_ORIGIN_KIND.SUGGESTION_ACCEPT },
    ],
  });
  eq("drift.live_owner_added.rooms counts owner-created",       drift.live_owner_added.rooms, 1);
  eq("drift.live_owner_added.channels counts owner+suggestion", drift.live_owner_added.channels, 2);
  assert("drift.has_drift=false when no starter missing despite owner extras",
    drift.has_drift === false);
}

// ─── Report ───────────────────────────────────────────────────────────────

if (failed > 0) {
  console.log(`Recipe instance helpers — ${passed} passed, ${failed} failed`);
  for (const f of failures) console.log(f);
  process.exit(1);
}
console.log(`Recipe instance helpers — ${passed}/${passed} passed`);
