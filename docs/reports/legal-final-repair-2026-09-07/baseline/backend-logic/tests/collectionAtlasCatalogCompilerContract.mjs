// Collection Atlas Recipe Phase 2 catalog/compiler contract.
// Run: node tests/collectionAtlasCatalogCompilerContract.mjs

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { isCollectionAtlasManifest } from "../verseArch/recipes/collectionAtlasMetadata.js";

const {
  compileVersePayload,
  validateCompiledPayload,
  listBuilderCatalog,
} = await import("../verseArch/templateCompiler/index.cjs");
const diversityModule = await import("../verseArch/templateCompiler/diversityCatalog.cjs");
const { ARCHETYPE_DEFINITIONS } = diversityModule.default || diversityModule;

let passed = 0;
let failed = 0;
const failures = [];

function assert(label, value) {
  if (value) {
    passed += 1;
    return;
  }
  failed += 1;
  failures.push(`x ${label}`);
}

function compile(label, cfg, verseId) {
  const result = compileVersePayload("aesthetic_club", cfg, { verseId });
  assert(`${label}: compile valid`, result.valid === true);
  if (!result.valid) return null;
  const validation = validateCompiledPayload("aesthetic_club", result.payload);
  assert(`${label}: validate valid (${(validation.errors || []).join(", ")})`, validation.valid === true);
  return validation.valid ? { payload: validation.payload, warnings: result.warnings || [] } : null;
}

function featureTypes(payload, routeKey = "board") {
  return (payload?.routes?.[routeKey]?.features || []).map((feature) => feature.type);
}

function baseConfig(overrides = {}) {
  return {
    name: "Atlas Contract",
    slug: "atlas-contract",
    tone: "archival",
    privacy: "public",
    hero: { type: "palette", value: "#5aa87a" },
    ...overrides,
  };
}

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (rel) => fs.readFileSync(path.join(repoRoot, rel), "utf8");

const declared = ARCHETYPE_DEFINITIONS?.boards_collections?.recipes?.collection_atlas;
assert("boards_collections.recipes.collection_atlas exists", !!declared);
assert("recipe key is collection_atlas", declared?.key === "collection_atlas");
assert("recipe label/product name is Collection Atlas", declared?.label === "Collection Atlas" && declared?.userFacingName === "Collection Atlas");
assert("metadata path is metadata.collectionAtlas", declared?.metadataPath === "metadata.collectionAtlas");
assert("projection key is collectionAtlas", declared?.projectionKey === "collectionAtlas");
assert("resource scope is verse/null", declared?.resourceScope?.scopeType === "verse" && declared.resourceScope.scopeId === null);
assert("Feed V2 declaration is text_image/masonry/contextual",
  declared?.contentFamily === "text_image" && declared?.layoutFamily === "masonry" && declared?.focusMode === "contextual");
assert("runtime shell is collectionAtlas", declared?.shellKind === "collectionAtlas");
assert("default surface is board", declared?.defaultSurfaceKey === "board");

const variantKeys = Object.keys(declared?.variants || {});
assert("three MVP variants exist", ["moodboard_studio", "reference_library", "research_collection"].every((key) => variantKeys.includes(key)) && variantKeys.length === 3);
for (const key of ["moodboard_studio", "reference_library", "research_collection"]) {
  assert(`${key} section presets exist`, Array.isArray(declared?.variants?.[key]?.sectionPresets) && declared.variants[key].sectionPresets.length === 5);
  assert(`${key} library label exists`, typeof declared?.variants?.[key]?.libraryLabel === "string" && declared.variants[key].libraryLabel.length > 0);
}
assert("first-run setup tasks exist on recipe metadata", Array.isArray(declared?.setupChecklist) && declared.setupChecklist.length === 7);
assert("starter first-run tasks exist", Object.values(declared?.starters || {}).every((starter) => Array.isArray(starter.firstRunTasks) && starter.firstRunTasks.length === 7));
assert("primitive binding collectionAtlas exists", declared?.primitiveBindings?.collectionAtlas?.metadataPath === "metadata.collectionAtlas");
assert("primitive binding carries projection/resource scope", declared?.primitiveBindings?.collectionAtlas?.projectionKey === "collectionAtlas" && declared.primitiveBindings.collectionAtlas.resourceScope?.scopeId === null);
assert("primitive binding disables saved import/social chrome", declared?.primitiveBindings?.collectionAtlas?.features?.savedImport === false && declared.primitiveBindings.collectionAtlas.features.socialEngagementChrome === false);

