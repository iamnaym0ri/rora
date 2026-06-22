// Verse Creator Production-Grade Backend Pass (2026-05-22)
// ----------------------------------------------------------------------------
// Builder Catalog contract test.
//
// Asserts the versioned v2 catalog contract the frontend reads:
//   - version + updatedAt
//   - every archetype has user-facing copy + menu + visual + defaults
//   - every recipe has user-facing copy + visual + modes + variants + starters
//   - every variant has useCase + bestFor + example + ownerLoop + memberLoop +
//     visual/previewBlueprint
//   - every starter has room/channel counts + visual/previewBlueprint
//   - designOptions exists with palettes, surfaces, densities, typography,
//     navigation skins
//   - no user-facing label is empty or raw snake_case
//   - recipeRoadmap shows up for archetypes that have no recipes yet

const { listBuilderCatalog } = await import("../verseArch/templateCompiler/index.cjs");

let passed = 0;
let failed = 0;
const failures = [];

function assert(label, value) {
  // Accept any truthy value so object-presence checks (`obj && obj.field`) read
  // naturally without forcing every caller to wrap in `!!`.
  if (value) { passed += 1; return; }
  failed += 1;
  failures.push(`✗ ${label}`);
}

function isNonEmptyString(v) {
  return typeof v === "string" && v.trim().length > 0;
}

function isNotSnakeCase(label) {
  if (!isNonEmptyString(label)) return false;
  // snake_case heuristic: lowercase letters with underscores between letters
  // and no spaces. A user-facing label must not look like a key.
  if (!/_/.test(label)) return true;
  if (/\s/.test(label)) return true; // labels like "Some_thing in a Sentence" are fine
  return false;
}

const catalog = listBuilderCatalog();

// ─── 1. Versioned envelope ──────────────────────────────────────────────────

assert("catalog.version is '2'", catalog.version === "2");
assert("catalog.updatedAt is an ISO-ish string", isNonEmptyString(catalog.updatedAt));
assert("catalog.archetypes is an array", Array.isArray(catalog.archetypes));
assert("catalog.archetypes has >=6 archetypes", catalog.archetypes.length >= 6);
assert("catalog.styleProfiles is an array", Array.isArray(catalog.styleProfiles));
assert("catalog.designOptions is an object", catalog.designOptions && typeof catalog.designOptions === "object");
assert("catalog.designPresets is an array", Array.isArray(catalog.designPresets));
assert("catalog.defaultSurfaces is an array", Array.isArray(catalog.defaultSurfaces));
assert("catalog.compatibility is an object", catalog.compatibility && typeof catalog.compatibility === "object");

// ─── 2. Every archetype has user-facing copy + visual ───────────────────────

for (const arch of catalog.archetypes) {
  const label = `[archetype ${arch.key}]`;
  assert(`${label} userFacingName non-empty`, isNonEmptyString(arch.userFacingName));
  assert(`${label} userFacingName not snake_case`, isNotSnakeCase(arch.userFacingName));
  assert(`${label} shortDescription non-empty`, isNonEmptyString(arch.shortDescription));
  assert(`${label} longDescription non-empty`, isNonEmptyString(arch.longDescription));
  assert(`${label} bestUse non-empty`, isNonEmptyString(arch.bestUse));
  assert(`${label} primaryJob non-empty`, isNonEmptyString(arch.primaryJob));
  assert(`${label} audience non-empty`, isNonEmptyString(arch.audience));
  assert(`${label} examples is non-empty array`, Array.isArray(arch.examples) && arch.examples.length > 0);
  assert(`${label} every example has title + description`,
    arch.examples.every((e) => isNonEmptyString(e.title) && isNonEmptyString(e.description)));
  assert(`${label} menu is object with title`,    arch.menu && isNonEmptyString(arch.menu.title));
  assert(`${label} menu has recommendedFor + avoidIf`,
    arch.menu && isNonEmptyString(arch.menu.recommendedFor) && isNonEmptyString(arch.menu.avoidIf));
  assert(`${label} visual.icon non-empty`,        arch.visual && isNonEmptyString(arch.visual.icon));
  assert(`${label} visual.accent non-empty`,      arch.visual && isNonEmptyString(arch.visual.accent));
  assert(`${label} visual.layoutSketch present`,  arch.visual && arch.visual.layoutSketch && Array.isArray(arch.visual.layoutSketch.regions));
  assert(`${label} visual.previewCards non-empty`,arch.visual && Array.isArray(arch.visual.previewCards) && arch.visual.previewCards.length >= 2);
  assert(`${label} defaults present`,             arch.defaults && typeof arch.defaults === "object");
  assert(`${label} recipeRoadmap present`,        arch.recipeRoadmap && typeof arch.recipeRoadmap === "object");

  if (!arch.hasRecipes) {
    assert(`${label} no-recipe archetype has plannedCount>=0`,
      Number.isFinite(arch.recipeRoadmap.plannedCount) && arch.recipeRoadmap.plannedCount >= 0);
    assert(`${label} no-recipe archetype recipes:[] is empty`,
      Array.isArray(arch.recipes) && arch.recipes.length === 0);
  } else {
    assert(`${label} has at least one recipe`,
      Array.isArray(arch.recipes) && arch.recipes.length >= 1);
  }
}

