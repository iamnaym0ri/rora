// PHASE 5A — Verse Creator Contract Cleanup
// ----------------------------------------------------------------------------
// Soft-presence + dynamic-recipe builder contract test.
//
// Asserts the Phase 5A truth-layer guarantees the visual Phase 5B rebuild
// stands on (parkingLot.md §10):
//
//   - Hearth + Open Hours are first-class selectable recipes under Hybrid Club
//   - they carry single-room structure truth (structureType / defaultSurfaceKey
//     / navigationModel) and a NON-"messages" default surface
//   - their variants + starters have real presentation metadata and never fall
//     back to rooms/channels language
//   - starters report 0 rooms / 0 channels but the copy never surfaces that as
//     primary text
//   - a capability vocabulary exists and every recipe resolves a non-empty,
//     label-safe support-systems list
//   - a synthetic future recipe with minimal metadata materializes safely
//     (no null/undefined/raw snake_case user copy)
//   - the compile-preview userExplanation translates single-room structure into
//     plain language ("single room — no channels"), never "0 rooms / 0 channels"
//   - no user-facing `aesthetic_club` / `template_key` leaks into the catalog
//   - Channel Hub does not regress

const builderCatalogMod = await import("../verseArch/templateCompiler/builderCatalog.cjs");
const { listBuilderCatalog, _internal } = builderCatalogMod.default || builderCatalogMod;
const {
  compileVersePayload,
  validateCompiledPayload,
  resolveRecipeSelection,
  buildProgressBuild,
} = await import("../verseArch/templateCompiler/index.cjs");

let passed = 0;
let failed = 0;
const failures = [];

function assert(label, value) {
  if (value) { passed += 1; return; }
  failed += 1;
  failures.push(`✗ ${label}`);
}

function isNonEmptyString(v) {
  return typeof v === "string" && v.trim().length > 0;
}

function isNotSnakeCase(label) {
  if (!isNonEmptyString(label)) return false;
  if (!/_/.test(label)) return true;
  if (/\s/.test(label)) return true;
  return false;
}

// Affirmative rooms/channels language detector. "no channels" / "no thread
// network" are explicit ABSENCE statements and allowed for soft-presence copy;
// any other use of "channel" is a leak. "room"/"single room" is always allowed.
function usesAffirmativeChannelLanguage(text) {
  if (!isNonEmptyString(text)) return false;
  const stripped = String(text)
    .toLowerCase()
    .replace(/no channels?/g, "")
    .replace(/without channels?/g, "")
    .replace(/no thread network/g, "")
    .replace(/no free-chat/g, "");
  return /channel/.test(stripped);
}

// Existing-instance characterization explicitly includes creation-retired
// recipes; the production Creator projection is covered by the retirement
// contract and intentionally omits these entries.
const catalog = listBuilderCatalog({ includeCreationRetired: true });
const hybridClub = catalog.archetypes.find((a) => a.key === "hybrid_club");
const SOFT_RECIPES = ["hearth", "open_hours"];

// ─── 1. Hearth + Open Hours are first-class recipes under Hybrid Club ───────