const creationCatalog = listBuilderCatalog();
const catalog = listBuilderCatalog({ includeCreationRetired: true });
const boards = catalog.archetypes.find((entry) => entry.key === "boards_collections");
const atlas = boards?.recipes?.find((entry) => entry.key === "collection_atlas");
const creationBoards = creationCatalog.archetypes.find((entry) => entry.key === "boards_collections");
assert("boards_collections archetype remains present in runtime catalog", !!boards);
assert("Collection Atlas remains available for existing-instance characterization", !!atlas);
assert("Collection Atlas is absent from the production creation catalog",
  !creationBoards?.recipes?.some((entry) => entry.key === "collection_atlas"));
assert("Collection Atlas is not roadmap-only", boards?.recipeRoadmap?.plannedCount === 0);
assert("builder recipe copy is user-facing", /source-aware atlas/i.test(atlas?.shortDescription || ""));
assert("builder variants expose section presets", atlas?.variants?.some((variant) => variant.key === "reference_library" && variant.sectionPresets?.includes("Sources")));
assert("builder starters expose setup tasks", atlas?.starters?.some((starter) => starter.key === "research_collection" && starter.firstRunTasks?.length === 7));
assert("builder support systems include atlas/source/resource systems",
  atlas?.supportSystems?.some((system) => system.key === "collectionAtlasEntries")
  && atlas.supportSystems.some((system) => system.key === "sourceAtlas")
  && atlas.supportSystems.some((system) => system.key === "sharedResources"));

const atlasCompile = compile("collection_atlas", baseConfig({
  archetype: "boards_collections",
  recipe: "collection_atlas",
  variant: "reference_library",
  recipeStarter: "reference_library",
  feedFamily: "image_dominant",
  feedSort: "trending",
  layoutPreset: "three_region",
  defaultSurface: "feed",
  features: { boards: true, chat_room: true, discovery_rail: true, gathering: true },
}), 4601);

