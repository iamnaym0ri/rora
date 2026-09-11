// Showcase Wall Recipe Phase 2 catalog/compiler contract.
// Run: node tests/showcaseCatalogCompilerContract.mjs

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { isShowcaseManifest } from "../verseArch/recipes/showcaseMetadata.js";

const {
  compileVersePayload,
  validateCompiledPayload,
  listBuilderCatalog,
} = await import("../verseArch/templateCompiler/index.cjs");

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
  return validation.valid ? validation.payload : null;
}

function featureTypes(payload, routeKey = "feed") {
  return (payload?.routes?.[routeKey]?.features || []).map((feature) => feature.type);
}

function baseConfig(overrides = {}) {
  return {
    name: "Showcase Contract",
    slug: "showcase-contract",
    tone: "intimate",
    privacy: "public",
    hero: { type: "palette", value: "#cf4a3a" },
    ...overrides,
  };
}

const catalog = listBuilderCatalog();
const gallery = catalog.archetypes.find((entry) => entry.key === "gallery_showcase");
const showcase = gallery?.recipes?.find((entry) => entry.key === "showcase_wall");

assert("gallery_showcase archetype present", !!gallery);
assert("gallery_showcase.showcase_wall recipe present", !!showcase);
assert("Showcase Wall presentation userFacingName", showcase?.userFacingName === "Showcase Wall");
assert("Showcase Wall roadmap is not planned-only", gallery?.recipeRoadmap?.plannedCount === 0);
assert("Showcase Wall variants exposed", Array.isArray(showcase?.variants) && showcase.variants.length === 3);
assert("Showcase Wall starters exposed", Array.isArray(showcase?.starters) && showcase.starters.length === 3);
assert("Showcase Wall starter topics exposed", showcase?.starters?.some((starter) => starter.key === "starter_portfolio_wall" && starter.showcaseTopics?.includes("Featured")));
assert("Showcase Wall support systems resolved", showcase?.supportSystems?.some((system) => system.key === "showcaseWorks") && showcase.supportSystems.some((system) => system.key === "materialsShelf"));

const showcasePayload = compile("showcase", baseConfig({
  archetype: "gallery_showcase",
  recipe: "showcase_wall",
  variant: "studio_lookbook",
  recipeStarter: "starter_studio_lookbook",
  feedFamily: "text_only",
  feedSort: "trending",
  layoutPreset: "three_region",
  features: { boards: true, chat_room: true, discovery_rail: true, gathering: true },
}), 3601);

if (showcasePayload) {
  const manifest = showcasePayload.manifest;
  const types = featureTypes(showcasePayload);
  assert("Showcase manifest.recipe.key is showcase_wall", manifest.recipe?.key === "showcase_wall");
  assert("Showcase manifest activates Phase 1 guard", isShowcaseManifest(manifest) === true);
  assert("Showcase manifest displayName is Showcase Wall", manifest.recipe?.displayName === "Showcase Wall");
  assert("Showcase firstRunTasks compile", Array.isArray(manifest.recipe?.firstRunTasks) && manifest.recipe.firstRunTasks.length === 7);
  assert("Showcase setupChecklist compiles", Array.isArray(manifest.recipe?.setupChecklist) && manifest.recipe.setupChecklist.length === 7);
  assert("Showcase suggestedObjects compile", Array.isArray(manifest.recipe?.suggestedObjects?.workIdeas));
  assert("Showcase primitiveBindings compile", manifest.recipe?.primitiveBindings?.showcaseWall?.metadataPath === "metadata.showcase");
  assert("Showcase allowedDesignControls compile", manifest.recipe?.allowedDesignControls?.accent?.type === "hex");
  assert("Showcase starterStructure topics compile", manifest.recipe?.starterStructure?.showcaseTopics?.includes("Projects"));
  assert("Showcase starterStructure materials label", manifest.recipe?.starterStructure?.materialsLabel === "Studio Materials");
  assert("Showcase runtime one-region policy", manifest.runtime?.regionPolicy?.shape === "one_region" && manifest.runtime.regionPolicy.regions?.[0]?.role === "showcase");
  assert("Showcase feed semantics forced image_dominant", manifest.runtime?.feedFamily === "image_dominant");
  assert("Showcase feed layout/focus forced", manifest.runtime?.feedLayoutFamily === "masonry" && manifest.runtime?.feedFocusMode === "gallery");
  assert("Showcase feed sort forced latest", manifest.behaviors?.find((b) => b.id === "feed.sort")?.policy?.defaultSort === "latest");
  assert("Showcase emits showcaseWall", types.includes("showcaseWall"));
  assert("Showcase route is a single full-bleed wall surface", types.length === 1 && types[0] === "showcaseWall");
  assert("Showcase does not emit generic feed feature", !types.includes("feed"));
  assert("Showcase does not emit chat/boards/discovery/gathering routes", !showcasePayload.routes.messages && !showcasePayload.routes.board && !types.some((type) => ["chat", "chatLobby", "grungeBoard", "aestheticDiscovery"].includes(type)));
  const caps = manifest.runtime?.commandPanel?.capabilities || {};
  assert("Showcase command capabilities include resources/setup/design/owner/navigation", caps.resources === true && caps.setup === true && caps.design === true && caps.owner === true && caps.navigation === true);
  assert("Showcase command capabilities disable communication/chat groups", caps.communication === false && caps.chat === false && caps.rooms === false && caps.channels === false);

  const wall = (showcasePayload.routes?.feed?.features || []).find((f) => f.type === "showcaseWall");
  assert("showcaseWall feature present in feed route", !!wall);
  assert("showcaseWall ui carries a title", typeof wall?.props?.ui?.title === "string");
  assert("showcaseWall data.recipeKey is showcase_wall", wall?.props?.data?.recipeKey === "showcase_wall");
  assert("showcaseWall data.resourceScope is verse-library", wall?.props?.data?.resourceScope?.scopeType === "verse" && wall.props.data.resourceScope.scopeId === null);
  assert("showcaseWall data.metadataPath", wall?.props?.data?.metadataPath === "metadata.showcase");
  assert("showcaseWall data.materialsLabel", wall?.props?.data?.materialsLabel === "Studio Materials");
  assert("showcaseWall behavior endpoint /verses/feed", wall?.props?.behavior?.endpoint === "/verses/feed");
  assert("showcaseWall behavior contentFamily image_dominant", wall?.props?.behavior?.contentFamily === "image_dominant");
  assert("showcaseWall disables social engagement chrome", wall?.props?.behavior?.socialEngagementChrome === false);
  assert("Showcase feed route layout is a full-bleed stack", showcasePayload.routes?.feed?.layout?.type === "stack");
}

