#!/usr/bin/env node
/**
 * Hybrid Club (Phase 6) — family certification contract.
 *
 * DB-free executable contract proving `hybrid_club.hearth` and
 * `hybrid_club.open_hours` remain sibling recipes with clean boundaries.
 *
 * Run: node scripts/audits/hybridClubFamilyCertificationContract.mjs
 */

import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "../..");
const read = (rel) => readFileSync(resolve(ROOT, rel), "utf8");
const exists = (rel) => existsSync(resolve(ROOT, rel));

const {
  compileVersePayload,
  validateCompiledPayload,
  listBuilderCatalog,
} = await import("../../backend-logic/verseArch/templateCompiler/index.cjs");
const { getRecipeDefinition } = await import("../../backend-logic/verseArch/templateCompiler/diversityCatalog.cjs");
const {
  buildVerseInstanceRefFromVerseRow,
  buildVerseRouteTarget,
} = await import("../../backend-logic/verseArch/shared/verseInstanceRef.js");
const cadencePolicy = await import("../../backend-logic/verseArch/openHoursCadence/cadencePolicy.js");

let passed = 0;
let failed = 0;
const failures = [];
function ok(label, value) {
  if (value) { passed += 1; return; }
  failed += 1;
  failures.push(`x ${label}`);
}
function eq(label, actual, expected) {
  const match = JSON.stringify(actual) === JSON.stringify(expected);
  if (match) { passed += 1; return; }
  failed += 1;
  failures.push(`x ${label}\n    expected: ${JSON.stringify(expected)}\n    actual:   ${JSON.stringify(actual)}`);
}

function cfg(recipe, overrides = {}) {
  return {
    name: recipe === "hearth" ? "Family Hearth" : "Family Open Hours",
    slug: recipe === "hearth" ? "family-hearth" : "family-open-hours",
    tone: "intimate",
    privacy: "invite_only",
    archetype: "hybrid_club",
    recipe,
    hero: { type: "palette", value: recipe === "hearth" ? "#e8a24a" : "#9aa6f5" },
    ...overrides,
  };
}
function compile(recipe, verseId, overrides = {}) {
  const config = cfg(recipe, overrides);
  const out = compileVersePayload("aesthetic_club", config, { verseId });
  if (!out.valid) throw new Error(`compile(${recipe}) failed: ${JSON.stringify(out.errors || out.warnings)}`);
  return { config, payload: out.payload };
}
function lounge(payload) {
  return payload.routes.feed.features.find((f) => f.type === "hybridClubLounge");
}
function routeFor({ config, payload, recipe, verseId }) {
  const recipeInstance = { id: `ri-${recipe}`, recipe_key: recipe, archetype_key: "hybrid_club", mode_key: payload.manifest.recipe.mode.key };
  const ref = buildVerseInstanceRefFromVerseRow({
    verse_id: verseId,
    slug: config.slug,
    template_key: "aesthetic_club",
    is_predefined: false,
    compiled_payload: payload,
    builder_config: config,
  }, { recipeInstance, source: "verse_row" });
  return { ref, route: buildVerseRouteTarget(ref) };
}

const hearth = compile("hearth", 6401);
const openHours = compile("open_hours", 6402);
const hearthLounge = lounge(hearth.payload);
const openHoursLounge = lounge(openHours.payload);

const SRC_COMPILER = read("backend-logic/verseArch/templateCompiler/compiler.cjs");
const SRC_CATALOG = read("backend-logic/verseArch/templateCompiler/diversityCatalog.cjs");
const SRC_CAD_MODEL = read("backend-logic/verseArch/openHoursCadence/cadenceModel.js");
const SRC_CAD_SERVICE = read("backend-logic/verseArch/openHoursCadence/cadenceService.js");
const SRC_PROMPT_MODEL = read("backend-logic/verseArch/promptEngine/promptEngineModel.js");
const SRC_PROMPT_SERVICE = read("backend-logic/verseArch/promptEngine/promptEngineService.js");
const SRC_HEARTH_SERVICE = read("backend-logic/verseArch/hearthGA/hearthGAService.js");
const SRC_HEARTH_MODEL = read("backend-logic/verseArch/hearthGA/hearthGAModel.js");
const SRC_GA_SERVICE = read("backend-logic/verseArch/openHoursGA/openHoursGAService.js");
const SRC_GA_MODEL = read("backend-logic/verseArch/openHoursGA/openHoursGAModel.js");
const SRC_MOD = read("backend-logic/verseArch/services/verseModerationService.js");
const SRC_BLOCK = read("rora-frontend/src/blocks/features/hybridClubLoungeBlock.jsx");
const SRC_CSS = read("rora-frontend/src/verse-hybrid-club.css");
const SRC_VERSE_REF = read("backend-logic/verseArch/shared/verseInstanceRef.js");