// ─── 3. Every recipe has user-facing copy + visual + modes + variants ──────

for (const arch of catalog.archetypes) {
  for (const recipe of (arch.recipes || [])) {
    const label = `[recipe ${arch.key}.${recipe.key}]`;
    assert(`${label} userFacingName non-empty`,  isNonEmptyString(recipe.userFacingName));
    assert(`${label} userFacingName not snake_case`, isNotSnakeCase(recipe.userFacingName));
    assert(`${label} shortDescription non-empty`,isNonEmptyString(recipe.shortDescription));
    assert(`${label} longDescription non-empty`, isNonEmptyString(recipe.longDescription));
    assert(`${label} primaryJob non-empty`,      isNonEmptyString(recipe.primaryJob));
    assert(`${label} productPromise non-empty`,  isNonEmptyString(recipe.productPromise));
    assert(`${label} coreBehaviors non-empty`,   Array.isArray(recipe.coreBehaviors) && recipe.coreBehaviors.length >= 1);
    assert(`${label} bestFor non-empty`,         isNonEmptyString(recipe.bestFor));
    assert(`${label} examples non-empty`,        Array.isArray(recipe.examples) && recipe.examples.length >= 1);
    assert(`${label} menu present`,              recipe.menu && isNonEmptyString(recipe.menu.title));
    assert(`${label} visual.layoutSketch present`, recipe.visual && recipe.visual.layoutSketch);
    assert(`${label} modes non-empty`,           Array.isArray(recipe.modes) && recipe.modes.length >= 1);
    assert(`${label} variants non-empty`,        Array.isArray(recipe.variants) && recipe.variants.length >= 1);
    assert(`${label} starters non-empty`,        Array.isArray(recipe.starters) && recipe.starters.length >= 1);
    assert(`${label} defaultVariant valid`,      recipe.variants.some((v) => v.key === recipe.defaultVariant));
    assert(`${label} defaultStarter valid`,      recipe.starters.some((s) => s.key === recipe.defaultStarter));
    assert(`${label} designControls present`,    recipe.designControls && typeof recipe.designControls === "object");
    assert(`${label} designPresets present`,     Array.isArray(recipe.designPresets) && recipe.designPresets.length >= 1);
    assert(`${label} Resource Library support system present`,
      Array.isArray(recipe.supportSystems)
        && recipe.supportSystems.some((system) =>
          system.key === "sharedResources"
          && system.label === "Resource Library"
          && /Command Panel/.test(system.description || "")
        ));
  }
}

// ─── 4. Every variant has the full Channel Hub variant copy + visual ──────

const channelHub = catalog.archetypes.find((a) => a.key === "chat_community").recipes.find((r) => r.key === "channel_hub");
for (const variant of channelHub.variants) {
  const label = `[variant ${variant.key}]`;
  assert(`${label} userFacingName non-empty`,    isNonEmptyString(variant.userFacingName));
  assert(`${label} userFacingName not snake_case`, isNotSnakeCase(variant.userFacingName));
  assert(`${label} shortDescription non-empty`,  isNonEmptyString(variant.shortDescription));
  assert(`${label} longDescription non-empty`,   isNonEmptyString(variant.longDescription));
  assert(`${label} useCase non-empty`,           isNonEmptyString(variant.useCase));
  assert(`${label} bestFor non-empty`,           isNonEmptyString(variant.bestFor));
  assert(`${label} notFor non-empty`,            isNonEmptyString(variant.notFor));
  assert(`${label} audience non-empty`,          isNonEmptyString(variant.audience));
  assert(`${label} examples non-empty`,          Array.isArray(variant.examples) && variant.examples.length >= 1);
  assert(`${label} ownerLoop non-empty`,         isNonEmptyString(variant.ownerLoop));
  assert(`${label} memberLoop non-empty`,        isNonEmptyString(variant.memberLoop));
  assert(`${label} emptyStatePromise non-empty`, isNonEmptyString(variant.emptyStatePromise));
  assert(`${label} populatedStatePromise non-empty`, isNonEmptyString(variant.populatedStatePromise));
  assert(`${label} suggestedChannelsExplanation non-empty`, isNonEmptyString(variant.suggestedChannelsExplanation));
  assert(`${label} visualIdentityExplanation non-empty`, isNonEmptyString(variant.visualIdentityExplanation));
  assert(`${label} menu.title non-empty`,        variant.menu && isNonEmptyString(variant.menu.title));
  assert(`${label} visual.layoutSketch present`, variant.visual && variant.visual.layoutSketch);
  assert(`${label} previewBlueprint mirrors visual`, variant.previewBlueprint && variant.previewBlueprint.layoutSketch);
  assert(`${label} defaultMode present`,         isNonEmptyString(variant.defaultMode));
  assert(`${label} modes is non-empty`,          Array.isArray(variant.modes) && variant.modes.length >= 1);
  assert(`${label} defaultStarter present`,      isNonEmptyString(variant.defaultStarter));
  assert(`${label} designDefaults present`,      variant.designDefaults && typeof variant.designDefaults === "object");
  assert(`${label} channelHubAccount present`,   variant.channelHubAccount && isNonEmptyString(variant.channelHubAccount.style));
}

