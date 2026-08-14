// Discovery Loop Recipe Phase 2 catalog/compiler contract.
// Run: node tests/discoveryLoopCatalogCompilerContract.mjs

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { isDiscoveryLoopManifest } from "../verseArch/recipes/discoveryLoopMetadata.js";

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

function featureTypes(payload, routeKey = "feed") {
  return (payload?.routes?.[routeKey]?.features || []).map((feature) => feature.type);
}

function baseConfig(overrides = {}) {
  return {
    name: "Discovery Loop Contract",
    slug: "discovery-loop-contract",
    tone: "expressive",
    privacy: "public",
    hero: { type: "palette", value: "#3fe0c8" },
    ...overrides,
  };
}

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (rel) => fs.readFileSync(path.join(repoRoot, rel), "utf8");

const declared = ARCHETYPE_DEFINITIONS?.media_social?.recipes?.discovery_loop;
assert("media_social.recipes.discovery_loop exists", !!declared);
assert("recipe key is discovery_loop", declared?.key === "discovery_loop");
assert("recipe label/product name is Discovery Loop", declared?.label === "Discovery Loop" && declared?.userFacingName === "Discovery Loop");
assert("metadata path is metadata.discoveryLoop", declared?.metadataPath === "metadata.discoveryLoop");
assert("projection key is discoveryLoop", declared?.projectionKey === "discoveryLoop");
assert("default surface is feed", declared?.defaultSurfaceKey === "feed" && declared?.defaultSurfaceLabel === "Discover");
assert("resource scope is verse/null", declared?.resourceScope?.scopeType === "verse" && declared.resourceScope.scopeId === null);
assert("Feed V2 declaration is image_dominant/masonry/gallery",
  declared?.contentFamily === "image_dominant" && declared?.layoutFamily === "masonry" && declared?.focusMode === "gallery");
assert("runtime shell is discoveryLoop", declared?.shellKind === "discoveryLoop");
assert("social engagement chrome is enabled", declared?.socialEngagementChrome === true);

const variantKeys = Object.keys(declared?.variants || {});
assert("three Discovery Loop variants exist",
  ["feed_society", "creator_drop", "signal_room"].every((key) => variantKeys.includes(key)) && variantKeys.length === 3);
assert("variants share one visual world",
  ["feed_society", "creator_drop", "signal_room"].every((key) =>
    declared?.variants?.[key]?.designDefaults?.accent === "#3fe0c8"
    && declared.variants[key].designDefaults?.navigationSkin === "lobby"));

const setupKeys = (declared?.setupChecklist || []).map((task) => task.key);
assert("setup checklist has required seven keys",
  [
    "add-loop-description",
    "add-first-media-post",
    "choose-interest-tags",
    "create-first-prompt-label",
    "feature-first-post",
    "add-first-resource",
    "share-loop",
  ].every((key) => setupKeys.includes(key)) && setupKeys.length === 7);
assert("planned starter pack slug is metadata only", declared?.starterPackSlug === "discovery-loop-starter-kit");
assert("starter first-run tasks exist", declared?.starters?.starter_loop_foundation?.firstRunTasks?.length === 7);

const binding = declared?.primitiveBindings?.discoveryLoop;
const laneKeys = (binding?.lanes || []).map((lane) => lane.key);
assert("primitive binding discoveryLoop exists", binding?.metadataPath === "metadata.discoveryLoop");
assert("primitive binding carries projection/resource scope", binding?.projectionKey === "discoveryLoop" && binding.resourceScope?.scopeId === null);
assert("primitive binding carries all required lanes",
  ["discover", "featured", "fresh", "prompt", "signals", "tags"].every((key) => laneKeys.includes(key)) && laneKeys.length === 6);
assert("primitive binding carries safe labels/endpoints", binding?.safeCopyLabels?.ranking === "How this loop ranks" && binding?.endpoints?.feed === "/verses/feed");
assert("primitive binding enables MVP features",
  binding?.features?.featuredPosts === true
  && binding.features.pinnedPosts === true
  && binding.features.promptLabels === true
  && binding.features.tagFilters === true
  && binding.features.resourceShelf === true
  && binding.features.socialSignals === true
  && binding.features.mediaFirstComposer === true
  && binding.features.mediaDetail === true
  && binding.features.setupStrip === true
  && binding.features.transparentRanking === true);
