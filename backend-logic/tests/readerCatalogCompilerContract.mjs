// Reader Recipe Phase 2 catalog/compiler contract.
// Run: node tests/readerCatalogCompilerContract.mjs

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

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
  failures.push(`✗ ${label}`);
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
    name: "Reader Contract",
    slug: "reader-contract",
    tone: "intimate",
    privacy: "public",
    hero: { type: "palette", value: "#c2a35e" },
    ...overrides,
  };
}

const catalog = listBuilderCatalog();
const editorial = catalog.archetypes.find((entry) => entry.key === "editorial_journal");
const reader = editorial?.recipes?.find((entry) => entry.key === "reader");

assert("editorial_journal archetype present", !!editorial);
assert("editorial_journal.reader recipe present", !!reader);
assert("Reader presentation userFacingName", reader?.userFacingName === "Reader");
assert("Reader roadmap no longer lists planned Reader", editorial?.recipeRoadmap?.plannedCount === 0);
assert("Reader variants exposed", Array.isArray(reader?.variants) && reader.variants.length === 3);
assert("Reader starters exposed", Array.isArray(reader?.starters) && reader.starters.length === 3);
assert("Reader starter topics exposed", reader?.starters?.some((starter) => starter.key === "research_archive" && starter.readerTopics?.includes("Papers")));
assert("Reader support systems resolved", reader?.supportSystems?.some((system) => system.key === "referenceShelf"));

const readerPayload = compile("reader", baseConfig({
  archetype: "editorial_journal",
  recipe: "reader",
  variant: "research_archive",
  recipeStarter: "research_archive",
  feedFamily: "image_dominant",
  feedSort: "trending",
  layoutPreset: "three_region",
  features: { boards: true, chat_room: true, discovery_rail: true, gathering: true },
}), 2601);

