// Discovery Loop Recipe Phase 4 — command provider contract (backend-run, PURE).
// ----------------------------------------------------------------------------
// Drives the FRONTEND Discovery Loop command provider + recipe registry + the
// shared role filter directly from node (every module on the path is pure JS — it
// imports only commandTypes/commandGroups, no React/DOM), exactly like the
// collectionAtlas / showcase command contracts. It also reads the block + verseNav
// source to prove the runtime-action bridge + setup + feature/pin safety are wired
// end-to-end without a browser.
//
// Proves: provider registered for `discovery_loop`; label "Discovery Loop"; the
// ELEVEN owner/mod/member/visitor commands exist; every command dispatches
// DISCOVERY_LOOP_RUNTIME_ACTION with one of the ELEVEN wired loop actions (no fake
// / unhandled action); NO forbidden adaptive/personalization command or copy;
// role gating disables owner/mod commands for lower roles while leaving the
// transparent lane + share commands enabled; capability gating drops
// open-media-library / import-starter-kit / view-setup when disabled;
// open-media-library + import-starter-kit reuse Resource Core (not duplicated);
// the block listens for rora:discovery-loop-action and handles all eleven actions
// + cleans up; verseNav forwards DISCOVERY_LOOP_RUNTIME_ACTION →
// rora:discovery-loop-action; feature/pin safety guards the active-post-only path;
// setup completion is data-backed + idempotent; and Reader / Showcase / Collection
// Atlas providers + bridges are unchanged.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const loopProvider     = await import("../../rora-frontend/src/commands/providers/discoveryLoopCommands.js");
const atlasProvider    = await import("../../rora-frontend/src/commands/providers/collectionAtlasCommands.js");
const showcaseProvider = await import("../../rora-frontend/src/commands/providers/showcaseCommands.js");
const readerProvider   = await import("../../rora-frontend/src/commands/providers/readerCommands.js");
const registry         = await import("../../rora-frontend/src/commands/providers/recipeProviderRegistry.js");
const normalize        = await import("../../rora-frontend/src/commands/commandNormalize.js");

let passed = 0;
let failed = 0;
const failures = [];
function assert(label, value) {
  if (value) { passed += 1; return; }
  failed += 1;
  failures.push(`✗ ${label}`);
}

// The eleven actions the Phase 3/4 block actually handles in its
// `rora:discovery-loop-action` switch — the provider must never emit anything else.
const WIRED_ACTIONS = new Set([
  "new-media-post", "open-discover", "open-featured", "open-fresh", "open-prompts",
  "open-signals", "feature-media", "open-media-library", "view-setup", "share-loop",
  "import-starter-kit",
]);

// Adaptive / personalization language + command shapes that are BANNED for the
// transparent loop (parking3 §Forbidden Commands / §Copy Rules).
const BANNED = [
  "for you", "for-you", "personalize", "personalized", "adaptive", "learns from you",
  "ai feed", "tailored to you", "based on your taste", "based on your aesthetic taste",
  "based on your video taste", "recommendation brain", "algorithm trained on you",
  "tune-algorithm", "tune algorithm", "find-similar", "find similar", "vector-search",
  "vector search", "train-taste", "recommend-for-you", "recommend for you",
];
function hasBanned(str) {
  const s = String(str || "").toLowerCase();
  return BANNED.some((b) => s.includes(b));
}

function build(caps) {
  return loopProvider.buildCommands({
    recipeKey: "discovery_loop",
    recipeLabel: "Discovery Loop",
    capabilities: caps || {},
  });
}
// Fresh normalized copies each call — filterByRole mutates enabled/status.
function normalized(caps) { return build(caps).map(normalize.normalizeCommand); }
function roleView(role, caps) { return normalize.filterByRole(normalized(caps), role); }
function byId(list) { return Object.fromEntries(list.map((c) => [c.id, c])); }

// ── Registration ─────────────────────────────────────────────────────────────
assert("[registry] provider registered for discovery_loop",
  registry.RECIPE_COMMAND_PROVIDERS.discovery_loop === loopProvider.buildCommands);
assert("[registry] getRecipeCommandProvider('discovery_loop') resolves the loop provider",
  registry.getRecipeCommandProvider("discovery_loop") === loopProvider.buildCommands);
assert("[registry] getRecipeCommandProvider is case-insensitive",
  registry.getRecipeCommandProvider("DISCOVERY_LOOP") === loopProvider.buildCommands);