assert("hybrid_club archetype present", !!hybridClub);
assert("hybrid_club hasRecipes", hybridClub && hybridClub.hasRecipes === true);
for (const key of SOFT_RECIPES) {
  const recipe = hybridClub && hybridClub.recipes.find((r) => r.key === key);
  assert(`[${key}] registered in builder catalog`, !!recipe);
  if (!recipe) continue;

  // structure / surface truth
  assert(`[${key}] structureType === 'single_room'`, recipe.structureType === "single_room");
  assert(`[${key}] navigationModel === 'single-room'`, recipe.navigationModel === "single-room");
  assert(`[${key}] defaultSurfaceKey set`, isNonEmptyString(recipe.defaultSurfaceKey));
  assert(`[${key}] defaultSurfaceKey is NOT 'messages'`, recipe.defaultSurfaceKey !== "messages");

  // recipe-level presentation
  assert(`[${key}] userFacingName not snake_case`, isNotSnakeCase(recipe.userFacingName));
  assert(`[${key}] shortDescription non-empty`, isNonEmptyString(recipe.shortDescription));
  assert(`[${key}] productPromise non-empty`, isNonEmptyString(recipe.productPromise));
  assert(`[${key}] visual.layoutSketch single_room`,
    recipe.visual && recipe.visual.layoutSketch && recipe.visual.layoutSketch.kind === "single_room");
  assert(`[${key}] shortDescription has no affirmative channel language`,
    !usesAffirmativeChannelLanguage(recipe.shortDescription));

  // capabilities / support systems
  assert(`[${key}] capabilities non-empty`, Array.isArray(recipe.capabilities) && recipe.capabilities.length >= 1);
  assert(`[${key}] supportSystems non-empty`, Array.isArray(recipe.supportSystems) && recipe.supportSystems.length >= 1);
  assert(`[${key}] every supportSystem has a non-snake_case label`,
    recipe.supportSystems.every((s) => isNotSnakeCase(s.label) && isNonEmptyString(s.description)));
  assert(`[${key}] capabilities include promptEngine`, recipe.capabilities.includes("promptEngine"));
  assert(`[${key}] capabilities include commandPanelSetup`, recipe.capabilities.includes("commandPanelSetup"));

  // ── variants ──
  assert(`[${key}] has >=1 variant`, recipe.variants.length >= 1);
  for (const v of recipe.variants) {
    const L = `[${key}.${v.key}]`;
    assert(`${L} userFacingName not snake_case`, isNotSnakeCase(v.userFacingName));
    assert(`${L} shortDescription non-empty`, isNonEmptyString(v.shortDescription));
    assert(`${L} longDescription non-empty`, isNonEmptyString(v.longDescription));
    assert(`${L} bestFor non-empty`, isNonEmptyString(v.bestFor));
    assert(`${L} ownerLoop non-empty`, isNonEmptyString(v.ownerLoop));
    assert(`${L} memberLoop non-empty`, isNonEmptyString(v.memberLoop));
    assert(`${L} emptyStatePromise non-empty`, isNonEmptyString(v.emptyStatePromise));
    assert(`${L} menu.title non-empty`, v.menu && isNonEmptyString(v.menu.title));
    assert(`${L} visual.layoutSketch single_room`,
      v.visual && v.visual.layoutSketch && v.visual.layoutSketch.kind === "single_room");
    assert(`${L} ownerLoop no affirmative channel language`, !usesAffirmativeChannelLanguage(v.ownerLoop));
    assert(`${L} memberLoop no affirmative channel language`, !usesAffirmativeChannelLanguage(v.memberLoop));
    assert(`${L} shortDescription no affirmative channel language`, !usesAffirmativeChannelLanguage(v.shortDescription));
  }

  // ── starters ──
  assert(`[${key}] has >=1 starter`, recipe.starters.length >= 1);
  for (const s of recipe.starters) {
    const L = `[${key}.starter.${s.key}]`;
    assert(`${L} userFacingName not snake_case`, isNotSnakeCase(s.userFacingName));
    assert(`${L} shortDescription non-empty`, isNonEmptyString(s.shortDescription));
    assert(`${L} longDescription non-empty`, isNonEmptyString(s.longDescription));
    assert(`${L} bestFor non-empty`, isNonEmptyString(s.bestFor));
    assert(`${L} roomCount === 0 (single room)`, s.roomCount === 0);
    assert(`${L} channelCount === 0 (no channels)`, s.channelCount === 0);
    assert(`${L} menu.title non-empty`, s.menu && isNonEmptyString(s.menu.title));
    assert(`${L} visual.layoutSketch single_room`,
      s.visual && s.visual.layoutSketch && s.visual.layoutSketch.kind === "single_room");
    assert(`${L} longDescription no affirmative channel language`, !usesAffirmativeChannelLanguage(s.longDescription));
  }
}

// ─── 2. Capability vocabulary exists with canonical keys ────────────────────

const vocab = catalog.capabilityVocabulary;
assert("catalog.capabilityVocabulary is an object", vocab && typeof vocab === "object");
for (const key of ["promptEngine", "ambientMood", "presenceTraces", "cadence", "scheduler", "archive", "streaks", "featuredResponses", "roomsChannels", "moderation", "analytics", "designControls", "commandPanelSetup"]) {
  const entry = vocab && vocab[key];
  assert(`capabilityVocabulary[${key}] present`, !!entry);
  assert(`capabilityVocabulary[${key}] label not snake_case`, entry && isNotSnakeCase(entry.label));
  assert(`capabilityVocabulary[${key}] description non-empty`, entry && isNonEmptyString(entry.description));
}