if (readerPayload) {
  const manifest = readerPayload.manifest;
  const types = featureTypes(readerPayload);
  assert("Reader manifest.recipe.key is reader", manifest.recipe?.key === "reader");
  assert("Reader manifest displayName is Reader", manifest.recipe?.displayName === "Reader");
  assert("Reader firstRunTasks compile without unsupported author bio", Array.isArray(manifest.recipe?.firstRunTasks)
    && manifest.recipe.firstRunTasks.length === 6
    && !manifest.recipe.firstRunTasks.some((task) => task.key === "complete-author-bio"));
  assert("Reader setupChecklist compiles without unsupported author bio", Array.isArray(manifest.recipe?.setupChecklist)
    && manifest.recipe.setupChecklist.length === 6
    && !manifest.recipe.setupChecklist.some((task) => task.key === "complete-author-bio"));
  assert("Reader suggestedObjects topicPresets compile", !!manifest.recipe?.suggestedObjects?.topicPresets?.research_archive);
  assert("Reader primitiveBindings compile", manifest.recipe?.primitiveBindings?.readerArchive?.metadataPath === "metadata.reader");
  assert("Reader allowedDesignControls compile", manifest.recipe?.allowedDesignControls?.accent?.type === "hex");
  assert("Reader starterStructure readerTopics compile", manifest.recipe?.starterStructure?.readerTopics?.includes("Papers"));
  assert("Reader runtime one-region policy", manifest.runtime?.regionPolicy?.shape === "one_region" && manifest.runtime.regionPolicy.regions?.[0]?.role === "reader");
  assert("Reader feed semantics forced text_only", manifest.runtime?.feedFamily === "text_only");
  assert("Reader feed layout/focus forced", manifest.runtime?.feedLayoutFamily === "column" && manifest.runtime?.feedFocusMode === "reader");
  assert("Reader feed sort forced latest", manifest.behaviors?.find((b) => b.id === "feed.sort")?.policy?.defaultSort === "latest");
  assert("Reader emits readerArchive", types.includes("readerArchive"));
  // PHASE 3 — the Reader archive is a single full-bleed recipe surface that owns
  // its own chrome + masthead + owner-setup strip, so the route emits ONLY
  // readerArchive (no separate navbar / identity hero / standalone ownerSetup
  // stacked above it). Owner setup data still rides on the manifest for the
  // block to render its in-surface setup strip.
  assert("Reader route is a single full-bleed archive surface", types.length === 1 && types[0] === "readerArchive");
  assert("Reader does not stack a separate ownerSetup block", !types.includes("ownerSetup"));
  assert("Reader owner setup tasks ride on the manifest for the archive block", Array.isArray(manifest.recipe?.firstRunTasks) && manifest.recipe.firstRunTasks.length === 6);
  assert("Reader does not emit generic feed feature", !types.includes("feed"));
  assert("Reader does not emit chat/boards/discovery/gathering routes", !readerPayload.routes.messages && !readerPayload.routes.board && !types.some((type) => ["chat", "chatLobby", "grungeBoard", "aestheticDiscovery"].includes(type)));
  const caps = manifest.runtime?.commandPanel?.capabilities || {};
  assert("Reader command capabilities include resources/setup/design/owner/navigation", caps.resources === true && caps.setup === true && caps.design === true && caps.owner === true && caps.navigation === true);
  assert("Reader command capabilities disable communication/chat groups", caps.communication === false && caps.chat === false && caps.rooms === false && caps.channels === false);

  // PHASE 3 — the readerArchive feature props are the exact contract the
  // frontend block reads (ui/data/behavior). Pin them so a compiler change can
  // never silently break the archive surface.
  const archive = (readerPayload.routes?.feed?.features || []).find((f) => f.type === "readerArchive");
  assert("readerArchive feature present in feed route", !!archive);
  assert("readerArchive ui carries a title", typeof archive?.props?.ui?.title === "string");
  assert("readerArchive data.recipeKey is reader", archive?.props?.data?.recipeKey === "reader");
  assert("readerArchive data.resourceScope is verse-library", archive?.props?.data?.resourceScope?.scopeType === "verse" && archive.props.data.resourceScope.scopeId === null);
  assert("readerArchive data.metadataPath", archive?.props?.data?.metadataPath === "metadata.reader");
  assert("readerArchive behavior endpoint /verses/feed", archive?.props?.behavior?.endpoint === "/verses/feed");
  assert("readerArchive behavior contentFamily text_only", archive?.props?.behavior?.contentFamily === "text_only");
  assert("Reader feed route layout is a full-bleed stack", readerPayload.routes?.feed?.layout?.type === "stack");
}

const editorialPayload = compile("recipe-less editorial", baseConfig({
  archetype: "editorial_journal",
  slug: "plain-editorial",
}), 2602);
if (editorialPayload) {
  const types = featureTypes(editorialPayload);
  assert("recipe-less Editorial has no recipe manifest", editorialPayload.manifest.recipe === null);
  assert("recipe-less Editorial still emits generic feed", types.includes("feed"));
  assert("recipe-less Editorial does not emit readerArchive", !types.includes("readerArchive"));
}

const existingRecipes = [
  ["channel_hub", baseConfig({ archetype: "chat_community", recipe: "channel_hub", slug: "ch-existing" })],
  ["hearth", baseConfig({ archetype: "hybrid_club", recipe: "hearth", slug: "hearth-existing" })],
  ["open_hours", baseConfig({ archetype: "hybrid_club", recipe: "open_hours", slug: "oh-existing" })],
];