assert("[registry] label is 'Discovery Loop'", registry.recipeUserFacingLabel("discovery_loop") === "Discovery Loop");
assert("[registry] RECIPE_LABELS.discovery_loop === 'Discovery Loop'", registry.RECIPE_LABELS.discovery_loop === "Discovery Loop");
assert("[registry] never returns aesthetic_club label", registry.recipeUserFacingLabel("discovery_loop") !== "aesthetic_club");

// ── Command list (full capabilities) ─────────────────────────────────────────
const full = build({});
const fullIds = full.map((c) => c.id);
const expectedIds = [
  "discovery-loop:new-media-post", "discovery-loop:open-discover", "discovery-loop:open-featured",
  "discovery-loop:open-fresh", "discovery-loop:open-prompts", "discovery-loop:open-signals",
  "discovery-loop:feature-media", "discovery-loop:open-media-library", "discovery-loop:view-setup",
  "discovery-loop:share-loop", "discovery-loop:import-starter-kit",
];
assert("[commands] all eleven commands present", expectedIds.every((id) => fullIds.includes(id)));
assert("[commands] no extra/unknown command ids", fullIds.every((id) => expectedIds.includes(id)) && fullIds.length === 11);

// ── Required lane / control commands exist (acceptance gate) ─────────────────
for (const id of ["discovery-loop:new-media-post", "discovery-loop:open-discover",
  "discovery-loop:open-featured", "discovery-loop:open-fresh", "discovery-loop:open-prompts",
  "discovery-loop:open-signals", "discovery-loop:feature-media", "discovery-loop:open-media-library",
  "discovery-loop:view-setup", "discovery-loop:share-loop"]) {
  assert(`[gate] required command exists: ${id}`, fullIds.includes(id));
}

// ── Action payloads — every command dispatches the runtime bridge ────────────
assert("[bridge] every command uses DISCOVERY_LOOP_RUNTIME_ACTION intent",
  full.every((c) => c.intent === "DISCOVERY_LOOP_RUNTIME_ACTION"));
assert("[bridge] every command carries a wired action + recipe + command-panel source",
  full.every((c) => WIRED_ACTIONS.has(c.payload?.action)
    && c.payload?.recipe === "discovery_loop"
    && c.payload?.source === "command-panel"));
const emittedActions = new Set(full.map((c) => c.payload?.action));
assert("[bridge] emitted actions === the eleven wired block actions (no fake actions)",
  emittedActions.size === 11 && [...WIRED_ACTIONS].every((a) => emittedActions.has(a)));

// Specific action mappings (lockstep with the block switch).
const fid = byId(full.map(normalize.normalizeCommand));
assert("[bridge] new-media-post action", fid["discovery-loop:new-media-post"].payload.action === "new-media-post");
assert("[bridge] open-discover action", fid["discovery-loop:open-discover"].payload.action === "open-discover");
assert("[bridge] open-featured action", fid["discovery-loop:open-featured"].payload.action === "open-featured");
assert("[bridge] open-fresh action", fid["discovery-loop:open-fresh"].payload.action === "open-fresh");
assert("[bridge] open-prompts action", fid["discovery-loop:open-prompts"].payload.action === "open-prompts");
assert("[bridge] open-signals action", fid["discovery-loop:open-signals"].payload.action === "open-signals");
assert("[bridge] feature-media action", fid["discovery-loop:feature-media"].payload.action === "feature-media");
assert("[bridge] open-media-library action", fid["discovery-loop:open-media-library"].payload.action === "open-media-library");
assert("[bridge] view-setup action", fid["discovery-loop:view-setup"].payload.action === "view-setup");
assert("[bridge] share-loop action", fid["discovery-loop:share-loop"].payload.action === "share-loop");
assert("[bridge] import-starter-kit action", fid["discovery-loop:import-starter-kit"].payload.action === "import-starter-kit");

// ── No forbidden adaptive/personalization command or copy ────────────────────
const FORBIDDEN_IDS = [
  "discovery-loop:open-for-you", "discovery-loop:personalize-feed", "discovery-loop:tune-algorithm",
  "discovery-loop:adaptive-mode", "discovery-loop:find-similar", "discovery-loop:vector-search",
  "discovery-loop:train-taste", "discovery-loop:recommend-for-you",
];
assert("[honesty] no forbidden adaptive command ids", FORBIDDEN_IDS.every((id) => !fullIds.includes(id)));
assert("[honesty] no forbidden adaptive action names",
  full.every((c) => !hasBanned(c.payload?.action)));