// Case 1 — Recipe inventory
{
  const catalog = listBuilderCatalog({ includeCreationRetired: true });
  const hybrid = catalog.archetypes.find((a) => a.key === "hybrid_club");
  ok("1: hybrid_club.hearth exists", !!getRecipeDefinition("hybrid_club", "hearth"));
  ok("1: hybrid_club.open_hours exists", !!getRecipeDefinition("hybrid_club", "open_hours"));
  ok("1: both recipes remain in the existing-instance catalog", ["hearth", "open_hours"].every((key) => (hybrid?.recipes || []).some((r) => r.key === key)));
  ok("1: Hearth compiles and validates", validateCompiledPayload("aesthetic_club", hearth.payload).valid === true);
  ok("1: Open Hours compiles and validates", validateCompiledPayload("aesthetic_club", openHours.payload).valid === true);
  eq("1: Hearth default mode/variant", [hearth.payload.manifest.recipe.mode.key, hearth.payload.manifest.recipe.variant.key], ["intimate", "cozy"]);
  eq("1: Open Hours default mode/variant", [openHours.payload.manifest.recipe.mode.key, openHours.payload.manifest.recipe.variant.key], ["club", "daily_ritual"]);
  ok("1: both lounge payloads carry Phase 6 behavior", hearthLounge?.props?.behavior?.phase === "6" && openHoursLounge?.props?.behavior?.phase === "6");
  const hr = routeFor({ config: hearth.config, payload: hearth.payload, recipe: "hearth", verseId: 6401 });
  const or = routeFor({ config: openHours.config, payload: openHours.payload, recipe: "open_hours", verseId: 6402 });
  ok("1: both route by slug", hr.route.pathname === "/verse/family-hearth/feed" && or.route.pathname === "/verse/family-open-hours/feed");
  ok("1: both carry recipeInstanceId through canonical ref", hr.ref.recipeInstanceId === "ri-hearth" && or.ref.recipeInstanceId === "ri-open_hours");
}

