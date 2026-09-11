// =====================================================================
// Creation-retired recipe contract — catalog, compiler and mutation gates
// OFFLINE: no database and no network
// =====================================================================
//
//   node backend-logic/tests/retiredRecipeCreationContract.mjs

import assert from "node:assert/strict";
import fs from "node:fs";

const templateCompilerImport = await import("../verseArch/templateCompiler/index.cjs");
const templateCompiler = templateCompilerImport.default || templateCompilerImport;

const {
  RECIPE_CREATION_RETIRED_CODE,
  RECIPE_CREATION_RETIRED_MESSAGE,
  RECIPE_CREATION_RETIREMENT_REASON,
  RETIRED_RECIPE_IDENTITIES,
  evaluateRecipeCreationEligibility,
  assertRecipeCreationEligible,
  listBuilderCatalog,
  resolveRecipeSelection,
  compileVersePayload,
  validateCompiledPayload,
} = templateCompiler;

const RETIRED = [
  ["media_social", "discovery_loop", "1", "Discover"],
  ["boards_collections", "collection_atlas", "1", "Collector"],
  ["hybrid_club", "hearth", "1", "Hearth"],
  ["hybrid_club", "open_hours", "1", "Open Hours"],
];
const ACTIVE = [
  ["chat_community", "channel_hub", "1"],
  ["editorial_journal", "reader", "1"],
  ["gallery_showcase", "showcase_wall", "1"],
];

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  process.stdout.write(`  ✓ ${name}\n`);
}

function baseConfig(archetype, recipe, slug) {
  return {
    archetype,
    recipe,
    name: `Contract ${slug}`,
    slug,
    tagline: "Existing runtime characterization",
    description: "Existing runtime characterization fixture",
    tone: "expressive",
    privacy: "public",
    hero: { type: "palette", value: "#7c5cff" },
    designProfile: {},
    behaviorOverrides: {},
  };
}

function source(relativePath) {
  return fs.readFileSync(new URL(`../${relativePath}`, import.meta.url), "utf8");
}

console.log("A. Canonical lifecycle authority");

check("A1 stable public-safe denial contract", () => {
  assert.equal(RECIPE_CREATION_RETIRED_CODE, "recipe_creation_retired");
  assert.equal(RECIPE_CREATION_RETIRED_MESSAGE, "This recipe is no longer available for new Verses.");
  assert.equal(RECIPE_CREATION_RETIREMENT_REASON, "retired_from_mvp_creation_2026_08_13");
});

check("A2 canonical retired set is exactly the four proven identities", () => {
  assert.deepEqual(
    RETIRED_RECIPE_IDENTITIES.map((identity) => [
      identity.archetypeKey,
      identity.recipeKey,
      identity.recipeVersion,
      identity.ownerFacingName,
    ]),
    RETIRED,
  );
});

for (const [archetypeKey, recipeKey, recipeVersion] of RETIRED) {
  check(`A3 ${archetypeKey}.${recipeKey}/${recipeVersion} has the complete creation-retired lifecycle`, () => {
    const result = evaluateRecipeCreationEligibility({ archetypeKey, recipeKey, recipeVersion });
    assert.equal(result.eligible, false);
    assert.equal(result.lifecycle, "creation_retired");
    assert.equal(result.existingInstanceEligible, true);
    assert.equal(result.newInstanceEligible, false);
    assert.equal(result.creatorVisible, false);
    assert.equal(result.catalogDiscoverable, false);
    assert.equal(result.migrationTargetEligible, false);
    assert.equal(result.cloneTargetEligible, false);
    assert.equal(result.defaultSelectable, false);
    assert.equal(result.code, RECIPE_CREATION_RETIRED_CODE);
    assert.equal(result.message, RECIPE_CREATION_RETIRED_MESSAGE);
  });
}