assert("primitive binding disables future adaptive/vector flags",
  binding?.features?.personalization === false
  && binding.features.adaptiveSignals === false
  && binding.features.mediaVectorFeatures === false);

const declaredCaps = declared?.commandPanelCapabilities || {};
assert("command panel capabilities enable MVP groups",
  ["navigation", "communication", "resources", "recipe", "owner", "moderation", "support", "stats", "design", "setup", "verse", "diagnostics", "discovery"].every((key) => declaredCaps[key] === true));
assert("command panel capabilities disable room/channel/chat/gathering groups",
  ["rooms", "channels", "chat", "gathering"].every((key) => declaredCaps[key] === false));

const creationCatalog = listBuilderCatalog();
const catalog = listBuilderCatalog({ includeCreationRetired: true });
const media = catalog.archetypes.find((entry) => entry.key === "media_social");
const loop = media?.recipes?.find((entry) => entry.key === "discovery_loop");
const creationMedia = creationCatalog.archetypes.find((entry) => entry.key === "media_social");
assert("media_social archetype remains present in runtime catalog", !!media);
assert("Discovery Loop remains available for existing-instance characterization", !!loop);
assert("Discovery Loop is absent from the production creation catalog",
  !creationMedia?.recipes?.some((entry) => entry.key === "discovery_loop"));
assert("Discovery Loop is not roadmap-only", media?.recipeRoadmap?.plannedCount === 0 && Array.isArray(media.recipeRoadmap.planned) && media.recipeRoadmap.planned.length === 0);
assert("builder recipe copy is user-facing", /media-first social loop/i.test(loop?.shortDescription || ""));
assert("builder variants exposed", loop?.variants?.some((variant) => variant.key === "signal_room"));
assert("builder starter setup tasks exposed", loop?.starters?.some((starter) => starter.key === "starter_loop_foundation" && starter.firstRunTasks?.length === 7));
assert("builder support systems include loop/signal/resource systems",
  loop?.supportSystems?.some((system) => system.key === "discoveryLoopMedia")
  && loop.supportSystems.some((system) => system.key === "visibleSignals")
  && loop.supportSystems.some((system) => system.key === "sharedResources"));

const forbiddenCopy = /for you|personalized|adaptive|learns from you|ai feed|understands your taste|based on your/i;
assert("builder Discovery Loop copy avoids forbidden MVP language", !forbiddenCopy.test(JSON.stringify(loop || {})));

const loopCompile = compile("discovery_loop", baseConfig({
  archetype: "media_social",
  recipe: "discovery_loop",
  variant: "signal_room",
  recipeStarter: "starter_loop_foundation",
  feedFamily: "text_only",
  feedSort: "trending",
  layoutPreset: "three_region",
  defaultSurface: "settings",
  features: { boards: true, chat_room: true, discovery_rail: true, gathering: true },
}), 5601);