assert("[honesty] no forbidden adaptive copy in labels/descriptions",
  full.every((c) => !hasBanned(c.label) && !hasBanned(c.description)));
assert("[honesty] no forbidden adaptive copy in keywords",
  full.every((c) => (c.keywords || []).every((k) => !hasBanned(k))));

// ── Reuse — no duplication of global Resource Core management commands ────────
assert("[reuse] provider does not duplicate global resource-management command ids",
  full.every((c) => !["resources:open-library", "resources:add", "resources:add-link",
    "resources:add-text", "resources:upload-public-file", "resources:import-pack"].includes(c.id)));
assert("[reuse] provider never uses the global OPEN_COMMAND_PANEL resource intent directly",
  full.every((c) => c.intent !== "OPEN_COMMAND_PANEL"));

// ── Role gating ──────────────────────────────────────────────────────────────
const owner   = byId(roleView("owner"));
const mod     = byId(roleView("mod"));
const member  = byId(roleView("member"));
const visitor = byId(roleView("visitor"));

// owner — everything enabled
assert("[role] owner: new-media-post enabled", owner["discovery-loop:new-media-post"].enabled === true);
assert("[role] owner: feature-media enabled", owner["discovery-loop:feature-media"].enabled === true);
assert("[role] owner: open-media-library enabled", owner["discovery-loop:open-media-library"].enabled === true);
assert("[role] owner: view-setup enabled", owner["discovery-loop:view-setup"].enabled === true);
assert("[role] owner: import-starter-kit enabled", owner["discovery-loop:import-starter-kit"].enabled === true);
assert("[role] owner: lanes enabled", ["open-discover", "open-featured", "open-fresh", "open-prompts", "open-signals"]
  .every((k) => owner[`discovery-loop:${k}`].enabled === true));
assert("[role] owner: share-loop enabled", owner["discovery-loop:share-loop"].enabled === true);

// mod — feature-media + open-media-library enabled; owner-only disabled
assert("[role] mod: feature-media enabled (mod+)", mod["discovery-loop:feature-media"].enabled === true);
assert("[role] mod: open-media-library enabled (member+)", mod["discovery-loop:open-media-library"].enabled === true);
assert("[role] mod: new-media-post disabled (owner only)", mod["discovery-loop:new-media-post"].enabled === false);
assert("[role] mod: view-setup disabled (owner only)", mod["discovery-loop:view-setup"].enabled === false);
assert("[role] mod: import-starter-kit disabled (owner only)", mod["discovery-loop:import-starter-kit"].enabled === false);

// member — only open-media-library + lanes + share enabled
assert("[role] member: new-media-post disabled (owner only)", member["discovery-loop:new-media-post"].enabled === false);
assert("[role] member: feature-media disabled (mod only)", member["discovery-loop:feature-media"].enabled === false);
assert("[role] member: view-setup disabled (owner only)", member["discovery-loop:view-setup"].enabled === false);
assert("[role] member: import-starter-kit disabled (owner only)", member["discovery-loop:import-starter-kit"].enabled === false);
assert("[role] member: open-media-library enabled (member+)", member["discovery-loop:open-media-library"].enabled === true);
assert("[role] member: lanes + share enabled",
  ["open-discover", "open-featured", "open-fresh", "open-prompts", "open-signals", "share-loop"]
    .every((k) => member[`discovery-loop:${k}`].enabled === true));

// visitor — only lanes + share enabled
// PHASE 1 (Command Panel V2) — CORRECTED, and to a STRONGER property. These
// asserted "disabled for visitor". A row a visitor could not run is now removed
// rather than dimmed: the panel educates INSIDERS, and publishing the Verse's
// operational surface to an outsider is not education. The lanes and share rows
// below are ungated and stay enabled, so the visitor's transparent surface is
// unchanged.
assert("[role] visitor: new-media-post ABSENT", visitor["discovery-loop:new-media-post"] === undefined);
assert("[role] visitor: feature-media ABSENT", visitor["discovery-loop:feature-media"] === undefined);
assert("[role] visitor: open-media-library ABSENT (member+)", visitor["discovery-loop:open-media-library"] === undefined);
assert("[role] visitor: view-setup ABSENT", visitor["discovery-loop:view-setup"] === undefined);
assert("[role] visitor: import-starter-kit ABSENT", visitor["discovery-loop:import-starter-kit"] === undefined);
assert("[role] visitor: transparent lanes + share enabled",
  ["open-discover", "open-featured", "open-fresh", "open-prompts", "open-signals", "share-loop"]
    .every((k) => visitor[`discovery-loop:${k}`].enabled === true));