for (const [archetypeKey, recipeKey, recipeVersion] of ACTIVE) {
  check(`A4 ${archetypeKey}.${recipeKey}/${recipeVersion} remains creation-eligible`, () => {
    assert.equal(evaluateRecipeCreationEligibility({ archetypeKey, recipeKey, recipeVersion }).eligible, true);
    assert.doesNotThrow(() => assertRecipeCreationEligible({ archetypeKey, recipeKey, recipeVersion }));
  });
}

check("A5 aliases, case, punctuation, version and spoofed flags cannot bypass source truth", () => {
  const attempts = [
    { archetype: "MEDIA_SOCIAL", recipe: "DISCOVERY_LOOP", version: "999", lifecycle: "active" },
    { archetype: "anything", recipe: "Discover", recipeVersion: "2", newInstanceEligible: true },
    { archetype_key: "boards_collections", recipe_key: "COLLECTION-ATLAS", recipe_version: "0" },
    { archetype: "anything", recipe: "Collector", version: "future" },
    { archetype: "HYBRID_CLUB", recipe: "HEARTH", version: "999" },
    { archetype: "anything", recipe: "Open Hours", version: "2", catalogDiscoverable: true },
  ];
  for (const attempt of attempts) {
    const result = evaluateRecipeCreationEligibility(attempt);
    assert.equal(result.eligible, false, JSON.stringify(attempt));
    assert.throws(
      () => assertRecipeCreationEligible(attempt),
      (error) => error?.code === RECIPE_CREATION_RETIRED_CODE
        && error?.message === RECIPE_CREATION_RETIRED_MESSAGE
        && error?.statusCode === 409,
    );
  }
});

console.log("\nB. Production creation catalog and resolver");

check("B1 production catalog exposes exactly Channel Hub, Reader and Showcase Wall", () => {
  const catalog = listBuilderCatalog();
  const identities = catalog.archetypes.flatMap((archetype) =>
    archetype.recipes.map((recipe) => `${archetype.key}.${recipe.key}/1`));
  assert.deepEqual(identities.sort(), ACTIVE.map(([a, r, v]) => `${a}.${r}/${v}`).sort());
  for (const archetype of catalog.archetypes) {
    assert.equal(archetype.hasRecipes, archetype.recipes.length > 0);
  }
});

check("B2 internal characterization projection retains all seven runtime definitions", () => {
  const catalog = listBuilderCatalog({ includeCreationRetired: true });
  const identities = catalog.archetypes.flatMap((archetype) =>
    archetype.recipes.map((recipe) => `${archetype.key}.${recipe.key}/1`));
  assert.equal(identities.length, 7);
  for (const [archetype, recipe, version] of [...RETIRED, ...ACTIVE]) {
    assert.ok(identities.includes(`${archetype}.${recipe}/${version}`));
  }
});

for (const [archetype, recipe] of RETIRED) {
  check(`B3 resolver refuses ${archetype}.${recipe} without substituting another recipe`, () => {
    const result = resolveRecipeSelection({ archetype, recipe });
    assert.equal(result.error?.code, RECIPE_CREATION_RETIRED_CODE);
    assert.equal(result.resolved.recipe, null);
    const characterization = resolveRecipeSelection(
      { archetype, recipe },
      { includeCreationRetired: true },
    );
    assert.equal(characterization.resolved.recipe, recipe);
  });
}

check("B4 archetypes containing only retired recipes do not default to one", () => {
  assert.equal(resolveRecipeSelection({ archetype: "hybrid_club" }).resolved.recipe, null);
  assert.equal(resolveRecipeSelection({ archetype: "media_social" }).resolved.recipe, null);
  assert.equal(resolveRecipeSelection({ archetype: "boards_collections" }).resolved.recipe, null);
});

console.log("\nC. Creation compiler and existing-runtime compatibility");