existingRecipes.forEach(([key, cfg], index) => {
  const payload = compile(`existing recipe ${key}`, cfg, 2700 + index);
  if (payload) assert(`existing recipe ${key} manifest key`, payload.manifest.recipe?.key === key);
});

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const blockPayloadSource = fs.readFileSync(path.join(repoRoot, "rora-frontend/src/blocks/blockPayload.js"), "utf8");
const readerBlockSource = fs.readFileSync(path.join(repoRoot, "rora-frontend/src/blocks/features/readerArchiveBlock.jsx"), "utf8");
assert("blockPayload imports ReaderArchiveBlock", blockPayloadSource.includes("readerArchiveBlock.jsx"));
assert("blockPayload registers readerArchive", /readerArchive:\s*ReaderArchiveBlock/.test(blockPayloadSource));
assert("ReaderArchiveBlock identifies Reader Archive", readerBlockSource.includes("Reader Archive"));

// PHASE 3 — integration wiring (static source checks).
const verseJsxSource = fs.readFileSync(path.join(repoRoot, "rora-frontend/src/Verse.jsx"), "utf8");
assert("Verse.jsx renders readerArchive full-bleed", /SELF_VERSE_BLEED_BLOCKS[\s\S]*?readerArchive/.test(verseJsxSource));
const recipeRegistrySource = fs.readFileSync(path.join(repoRoot, "rora-frontend/src/commands/providers/recipeProviderRegistry.js"), "utf8");
assert("Reader command provider registered", /reader:\s*readerCommands/.test(recipeRegistrySource));
const verseNavSource = fs.readFileSync(path.join(repoRoot, "rora-frontend/src/verseNav.jsx"), "utf8");
assert("verseNav dispatches Reader intent through runtime registry", verseNavSource.includes("READER_RUNTIME_ACTION")
  && verseNavSource.includes("dispatchRecipeRuntimeAction") && !verseNavSource.includes("rora:reader-action"));
assert("verseNav skips aesthetic post-focus for Reader verses", /recipe\?\.key[\s\S]*?=== "reader"/.test(verseNavSource));
const readerViewSource = fs.readFileSync(path.join(repoRoot, "rora-frontend/src/blocks/features/reader/ReaderView.jsx"), "utf8");
assert("ReaderView uses rd-readerview classes", readerViewSource.includes("rd-readerview") && readerViewSource.includes("rd-rv-"));
const verseReaderSource = fs.readFileSync(path.join(repoRoot, "rora-frontend/src/blocks/features/verseReaderBlock.jsx"), "utf8");
assert("VerseReaderBlock renders metadata.reader via ReaderView", verseReaderSource.includes("ReaderView") && verseReaderSource.includes("isReaderWorkPost"));

// PHASE 4 — hardening fixes (static source guards so they can't silently regress).
const verseServiceSource = fs.readFileSync(path.join(repoRoot, "backend-logic/verseArch/verseService.js"), "utf8");
assert("Reader feed enrichment projects visibility (list)", /select\(\s*["']id, metadata, visibility["']\s*\)/.test(verseServiceSource));
assert("Reader feed-item projection fetches visibility", /select\(\s*["']metadata, visibility["']\s*\)/.test(verseServiceSource));
assert("VerseReaderBlock modal hydrates attached resources via Resource Core", verseReaderSource.includes("createVerseResourcesClient") && verseReaderSource.includes("attachedResources"));
assert("VerseReaderBlock passes attached resources + onOpenResource to ReaderView", verseReaderSource.includes("onOpenResource={openResource}") && verseReaderSource.includes("resources={attachedResources}"));
const readerRuntimeSource = fs.readFileSync(path.join(repoRoot, "rora-frontend/src/blocks/features/reader/useReaderRuntime.js"), "utf8");
assert("Reader Runtime Model gates share to public works only", /Only public works can be shared/.test(readerRuntimeSource));
assert("Reader archive delegates orchestration to useReaderRuntime", readerBlockSource.includes("useReaderRuntime") && !readerBlockSource.includes("axios"));

const total = passed + failed;
console.log(`Reader Catalog/Compiler contract — ${passed}/${total} passed`);
if (failed) {
  console.error("");
  failures.forEach((line) => console.error(`  ${line}`));
  console.error("");
  process.exit(1);
}