if (atlasCompile) {
  const { payload, warnings } = atlasCompile;
  const manifest = payload.manifest;
  const boardTypes = featureTypes(payload, "board");
  const feedTypes = featureTypes(payload, "feed");
  const boardFeature = (payload.routes?.board?.features || []).find((feature) => feature.type === "collectionAtlas");
  const blockData = boardFeature?.props?.data || {};
  const behavior = boardFeature?.props?.behavior || {};
  const caps = manifest.runtime?.commandPanel?.capabilities || {};

  assert("collection_atlas resolves without unknown-recipe warning", !warnings.some((warning) => /not declared/.test(warning)));
  assert("manifest.recipe.key is collection_atlas", manifest.recipe?.key === "collection_atlas");
  assert("manifest activates Phase 1 guard", isCollectionAtlasManifest(manifest) === true);
  assert("manifest archetype remains boards_collections", manifest.runtime?.archetype === "boards_collections");
  assert("manifest default surface is board", manifest.runtime?.defaultSurface === "board");
  assert("manifest feed semantics are text_image/masonry/contextual",
    manifest.runtime?.feedFamily === "text_image" && manifest.runtime?.feedLayoutFamily === "masonry" && manifest.runtime?.feedFocusMode === "contextual");
  assert("manifest firstRunTasks compile", Array.isArray(manifest.recipe?.firstRunTasks) && manifest.recipe.firstRunTasks.length === 7);
  assert("manifest setupChecklist compiles", Array.isArray(manifest.recipe?.setupChecklist) && manifest.recipe.setupChecklist.length === 7);
  assert("manifest primitive binding compiles", manifest.recipe?.primitiveBindings?.collectionAtlas?.projectionKey === "collectionAtlas");
  assert("manifest variant section presets compile", manifest.recipe?.variant?.sectionPresets?.includes("Sources"));
  assert("manifest starter section presets compile", manifest.recipe?.starterStructure?.sectionPresets?.includes("Open Questions"));
  assert("manifest starter library label compiles", manifest.recipe?.starterStructure?.libraryLabel === "Reference Library");
  assert("command panel capabilities enable required groups",
    ["navigation", "resources", "recipe", "owner", "setup", "verse", "diagnostics"].every((key) => caps[key] === true));
  assert("command panel capabilities disable forbidden groups",
    ["communication", "moderation", "support", "stats", "design", "rooms", "channels", "chat", "gathering", "discovery"].every((key) => caps[key] === false));

  assert("/board emits collectionAtlas", boardTypes.length === 1 && boardTypes[0] === "collectionAtlas");
  assert("/board does not emit grungeBoard for collection_atlas", !boardTypes.includes("grungeBoard"));
  assert("/board does not emit generic recent feed/discovery rails", !boardTypes.some((type) => ["feed", "aestheticDiscovery"].includes(type)));
  assert("/feed alias is non-generic for collection_atlas", feedTypes.length === 1 && feedTypes[0] === "collectionAtlas");
  assert("collectionAtlas block data carries recipeKey", blockData.recipeKey === "collection_atlas");
  assert("collectionAtlas block data carries archetypeKey", blockData.archetypeKey === "boards_collections");
  assert("collectionAtlas block data carries metadataPath", blockData.metadataPath === "metadata.collectionAtlas");
  assert("collectionAtlas block data carries projectionKey", blockData.projectionKey === "collectionAtlas");
  assert("collectionAtlas block data carries resourceScope", blockData.resourceScope?.scopeType === "verse" && blockData.resourceScope.scopeId === null);
  assert("collectionAtlas block data carries Feed V2", blockData.feedV2?.contentFamily === "text_image" && blockData.feedV2?.layoutFamily === "masonry" && blockData.feedV2?.focusMode === "contextual");
  assert("collectionAtlas block data carries variant/section metadata", blockData.variant?.key === "reference_library" && blockData.sectionPresets?.includes("People"));
  assert("collectionAtlas block data carries setup tasks", Array.isArray(blockData.setupTasks) && blockData.setupTasks.length === 7);
  assert("collectionAtlas block data carries feature switches", blockData.sourceLibraryEnabled === true && blockData.sectionFiltersEnabled === true && blockData.tagFiltersEnabled === true && blockData.featuredEntriesEnabled === true && blockData.pinnedEntriesEnabled === true);
  assert("collectionAtlas block data disables savedImport/social chrome", blockData.savedImport === false && blockData.socialEngagementChrome === false);
  assert("collectionAtlas behavior is scaffold/no auto fetch", behavior.recipe === "collection_atlas" && behavior.autoFetch === false);
  assert("Collection Atlas board route layout is full-bleed stack", payload.routes?.board?.layout?.type === "stack");
}

const plainBoards = compile("recipe-less boards_collections", baseConfig({
  archetype: "boards_collections",
  slug: "plain-boards",
}), 4602);
if (plainBoards) {
  const types = featureTypes(plainBoards.payload, "board");
  assert("base boards_collections has no recipe manifest", plainBoards.payload.manifest.recipe === null);
  assert("base boards_collections still emits grungeBoard", types.includes("grungeBoard"));
  assert("base boards_collections does not emit collectionAtlas", !types.includes("collectionAtlas"));
}

const unknownBoards = compile("unknown boards recipe", baseConfig({
  archetype: "boards_collections",
  slug: "unknown-boards",
  recipe: "unknown_collection_recipe",
}), 4603);
if (unknownBoards) {
  const types = featureTypes(unknownBoards.payload, "board");
  assert("unknown recipe fallback warns as before", unknownBoards.warnings.some((warning) => /not declared/.test(warning)));
  assert("unknown recipe fallback has no recipe manifest", unknownBoards.payload.manifest.recipe === null);
  assert("unknown recipe fallback still emits grungeBoard", types.includes("grungeBoard"));
  assert("unknown recipe fallback does not emit collectionAtlas", !types.includes("collectionAtlas"));
}