for (const [archetype, recipe] of RETIRED) {
  check(`C1 existing ${archetype}.${recipe} still compiles and validates by exact identity`, () => {
    const config = baseConfig(archetype, recipe, `existing-${recipe.replaceAll("_", "-")}`);
    const compiled = compileVersePayload("aesthetic_club", config, { verseId: 8801 });
    assert.equal(compiled.valid, true, compiled.errors?.join("; "));
    assert.equal(compiled.payload.manifest.recipe?.key, recipe);
    assert.equal(validateCompiledPayload("aesthetic_club", compiled.payload).valid, true);
  });

  check(`C2 new-instance compiler gate rejects ${archetype}.${recipe}`, () => {
    const config = baseConfig(archetype, recipe, `new-${recipe.replaceAll("_", "-")}`);
    const compiled = compileVersePayload("aesthetic_club", config, {
      previewMode: true,
      enforceCreationEligibility: true,
    });
    assert.equal(compiled.valid, false);
    assert.equal(compiled.code, RECIPE_CREATION_RETIRED_CODE);
    assert.deepEqual(compiled.errors, [RECIPE_CREATION_RETIRED_MESSAGE]);
  });
}

for (const [archetype, recipe] of ACTIVE) {
  check(`C3 flagship ${archetype}.${recipe} still compiles for creation`, () => {
    const compiled = compileVersePayload(
      "aesthetic_club",
      baseConfig(archetype, recipe, `active-${recipe.replaceAll("_", "-")}`),
      { previewMode: true, enforceCreationEligibility: true },
    );
    assert.equal(compiled.valid, true, compiled.errors?.join("; "));
  });
}

check("C4 generic non-recipe archetype creation remains unchanged", () => {
  const config = baseConfig("media_social", undefined, "generic-media-social");
  delete config.recipe;
  const compiled = compileVersePayload("aesthetic_club", config, {
    previewMode: true,
    enforceCreationEligibility: true,
  });
  assert.equal(compiled.valid, true, compiled.errors?.join("; "));
  assert.equal(compiled.payload.manifest.recipe, null);
});

console.log("\nD. Authoritative mutation and stale-client source gates");

check("D1 create handler denies before slug lookup and again before binding/RPC", () => {
  const handlerSource = source("verseArch/verseService.js");
  const start = handlerSource.indexOf("export async function createVerseInstance");
  const end = handlerSource.indexOf("export async function", start + 1);
  const handler = handlerSource.slice(start, end);
  const firstGate = handler.indexOf("sendRecipeCreationRetiredIfRequested");
  const slugRead = handler.indexOf("fetchVerseBySlug");
  const lateGate = handler.indexOf("sendRecipeCreationRetiredIfRequested", firstGate + 1);
  const binding = handler.indexOf("defaultDesignStudioRuntimeFlagsForRecipeInstance");
  const rpc = handler.indexOf("createVerseWithRecipeInstance");
  assert.ok(firstGate > 0 && firstGate < slugRead);
  assert.ok(lateGate > slugRead && lateGate < binding && lateGate < rpc);
  assert.match(handler, /enforceCreationEligibility:\s*true/);
});

check("D2 preview denies stale retired input before resolver/compile", () => {
  const serviceSource = source("verseArch/verseService.js");
  const start = serviceSource.indexOf("export async function previewBuilderCompile");
  const end = serviceSource.indexOf("export async function", start + 1);
  const handler = serviceSource.slice(start, end);
  assert.ok(handler.indexOf("sendRecipeCreationRetiredIfRequested") < handler.indexOf("resolveRecipeSelection"));
  assert.ok(handler.indexOf("sendRecipeCreationRetiredIfRequested") < handler.indexOf("compileVersePayload"));
  assert.match(handler, /enforceCreationEligibility:\s*true/);
});

check("D3 migration target is denied before compile, old-instance read and mutation", () => {
  const serviceSource = source("verseArch/verseService.js");
  const start = serviceSource.indexOf("export async function migrateVerseRecipeHandler");
  const end = serviceSource.indexOf("export async function getVerseRecipeStateHandler", start);
  const handler = serviceSource.slice(start, end);
  const gate = handler.indexOf("sendRecipeCreationRetiredIfRequested");
  assert.ok(gate > 0 && gate < handler.indexOf("compileAndValidate"));
  assert.ok(gate < handler.indexOf("getActiveRecipeInstanceForVerse"));
  assert.ok(gate < handler.indexOf("applyRecipeMigration"));
  assert.ok(gate < handler.indexOf("patchVerseAdminConfig"));
});