// ── Capability gating ────────────────────────────────────────────────────────
assert("[caps] resources:false drops open-media-library", build({ resources: false }).every((c) => c.id !== "discovery-loop:open-media-library"));
assert("[caps] resources:false drops import-starter-kit", build({ resources: false }).every((c) => c.id !== "discovery-loop:import-starter-kit"));
assert("[caps] resources:false keeps the lanes + share + new-media-post",
  ["open-discover", "open-featured", "open-fresh", "open-prompts", "open-signals", "share-loop", "new-media-post", "feature-media"]
    .every((k) => build({ resources: false }).some((c) => c.id === `discovery-loop:${k}`)));
assert("[caps] setup:false drops view-setup", build({ setup: false }).every((c) => c.id !== "discovery-loop:view-setup"));

// ── Runtime-action bridge source proof (no browser) ──────────────────────────
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const blockSrc = fs.readFileSync(path.join(repoRoot, "rora-frontend/src/blocks/features/discoveryLoopBlock.jsx"), "utf8");
const navSrc   = fs.readFileSync(path.join(repoRoot, "rora-frontend/src/verseNav.jsx"), "utf8");

assert("[block] listens for rora:discovery-loop-action", blockSrc.includes('window.addEventListener("rora:discovery-loop-action"'));
assert("[block] cleans up the discovery-loop-action listener", blockSrc.includes('window.removeEventListener("rora:discovery-loop-action"'));
assert("[block] handles all eleven wired actions",
  [...WIRED_ACTIONS].every((a) => blockSrc.includes(`case "${a}":`)));
// PHASE 0 CORRECTION. Each recognised case now also calls `claim()` so the
// dispatcher can tell "the loop took it" from "the loop is not mounted". The
// property this asserts is unchanged and is now MORE important: the default arm
// must still fall through WITHOUT claiming, because a mounted runtime that does
// not implement an action has to read as unavailable rather than as success.
assert("[block] unknown actions no-op via a default case that does NOT claim the action",
  /case "import-starter-kit": importStarterKit\(\); claim\(\); break;\s*default: break;/.test(blockSrc));
assert("[block] open-media-library + import-starter-kit reuse the Command Panel Resources flow",
  blockSrc.includes("const openMediaLibrary") && blockSrc.includes("const importStarterKit")
  && blockSrc.includes('resourceAction: "importPack"'));
// PHASE 0 CORRECTION. The bridge no longer builds a bare `new CustomEvent(...)`
// inline: it goes through `dispatchRuntimeWindowAction`, which attaches an
// acknowledgement slot and lets the caller learn whether a MOUNTED listener
// actually took the action. The event name and the behaviour are unchanged; the
// old assertion matched the construction, not the contract, so a strict
// improvement read as a broken runtime — the same failure mode the Phase 0a
// report diagnosed for Showcase (§G1). It now asserts the event name AND that
// the arm reports an unmounted runtime instead of swallowing the command.
assert("[nav] forwards DISCOVERY_LOOP_RUNTIME_ACTION → rora:discovery-loop-action",
  navSrc.includes('case "DISCOVERY_LOOP_RUNTIME_ACTION"')
  && navSrc.includes('dispatchRuntimeWindowAction("rora:discovery-loop-action"'));
assert("[nav] an unmounted loop is reported, not swallowed",
  navSrc.includes("COMMAND_REASON.RUNTIME_NOT_MOUNTED"));

// ── Feature / pin safety (source proof) ──────────────────────────────────────
assert("[safety] feature-media only features the active + still-present post",
  blockSrc.includes("const featureActiveMedia")
  && /activeSignalRef\.current/.test(blockSrc)
  && /signalsRef\.current\.some\(\(x\) => x\.id === s\.id\)/.test(blockSrc));
assert("[safety] feature-media falls back to the Featured lane with no mutation when no post is active",
  /featureActiveMedia[\s\S]{0,600}goToLane\("featured"\)/.test(blockSrc));