if (loopCompile) {
  const { payload, warnings } = loopCompile;
  const manifest = payload.manifest;
  const feedTypes = featureTypes(payload, "feed");
  const block = (payload.routes?.feed?.features || []).find((feature) => feature.type === "discoveryLoop");
  const blockData = block?.props?.data || {};
  const behavior = block?.props?.behavior || {};
  const caps = manifest.runtime?.commandPanel?.capabilities || {};

  assert("discovery_loop resolves without unknown-recipe warning", !warnings.some((warning) => /not declared/.test(warning)));
  assert("manifest.recipe.key is discovery_loop", manifest.recipe?.key === "discovery_loop");
  assert("manifest activates Phase 1 guard", isDiscoveryLoopManifest(manifest) === true);
  assert("manifest archetype remains media_social", manifest.runtime?.archetype === "media_social");
  assert("manifest default surface is feed", manifest.runtime?.defaultSurface === "feed");
  assert("manifest feed semantics are image_dominant/masonry/gallery",
    manifest.runtime?.feedFamily === "image_dominant" && manifest.runtime?.feedLayoutFamily === "masonry" && manifest.runtime?.feedFocusMode === "gallery");
  assert("manifest feed sort forced latest", manifest.behaviors?.find((b) => b.id === "feed.sort")?.policy?.defaultSort === "latest");
  assert("manifest suppresses base media_social capabilities",
    manifest.capabilities?.boards === false && manifest.capabilities?.chatRoom === false && manifest.capabilities?.discoveryRail === false && manifest.capabilities?.gathering === false);
  assert("manifest firstRunTasks compile", Array.isArray(manifest.recipe?.firstRunTasks) && manifest.recipe.firstRunTasks.length === 7);
  assert("manifest setupChecklist compiles", Array.isArray(manifest.recipe?.setupChecklist) && manifest.recipe.setupChecklist.length === 7);
  assert("manifest primitive binding compiles", manifest.recipe?.primitiveBindings?.discoveryLoop?.projectionKey === "discoveryLoop");
  assert("manifest runtime one-region policy", manifest.runtime?.regionPolicy?.shape === "one_region" && manifest.runtime.regionPolicy.regions?.[0]?.role === "discoveryLoop");
  assert("command panel capabilities enable required groups",
    ["navigation", "communication", "resources", "recipe", "owner", "moderation", "support", "stats", "design", "setup", "verse", "diagnostics", "discovery"].every((key) => caps[key] === true));
  assert("command panel capabilities disable forbidden groups",
    ["rooms", "channels", "chat", "gathering"].every((key) => caps[key] === false));

  assert("/feed emits only discoveryLoop", feedTypes.length === 1 && feedTypes[0] === "discoveryLoop");
  assert("/feed does not emit generic feed/aesthetic/chat/boards",
    !feedTypes.some((type) => ["feed", "aestheticDiscovery", "chatLobby", "grungeBoard", "chatroomMembers"].includes(type)));
  assert("discovery_loop does not emit messages or board routes", !payload.routes.messages && !payload.routes.board);
  assert("discoveryLoop block data carries recipeKey", blockData.recipeKey === "discovery_loop");
  assert("discoveryLoop block data carries archetypeKey", blockData.archetypeKey === "media_social");
  assert("discoveryLoop block data carries metadataPath", blockData.metadataPath === "metadata.discoveryLoop");
  assert("discoveryLoop block data carries projectionKey", blockData.projectionKey === "discoveryLoop");
  assert("discoveryLoop block data carries resourceScope", blockData.resourceScope?.scopeType === "verse" && blockData.resourceScope.scopeId === null);
  assert("discoveryLoop block data carries Feed V2", blockData.feedV2?.contentFamily === "image_dominant" && blockData.feedV2?.layoutFamily === "masonry" && blockData.feedV2?.focusMode === "gallery");
  assert("discoveryLoop block data carries lanes", Array.isArray(blockData.lanes) && ["discover", "featured", "fresh", "prompt", "signals", "tags"].every((key) => blockData.lanes.some((lane) => lane.key === key)));
  assert("discoveryLoop block data carries setup tasks", Array.isArray(blockData.setupTasks) && blockData.setupTasks.length === 7);
  assert("discoveryLoop block data carries endpoint hints", blockData.endpoints?.feed === "/verses/feed" && blockData.endpoints?.item === "/verses/feed/item");
  assert("discoveryLoop block data carries command capabilities", blockData.commandPanelCapabilities?.discovery === true && blockData.commandPanelCapabilities?.chat === false);
  assert("discoveryLoop block data carries planned starter slug", blockData.starterPackSlug === "discovery-loop-starter-kit");
  assert("discoveryLoop block data disables future adaptive/vector flags",
    blockData.features?.personalization === false
    && blockData.features?.adaptiveSignals === false
    && blockData.features?.mediaVectorFeatures === false
    && blockData.personalization === false
    && blockData.adaptiveSignals === false
    && blockData.mediaVectorFeatures === false);
  assert("discoveryLoop behavior is scaffold/no auto fetch", behavior.recipe === "discovery_loop" && behavior.autoFetch === false);
  assert("discoveryLoop behavior endpoint/content semantics", behavior.endpoint === "/verses/feed" && behavior.contentFamily === "image_dominant" && behavior.defaultLayoutFamily === "masonry" && behavior.defaultFocusMode === "gallery");
  assert("discoveryLoop behavior carries transparent ranking and false future flags",
    behavior.transparentRanking === true
    && behavior.personalization === false
    && behavior.adaptiveSignals === false
    && behavior.mediaVectorFeatures === false);
  assert("Discovery Loop feed route layout is full-bleed stack", payload.routes?.feed?.layout?.type === "stack");
}