// ─── 3. Dynamic recipe: synthetic future recipe materializes safely ─────────

{
  // A recipe the presentation catalog has never heard of, with the bare
  // minimum compiler-shaped metadata. The catalog must humanize every
  // user-facing field (never null/undefined/raw snake_case) and still resolve
  // a non-empty support-systems list (Layer 4 missing-metadata safety).
  const synthetic = _internal.materializeRecipe("media_social", {
    key: "future_glow_room",
    variants: [{ key: "future_variant_a" }],
    starters: [{ key: "future_starter_a" }],
    modes: [{ key: "future_mode_a" }],
  });

  const userFacingStrings = [
    synthetic.userFacingName,
    ...synthetic.variants.map((v) => v.userFacingName),
    ...synthetic.starters.map((s) => s.userFacingName),
    ...synthetic.modes.map((m) => m.userFacingName),
    ...synthetic.supportSystems.map((s) => s.label),
  ];
  assert("synthetic: every user-facing label is a humanized string",
    userFacingStrings.every((x) => isNonEmptyString(x) && isNotSnakeCase(x) && x !== "undefined" && x !== "null"));
  assert("synthetic: userFacingName humanized", synthetic.userFacingName === "Future Glow Room");
  assert("synthetic: capabilities non-empty (universal fallback)",
    Array.isArray(synthetic.capabilities) && synthetic.capabilities.length >= 1);
  assert("synthetic: supportSystems non-empty + label-safe",
    synthetic.supportSystems.length >= 1 && synthetic.supportSystems.every((s) => isNotSnakeCase(s.label)));
  assert("synthetic: structureType defaults to multi_region", synthetic.structureType === "multi_region");
  // no raw key strings leak into descriptions (empty is allowed, raw key is not)
  const descStrings = [
    synthetic.shortDescription, synthetic.longDescription, synthetic.bestFor,
    ...synthetic.variants.flatMap((v) => [v.shortDescription, v.ownerLoop, v.memberLoop]),
  ];
  assert("synthetic: descriptions are never a raw snake_case key",
    descStrings.every((d) => d === "" || isNotSnakeCase(d)));
}

// Capability derivation directly exercises the primitive → capability mapping.
{
  const derived = _internal.deriveCapabilitiesFromDef({
    primitiveBindings: { prompt: {}, ambient: {}, cadence: {} },
    regionPolicy: { shape: "single_room" },
  });
  assert("derive: prompt → promptEngine", derived.includes("promptEngine"));
  assert("derive: ambient → ambientMood", derived.includes("ambientMood"));
  assert("derive: cadence → cadence+scheduler+archive",
    derived.includes("cadence") && derived.includes("scheduler") && derived.includes("archive"));
  assert("derive: single_room does NOT add roomsChannels", !derived.includes("roomsChannels"));
  assert("derive: universal owner/design capabilities present",
    derived.includes("commandPanelSetup") && derived.includes("designControls"));

  const derivedMulti = _internal.deriveCapabilitiesFromDef({ regionPolicy: { shape: "three_region" } });
  assert("derive: multi-region adds roomsChannels", derivedMulti.includes("roomsChannels"));

  const derivedNull = _internal.deriveCapabilitiesFromDef(null);
  assert("derive: null def still yields universal set", derivedNull.length >= 1 && derivedNull.includes("commandPanelSetup"));
}

// ─── 4. No user-facing template_key / aesthetic_club leakage ────────────────

{
  const serialized = JSON.stringify(catalog);
  assert("catalog has no 'aesthetic_club' string", !serialized.includes("aesthetic_club"));
  assert("catalog has no 'template_key' string", !serialized.includes("template_key"));
}

// ─── 5. Compile-preview translates single-room into plain language ──────────