check("D4 direct instance/model/config boundaries deny before their database calls", () => {
  const instanceSource = source("verseArch/services/recipeInstanceService.js");
  const insertStart = instanceSource.indexOf("export async function insertRecipeInstance");
  const insertEnd = instanceSource.indexOf("export async function getActiveRecipeInstanceForVerse", insertStart);
  const insert = instanceSource.slice(insertStart, insertEnd);
  assert.ok(insert.indexOf("assertRecipeCreationEligible") < insert.indexOf('supabase\n    .from("verse_recipe_instances")'));

  const createStart = instanceSource.indexOf("export async function createRecipeInstanceForNewVerse");
  const createEnd = instanceSource.indexOf("export async function", createStart + 1);
  const create = instanceSource.slice(createStart, createEnd);
  assert.ok(create.indexOf("assertRecipeCreationEligible") < create.indexOf("insertRecipeInstance"));

  const modelSource = source("verseArch/verseModel.js");
  const modelStart = modelSource.indexOf("export async function createVerseWithRecipeInstance");
  const modelEnd = modelSource.indexOf("export async function", modelStart + 1);
  const modelCreate = modelSource.slice(modelStart, modelEnd);
  assert.ok(modelCreate.indexOf("assertRecipeCreationEligible") < modelCreate.indexOf('supabase.rpc("create_verse_with_recipe_instance"'));

  const configSource = source("verseArch/configCore/configCoreService.js");
  const migrationStart = configSource.indexOf("async function applyRecipeMigration");
  const migrationEnd = configSource.indexOf("return { applyMutation", migrationStart);
  const migration = configSource.slice(migrationStart, migrationEnd);
  assert.ok(migration.indexOf("assertRecipeCreationEligible") < migration.indexOf("requireOwner"));
  assert.ok(migration.indexOf("assertRecipeCreationEligible") < migration.indexOf("rpcApplyRecipeMigration"));
});

check("D5 existing-instance backfill is the only explicit persistence bypass", () => {
  const instanceSource = source("verseArch/services/recipeInstanceService.js");
  const backfillSource = fs.readFileSync(new URL("../scripts/backfillVerseRecipeInstances.js", import.meta.url), "utf8");
  assert.match(instanceSource, /eligibilityContext\s*=\s*"new_instance"/);
  assert.match(instanceSource, /eligibilityContext\s*!==\s*"existing_instance_backfill"/);
  assert.match(backfillSource, /eligibilityContext:\s*"existing_instance_backfill"/);
});

check("D6 no clone/import/duplicate/restore-as-new recipe creation route exists", () => {
  const serviceSource = source("verseArch/verseService.js");
  const routeSource = source("verseArch/verseController.js");
  const combined = `${serviceSource}\n${routeSource}`;
  assert.doesNotMatch(combined, /(?:clone|duplicate|fork|import|restore)[A-Za-z]*(?:Recipe|Verse).*?(?:insertRecipeInstance|createVerseWithRecipeInstance)/is);
});

check("D7 Creator consumes the server catalog and handles the typed stale-client denial", () => {
  const creatorSource = fs.readFileSync(new URL("../../rora-frontend/src/pages/VerseCreatorFlow.jsx", import.meta.url), "utf8");
  assert.match(creatorSource, /axios\.get\("\/verses\/builder\/catalog"\)/);
  assert.match(creatorSource, /recipe_creation_retired/);
  assert.match(creatorSource, /This recipe is no longer available for new Verses\./);
});

console.log(`\nRETIRED RECIPE CREATION CONTRACT: ${passed} passed, 0 failed`);