const plainGalleryPayload = compile("recipe-less gallery", baseConfig({
  archetype: "gallery_showcase",
  slug: "plain-gallery",
}), 3602);
if (plainGalleryPayload) {
  const types = featureTypes(plainGalleryPayload);
  assert("recipe-less Gallery has no recipe manifest", plainGalleryPayload.manifest.recipe === null);
  assert("recipe-less Gallery still emits generic feed", types.includes("feed"));
  assert("recipe-less Gallery does not emit showcaseWall", !types.includes("showcaseWall"));
}

const existingRecipes = [
  ["reader", baseConfig({ archetype: "editorial_journal", recipe: "reader", slug: "reader-existing" })],
  ["channel_hub", baseConfig({ archetype: "chat_community", recipe: "channel_hub", slug: "ch-existing" })],
  ["hearth", baseConfig({ archetype: "hybrid_club", recipe: "hearth", slug: "hearth-existing" })],
  ["open_hours", baseConfig({ archetype: "hybrid_club", recipe: "open_hours", slug: "oh-existing" })],
];

existingRecipes.forEach(([key, cfg], index) => {
  const payload = compile(`existing recipe ${key}`, cfg, 3700 + index);
  if (payload) assert(`existing recipe ${key} manifest key`, payload.manifest.recipe?.key === key);
});

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const blockPayloadSource = fs.readFileSync(path.join(repoRoot, "rora-frontend/src/blocks/blockPayload.js"), "utf8");
const showcaseBlockSource = fs.readFileSync(path.join(repoRoot, "rora-frontend/src/blocks/features/showcaseWallBlock.jsx"), "utf8");
assert("blockPayload imports ShowcaseWallBlock", blockPayloadSource.includes("showcaseWallBlock.jsx"));
assert("blockPayload registers showcaseWall", /showcaseWall:\s*ShowcaseWallBlock/.test(blockPayloadSource));
assert("ShowcaseWallBlock identifies Showcase Wall", showcaseBlockSource.includes("Showcase Wall"));

const verseJsxSource = fs.readFileSync(path.join(repoRoot, "rora-frontend/src/Verse.jsx"), "utf8");
assert("Verse.jsx renders showcaseWall full-bleed", /SELF_VERSE_BLEED_BLOCKS[\s\S]*?showcaseWall/.test(verseJsxSource));
const recipeRegistrySource = fs.readFileSync(path.join(repoRoot, "rora-frontend/src/commands/providers/recipeProviderRegistry.js"), "utf8");
assert("Showcase Wall command label registered", /showcase_wall:\s*"Showcase Wall"/.test(recipeRegistrySource));
const allowlistSource = fs.readFileSync(path.join(repoRoot, "backend-logic/verseArch/templateCompiler/templates/aesthetic_club.cjs"), "utf8");
assert("template allowlist registers showcaseWall", /showcaseWall:\s*\{/.test(allowlistSource));

const total = passed + failed;
console.log(`Showcase Catalog/Compiler contract - ${passed}/${total} passed`);
if (failed) {
  console.error("");
  failures.forEach((line) => console.error(`  ${line}`));
  console.error("");
  process.exit(1);
}