const plainMedia = compile("recipe-less media_social", baseConfig({
  archetype: "media_social",
  slug: "plain-media-social",
}), 5602);
if (plainMedia) {
  const types = featureTypes(plainMedia.payload, "feed");
  assert("base media_social has no recipe manifest", plainMedia.payload.manifest.recipe === null);
  assert("base media_social still emits generic feed", types.includes("feed"));
  assert("base media_social still emits aestheticDiscovery", types.includes("aestheticDiscovery"));
  assert("base media_social still emits chatLobby", types.includes("chatLobby"));
  assert("base media_social does not emit discoveryLoop", !types.includes("discoveryLoop"));
  assert("base media_social keeps routeMode media behavior", plainMedia.payload.routes?.feed?.layout?.type === "grid");
  assert("base media_social keeps chat/discovery capabilities",
    plainMedia.payload.manifest.capabilities?.chatRoom === true && plainMedia.payload.manifest.capabilities?.discoveryRail === true);
}

const unknownMedia = compile("unknown media_social recipe", baseConfig({
  archetype: "media_social",
  slug: "unknown-media-social",
  recipe: "unknown_media_recipe",
}), 5603);
if (unknownMedia) {
  const types = featureTypes(unknownMedia.payload, "feed");
  assert("unknown media recipe fallback warns as before", unknownMedia.warnings.some((warning) => /not declared/.test(warning)));
  assert("unknown media recipe fallback has no recipe manifest", unknownMedia.payload.manifest.recipe === null);
  assert("unknown media recipe fallback still emits generic feed", types.includes("feed"));
  assert("unknown media recipe fallback does not emit discoveryLoop", !types.includes("discoveryLoop"));
}

const existingRecipes = [
  ["reader", baseConfig({ archetype: "editorial_journal", recipe: "reader", slug: "reader-existing" })],
  ["showcase_wall", baseConfig({ archetype: "gallery_showcase", recipe: "showcase_wall", slug: "showcase-existing" })],
  ["collection_atlas", baseConfig({ archetype: "boards_collections", recipe: "collection_atlas", slug: "atlas-existing" })],
  ["channel_hub", baseConfig({ archetype: "chat_community", recipe: "channel_hub", slug: "ch-existing" })],
];

existingRecipes.forEach(([key, cfg], index) => {
  const compiled = compile(`existing recipe ${key}`, cfg, 5700 + index);
  if (compiled) assert(`existing recipe ${key} manifest key`, compiled.payload.manifest.recipe?.key === key);
});

const allowlistSource = read("backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs");
const blockPayloadSource = read("rora-frontend/src/blocks/blockPayload.js");
const verseJsxSource = read("rora-frontend/src/Verse.jsx");
const providerRegistrySource = read("rora-frontend/src/commands/providers/recipeProviderRegistry.js");
const resourcePackRegistrySource = read("backend-logic/verseArch/resourcePacks/resourcePackRegistry.js");
const workerSource = read("embed-worker/rora_embed_worker.py");

assert("template allowlist registers discoveryLoop", /discoveryLoop:\s*\{/.test(allowlistSource));
// Phase 3 lands the frontend product surface: DiscoveryLoopBlock is now
// registered and full-bleed allowlisted. (These were Phase-2-negative
// assertions; flipped when Phase 3 shipped, mirroring how Phase 2 updated the
// stale Phase-1 diversityCatalog assertion.)
assert("Phase 3 adds DiscoveryLoopBlock frontend registration", /discoveryLoop:\s*DiscoveryLoopBlock/.test(blockPayloadSource));
assert("Phase 3 adds discoveryLoop full-bleed frontend registration", /SELF_VERSE_BLEED_BLOCKS[\s\S]*?discoveryLoop/.test(verseJsxSource));
// Phase 4 lands the command provider registration + the starter Resource Pack.
// (These were Phase-3-negative assertions; flipped when Phase 4 shipped, mirroring
// how Phase 3 flipped the stale Phase-2 negatives.) The Python worker stays a
// later (4A/4B) deferral and must remain untouched.
assert("Phase 4 adds command provider registration for discovery_loop", /discovery_loop:\s*discoveryLoopCommands/.test(providerRegistrySource));
assert("Phase 4 adds the discovery-loop-starter-kit registry item", resourcePackRegistrySource.includes("discovery-loop-starter-kit"));
assert("Phase 4 does not alter Python worker for Discovery Loop", !workerSource.includes("discovery_loop"));

const total = passed + failed;
console.log(`Discovery Loop Catalog/Compiler contract - ${passed}/${total} passed`);
if (failed) {
  console.error("");
  failures.forEach((line) => console.error(`  ${line}`));
  console.error("");
  process.exit(1);
}