// ─── 5. Every starter has room/channel counts + visual ─────────────────────

for (const starter of channelHub.starters) {
  const label = `[starter ${starter.key}]`;
  assert(`${label} userFacingName non-empty`,    isNonEmptyString(starter.userFacingName));
  assert(`${label} userFacingName not snake_case`, isNotSnakeCase(starter.userFacingName));
  assert(`${label} shortDescription non-empty`,  isNonEmptyString(starter.shortDescription));
  assert(`${label} longDescription non-empty`,   isNonEmptyString(starter.longDescription));
  assert(`${label} bestFor non-empty`,           isNonEmptyString(starter.bestFor));
  assert(`${label} roomCount >=1`,               Number.isFinite(starter.roomCount) && starter.roomCount >= 1);
  assert(`${label} channelCount >=1`,            Number.isFinite(starter.channelCount) && starter.channelCount >= 1);
  assert(`${label} rooms non-empty`,             Array.isArray(starter.rooms) && starter.rooms.length >= 1);
  assert(`${label} every room has channels`,     starter.rooms.every((r) => Number.isFinite(r.channelCount) || Array.isArray(r.channels)));
  assert(`${label} menu.title non-empty`,        starter.menu && isNonEmptyString(starter.menu.title));
  assert(`${label} visual.layoutSketch present`, starter.visual && starter.visual.layoutSketch);
  assert(`${label} previewBlueprint mirrors visual`, starter.previewBlueprint && starter.previewBlueprint.layoutSketch);
  assert(`${label} sampleContent present`,       Array.isArray(starter.sampleContent));
}

// ─── 6. designOptions has palettes, surfaces, densities, typography, navs ─

const opts = catalog.designOptions;
for (const family of ["palettes", "surfaces", "densities", "typography", "railStyles", "channelRowStyles", "memberRailStyles", "navigationSkins", "accountStyles"]) {
  assert(`designOptions.${family} non-empty`, Array.isArray(opts[family]) && opts[family].length >= 1);
  for (const item of opts[family]) {
    assert(`designOptions.${family}.${item.key}: label non-empty`,       isNonEmptyString(item.label));
    assert(`designOptions.${family}.${item.key}: label not snake_case`,  isNotSnakeCase(item.label));
    assert(`designOptions.${family}.${item.key}: description non-empty`, isNonEmptyString(item.description));
  }
}

// Palettes carry accent token; surfaces carry bgBase token.
for (const p of opts.palettes) {
  assert(`palette ${p.key}: accent present`, isNonEmptyString(p.accent));
}
for (const s of opts.surfaces) {
  assert(`surface ${s.key}: bgBase present`, isNonEmptyString(s.bgBase));
  assert(`surface ${s.key}: textBase present`, isNonEmptyString(s.textBase));
}

// ─── 7. designPresets carry preview tokens ─────────────────────────────────

for (const preset of catalog.designPresets) {
  const label = `[preset ${preset.key}]`;
  assert(`${label} label non-empty`,       isNonEmptyString(preset.label));
  assert(`${label} description non-empty`, isNonEmptyString(preset.description));
  assert(`${label} designProfile present`, preset.designProfile && typeof preset.designProfile === "object");
  assert(`${label} previewTokens present`, preset.previewTokens && isNonEmptyString(preset.previewTokens.accent));
}

// ─── 8. compatibility lookup table ─────────────────────────────────────────

assert("compatibility['chat_community.channel_hub'] present",
  catalog.compatibility["chat_community.channel_hub"]
  && catalog.compatibility["chat_community.channel_hub"].defaultVariant === "public_community");

// ─── Report ─────────────────────────────────────────────────────────────────

const total = passed + failed;
console.log(`Builder Catalog contract — ${passed}/${total} passed`);
if (failed) {
  console.error("");
  failures.forEach((line) => console.error(`  ${line}`));
  console.error("");
  process.exit(1);
}