function compilePreview(builderConfig, currentStep = null) {
  const resolution = resolveRecipeSelection({
    archetype: builderConfig.archetype,
    recipe:    builderConfig.recipe,
    mode:      builderConfig.mode,
    variant:   builderConfig.variant,
    starter:   builderConfig.recipeStarter,
  }, { includeCreationRetired: true });
  const previewConfig = {
    tone: "expressive",
    privacy: "invite_only",
    hero: { type: "palette", value: "#7c5cff" },
    ...builderConfig,
    name: String(builderConfig.name || "Preview").slice(0, 40) || "Preview",
    slug: String(builderConfig.slug || "preview").replace(/[^a-z0-9-]/g, "").slice(0, 40) || "preview",
    archetype:     resolution.resolved.archetype || builderConfig.archetype,
    recipe:        resolution.resolved.recipe    || builderConfig.recipe,
    variant:       resolution.resolved.variant   || builderConfig.variant,
    mode:          resolution.resolved.mode      || builderConfig.mode,
    recipeStarter: resolution.resolved.starter   || builderConfig.recipeStarter,
  };
  const compiled = compileVersePayload("aesthetic_club", previewConfig, { previewMode: true });
  if (!compiled.valid) return { ok: false };
  const validated = validateCompiledPayload("aesthetic_club", compiled.payload);
  if (!validated.valid) return { ok: false };
  const progressBuild = buildProgressBuild({
    builderConfig: previewConfig,
    templateKey: "aesthetic_club",
    resolved: resolution.resolved,
    payload: validated.payload,
    warnings: [...resolution.warnings, ...(compiled.warnings || [])],
    currentStep,
  });
  return { ok: true, progressBuild, resolved: resolution.resolved };
}

for (const [recipeKey, expectName] of [["hearth", "Hearth"], ["open_hours", "Open Hours"]]) {
  const r = compilePreview({ archetype: "hybrid_club", recipe: recipeKey, name: `${expectName} Test`, slug: `${recipeKey}-test` });
  assert(`[preview ${recipeKey}] ok`, r.ok === true);
  if (!r.ok) continue;
  const gen = r.progressBuild.generated;
  const exp = r.progressBuild.userExplanation;

  assert(`[preview ${recipeKey}] generated.defaultSurface is NOT messages`, gen.defaultSurface !== "messages");
  assert(`[preview ${recipeKey}] generated single-room (0 rooms / 0 channels)`,
    gen.roomCount === 0 && gen.channelCount === 0);
  assert(`[preview ${recipeKey}] navigationModel single-room`, gen.navigationModel === "single-room");

  assert(`[preview ${recipeKey}] launchState non-empty`, isNonEmptyString(exp.launchState));
  assert(`[preview ${recipeKey}] launchState says 'single room'`, /single room/i.test(exp.launchState));
  assert(`[preview ${recipeKey}] launchState never says "0 rooms"`, !/0 rooms?/i.test(exp.launchState));
  assert(`[preview ${recipeKey}] launchState never says "0 channels"`, !/0 channels?/i.test(exp.launchState));
  assert(`[preview ${recipeKey}] headline not lowercase-snake (no 'cozy -')`,
    isNonEmptyString(exp.headline) && exp.headline === exp.headline.replace(/^[a-z]/, (c) => c) && /[A-Z]/.test(exp.headline[0]));
  assert(`[preview ${recipeKey}] summary non-empty`, isNonEmptyString(exp.summary));
  assert(`[preview ${recipeKey}] ownerExperience non-empty`, isNonEmptyString(exp.ownerExperience));
  assert(`[preview ${recipeKey}] memberExperience non-empty`, isNonEmptyString(exp.memberExperience));
}

// ─── 6. Channel Hub does not regress (still a room/channel product) ─────────

{
  const chatCommunity = catalog.archetypes.find((a) => a.key === "chat_community");
  const channelHub = chatCommunity && chatCommunity.recipes.find((r) => r.key === "channel_hub");
  assert("channel_hub still registered", !!channelHub);
  assert("channel_hub structureType multi_region", channelHub && channelHub.structureType === "multi_region");
  assert("channel_hub capabilities include roomsChannels",
    channelHub && Array.isArray(channelHub.capabilities) && channelHub.capabilities.includes("roomsChannels"));
  assert("channel_hub starters still report rooms+channels",
    channelHub && channelHub.starters.every((s) => s.roomCount >= 1 && s.channelCount >= 1));
}

// ─── Report ──────────────────────────────────────────────────────────────────

const total = passed + failed;
console.log(`Builder Soft-Presence + Dynamic Recipe contract — ${passed}/${total} passed`);
if (failed) {
  console.error("");
  failures.forEach((line) => console.error(`  ${line}`));
  console.error("");
  process.exit(1);
}