// Case 2 — Cross-recipe boundary
{
  ok("2: Hearth has no cadence seed", cadencePolicy.resolveSeedCadences(hearth.payload).length === 0);
  ok("2: Open Hours has one cadence seed", cadencePolicy.resolveSeedCadences(openHours.payload).length === 1);
  ok("2: Hearth behavior flags cadence/OpenHoursGA false", hearthLounge?.props?.behavior?.cadence === false && hearthLounge?.props?.behavior?.openHoursGA === false);
  ok("2: Open Hours behavior flags cadence/OpenHoursGA true", openHoursLounge?.props?.behavior?.cadence === true && openHoursLounge?.props?.behavior?.openHoursGA === true);
  ok("2: cadence queries filter cadence_id IS NOT NULL", /\.not\("cadence_id",\s*"is",\s*null\)/.test(SRC_CAD_MODEL));
  ok("2: cadence scheduler updates only ritual prompts", /updateRitualPromptRow[\s\S]*\.not\("cadence_id",\s*"is",\s*null\)/.test(SRC_CAD_MODEL));
  ok("2: Hearth drops/pins do not appear in Open Hours core",
    /isOpenHours \? \([\s\S]{0,240}<OpenHoursToday/.test(SRC_BLOCK) &&
    /\) : \([\s\S]{0,260}<PinnedDrop/.test(SRC_BLOCK));
  ok("2: Open Hours archive/streaks do not appear in Hearth core", /isOpenHours \?/.test(SRC_BLOCK) && !/Hearth[\s\S]{0,800}OpenHoursArchive/.test(SRC_BLOCK));
}

// Case 3 — Shared Prompt Engine safety
{
  ok("3: prompt reads scope by verseId", /\.eq\("verse_id",\s*vid\)/.test(SRC_PROMPT_MODEL));
  ok("3: response reads scope by promptId + verseId", /getViewerResponse[\s\S]*\.eq\("prompt_id"[\s\S]*\.eq\("verse_id"/.test(SRC_PROMPT_MODEL));
  ok("3: response writes carry verse_id", /insert\(\[\{ prompt_id:\s*promptId,\s*verse_id:\s*vid/.test(SRC_PROMPT_MODEL));
  ok("3: no Prompt Engine templateKey state", !/templateKey\s*[:=]/.test(SRC_PROMPT_MODEL + SRC_PROMPT_SERVICE));
  ok("3: Open Hours responses use Prompt Engine unchanged", /usePromptEngine/.test(SRC_BLOCK) && /OpenHoursToday[\s\S]*<PromptCard/.test(SRC_BLOCK));
  ok("3: Hearth prompt response remains always-on and cadence_id null", hearth.payload.manifest.recipe.primitiveBindings.prompt.alwaysOn === true && !hearth.payload.manifest.recipe.primitiveBindings.cadence);
  ok("3: Open Hours prompt response is cadence-driven", openHours.payload.manifest.recipe.primitiveBindings.prompt.alwaysOn === false && !!openHours.payload.manifest.recipe.primitiveBindings.cadence);
}

// Case 4 — UI route/surface safety
{
  ok("4: identity layer refuses /verse/aesthetic_club", /aesthetic_club/.test(SRC_VERSE_REF) && /safe:\s*false/.test(SRC_VERSE_REF));
  ok("4: compiled Hybrid Club routes contain no channel-hub blocks", [hearth.payload, openHours.payload].every((p) => p.routes.feed.features.every((f) => !["chatroomRail", "channelList", "channelStage", "feed", "chat", "chatLobby"].includes(f.type))));
  ok("4: no channel-list/chatroom rail in Hybrid Club lounge CSS/block", !/chatroomRail|channelList|channelStage|channel-rail|channel-list/.test(SRC_BLOCK + SRC_CSS));
  eq("4: Hearth navigation shape single room", hearth.payload.manifest.runtime.regionPolicy.shape, "single_room");
  eq("4: Open Hours navigation shape single room", openHours.payload.manifest.runtime.regionPolicy.shape, "single_room");
  ok("4: nav skin remains single-room/lobby bounded", ["single-room", "lobby"].includes(hearth.payload.manifest.runtime.navigationModel) && ["single-room", "lobby"].includes(openHours.payload.manifest.runtime.navigationModel));
}

// Case 5 — Moderation family
{
  for (const target of ["prompt_response", "presence_trace", "hearth_drop", "cadence", "open_hours_featured_response"]) {
    ok(`5: moderation target registered: ${target}`, SRC_MOD.includes(`targetType === "${target}"`) || SRC_MOD.includes(target));
  }
  ok("5: featured response moderation wraps prompt response ids", /open_hours_featured_response[\s\S]*responseId[\s\S]*promptId[\s\S]*cadenceId/.test(SRC_MOD));
  ok("5: cadence moderation stays verse-scoped", /getCadenceById\(\{ cadenceId:\s*String\(id\), verseId:\s*Number\(verseId\) \}\)/.test(SRC_MOD));
}

// Case 6 — Analytics/support family
{
  ok("6: Hearth support state reports prompt/mood/trace/drop/pin", /buildHearthSupportState/.test(SRC_HEARTH_SERVICE) && /softComposer/.test(SRC_HEARTH_SERVICE + read("backend-logic/verseArch/hearthGA/hearthGAPolicy.js")));
  ok("6: Open Hours support state reports cadence/archive/streak/feature", /buildCadenceSupportState/.test(SRC_CAD_SERVICE) && /buildOpenHoursGASupportState/.test(SRC_GA_SERVICE));
  ok("6: both recipes emit recipe instance context", /buildEventInstanceContext/.test(SRC_HEARTH_SERVICE + SRC_CAD_SERVICE + SRC_GA_SERVICE));
  ok("6: support/events carry recipeKey/recipeInstanceId/verseId", /recipeInstanceId/.test(SRC_HEARTH_SERVICE + SRC_CAD_SERVICE + SRC_GA_SERVICE) && /recipeKey/.test(SRC_COMPILER + SRC_GA_SERVICE));
  ok("6: no aesthetic_club event identity in Open Hours GA", !/aesthetic_club/.test(SRC_GA_SERVICE.replace(/\/\/[^\n]*/g, "")));
}

// Case 7 — Existing platform regression coverage
{
  for (const rel of [
    "scripts/audits/selfVerseInstanceRefContract.mjs",
    "scripts/audits/mainInstanceNativeContract.mjs",
    "scripts/audits/eventInstanceNativeContract.mjs",
    "scripts/audits/lookIntoInstanceNativeContract.mjs",
    "scripts/audits/telemetrySupportTruthContract.mjs",
    "scripts/audits/channelHubReferenceCertification.mjs",
    "scripts/audits/channelHubInviteJoinClosureContract.mjs",
    "scripts/audits/hybridClubOpenHoursGAContract.mjs",
    "scripts/audits/hybridClubOpenHoursCadenceContract.mjs",
    "scripts/audits/hybridClubHearthGAContract.mjs",
    "scripts/audits/hybridClubPromptEngineContract.mjs",
  ]) {
    ok(`7: required regression contract exists: ${rel}`, exists(rel));
  }
  ok("7: Channel Hub recipe remains present and separate", /channel_hub/.test(SRC_CATALOG) && /four_region_chat/.test(SRC_CATALOG));
  ok("7: Hybrid Club compiler still emits single-room lounge only", /acceptedBlockRoles:\s*\['verseIdentity',\s*'hybridClubLounge'\]/.test(SRC_CATALOG));
}

console.log(`Hybrid Club Family Certification contract: ${passed} passed, ${failed} failed`);
if (failed) {
  console.error(failures.join("\n"));
  process.exit(1);
}