assert("[safety] feature/pin mutation stays manager-gated (canManage) on the frontend",
  /const patchSignalMeta = useCallback\(async \(signal, patch[\s\S]{0,120}if \(!signal \|\| !canManage\) return;/.test(blockSrc));

// ── focusPostId hardening (regression guards, mirrors Reader/Showcase/Atlas) ──
assert("[nav] focus guard excludes discovery_loop from generic post focus",
  navSrc.includes('focusRecipeKey === "discovery_loop"'));
assert("[block] captures focusPostId at mount (survives URL cleanup)",
  blockSrc.includes("initialFocusRef") && /const fp = initialFocusRef\.current/.test(blockSrc));

// ── Setup completion is idempotent + honest + covers the seven keys ──────────
assert("[setup] block emits COMPLETE_SETUP_TASK through the existing intent",
  blockSrc.includes('type: "COMPLETE_SETUP_TASK"'));
assert("[setup] data-backed completion is de-duped via a persisted-set guard",
  blockSrc.includes("persistedSetupRef") && /persistedSetupRef\.current\.add\(key\)/.test(blockSrc));
const SETUP_KEYS = ["add-loop-description", "add-first-media-post", "choose-interest-tags",
  "create-first-prompt-label", "feature-first-post", "add-first-resource", "share-loop"];
assert("[setup] onTaskClick handles all seven setup keys",
  SETUP_KEYS.every((k) => blockSrc.includes(`case "${k}":`)));
assert("[setup] data-backed derivations exist for the data-backed tasks",
  /d\["add-first-media-post"\]\s*=\s*true/.test(blockSrc)
  && /d\["choose-interest-tags"\]\s*=\s*true/.test(blockSrc)
  && /d\["create-first-prompt-label"\]\s*=\s*true/.test(blockSrc)
  && /d\["feature-first-post"\]\s*=\s*true/.test(blockSrc)
  && /d\["add-first-resource"\]\s*=\s*true/.test(blockSrc));
assert("[setup] acknowledgement-only fallback (markAck) is used for non-data-backed tasks",
  blockSrc.includes("const markAck") && /markAck\("share-loop"\)/.test(blockSrc) && /markAck\("add-loop-description"\)/.test(blockSrc));

// ── Reader + Showcase + Collection Atlas providers/bridges unchanged ─────────
assert("[reader] registry still maps reader → reader provider",
  registry.RECIPE_COMMAND_PROVIDERS.reader === readerProvider.buildCommands);
assert("[showcase] registry still maps showcase_wall → showcase provider",
  registry.RECIPE_COMMAND_PROVIDERS.showcase_wall === showcaseProvider.buildCommands);
assert("[atlas] registry still maps collection_atlas → atlas provider",
  registry.RECIPE_COMMAND_PROVIDERS.collection_atlas === atlasProvider.buildCommands);
assert("[reader] still uses READER_RUNTIME_ACTION (not the loop intent)",
  readerProvider.buildCommands({ recipeKey: "reader", capabilities: {} }).some((c) => c.intent === "READER_RUNTIME_ACTION")
  && readerProvider.buildCommands({ recipeKey: "reader", capabilities: {} }).every((c) => c.intent !== "DISCOVERY_LOOP_RUNTIME_ACTION"));
assert("[atlas] still uses COLLECTION_ATLAS_RUNTIME_ACTION (not the loop intent)",
  atlasProvider.buildCommands({ recipeKey: "collection_atlas", capabilities: {} }).some((c) => c.intent === "COLLECTION_ATLAS_RUNTIME_ACTION")
  && atlasProvider.buildCommands({ recipeKey: "collection_atlas", capabilities: {} }).every((c) => c.intent !== "DISCOVERY_LOOP_RUNTIME_ACTION"));
assert("[nav] Reader + Showcase + Atlas runtime bridges remain present",
  navSrc.includes('case "READER_RUNTIME_ACTION"') && navSrc.includes('case "SHOWCASE_RUNTIME_ACTION"')
  && navSrc.includes('case "COLLECTION_ATLAS_RUNTIME_ACTION"'));

// ─── Summary ────────────────────────────────────────────────────────────────
const total = passed + failed;
if (failures.length) console.log(failures.join("\n"));
console.log(`Discovery Loop command provider (Phase 4) contract — ${passed}/${total} passed`);
if (failed > 0) process.exit(1);