const existingRecipes = [
  ["reader", baseConfig({ archetype: "editorial_journal", recipe: "reader", slug: "reader-existing" })],
  ["showcase_wall", baseConfig({ archetype: "gallery_showcase", recipe: "showcase_wall", slug: "showcase-existing" })],
  ["channel_hub", baseConfig({ archetype: "chat_community", recipe: "channel_hub", slug: "ch-existing" })],
  ["hearth", baseConfig({ archetype: "hybrid_club", recipe: "hearth", slug: "hearth-existing" })],
  ["open_hours", baseConfig({ archetype: "hybrid_club", recipe: "open_hours", slug: "oh-existing" })],
];

existingRecipes.forEach(([key, cfg], index) => {
  const compiled = compile(`existing recipe ${key}`, cfg, 4700 + index);
  if (compiled) assert(`existing recipe ${key} manifest key`, compiled.payload.manifest.recipe?.key === key);
});

const blockPayloadSource = read("rora-frontend/src/blocks/blockPayload.js");
const verseJsxSource = read("rora-frontend/src/Verse.jsx");
const atlasBlockPath = path.join(repoRoot, "rora-frontend/src/blocks/features/collectionAtlasBlock.jsx");
const atlasBlockSource = fs.existsSync(atlasBlockPath) ? fs.readFileSync(atlasBlockPath, "utf8") : "";
const allowlistSource = read("backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs");
const staticFallbackSource = read("rora-frontend/src/verseBuilderCatalog.js");

assert("blockPayload imports CollectionAtlasBlock", blockPayloadSource.includes("collectionAtlasBlock.jsx"));
assert("blockPayload registers collectionAtlas", /collectionAtlas:\s*CollectionAtlasBlock/.test(blockPayloadSource));
assert("Verse.jsx renders collectionAtlas full-bleed", /SELF_VERSE_BLEED_BLOCKS[\s\S]*?collectionAtlas/.test(verseJsxSource));
assert("template allowlist registers collectionAtlas", /collectionAtlas:\s*\{/.test(allowlistSource));
assert("CollectionAtlasBlock source exists", fs.existsSync(atlasBlockPath));
// Phase 3 replaced the minimal Phase 2 scaffold with the real product surface:
// the block now fetches the feed + verse.library and owns the atlas views.
assert("Phase 3 surface replaced the pending scaffold", !atlasBlockSource.includes("Phase 3 frontend surface pending"));
assert("Phase 3 block fetches feed/resources", /\baxios\b/.test(atlasBlockSource) && atlasBlockSource.includes("/verses/feed"));
assert("frontend static fallback does not expose Collection Atlas for creation", !staticFallbackSource.includes("collection_atlas"));

// Phase 4 flipped these from Phase 2's "no provider/pack yet" negatives to
// positive assertions: the command provider is registered and the Resource Pack
// registry item exists. (Full provider/pack behavior lives in
// collectionAtlasCommandsContract + collectionAtlasResourcePackContract.)
const providerRegistrySource = read("rora-frontend/src/commands/providers/recipeProviderRegistry.js");
assert("collection_atlas command provider registered", /collection_atlas\s*:/.test(providerRegistrySource) && providerRegistrySource.includes("collectionAtlasCommands"));
assert("collectionAtlasCommands provider file exists", fs.existsSync(path.join(repoRoot, "rora-frontend/src/commands/providers/collectionAtlasCommands.js")));

const resourcePackRegistrySource = read("backend-logic/verseArch/resourcePacks/resourcePackRegistry.js");
assert("Collection Atlas resource pack registry item added", resourcePackRegistrySource.includes("collection-atlas-starter-kit") && resourcePackRegistrySource.includes("collection_atlas"));

const total = passed + failed;
console.log(`Collection Atlas Catalog/Compiler contract - ${passed}/${total} passed`);
if (failed) {
  console.error("");
  failures.forEach((line) => console.error(`  ${line}`));
  console.error("");
  process.exit(1);
}
