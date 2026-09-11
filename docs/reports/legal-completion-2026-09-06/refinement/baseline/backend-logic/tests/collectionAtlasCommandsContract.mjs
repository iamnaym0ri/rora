// Collection Atlas Recipe Phase 4 — command provider contract (backend-run, PURE).
// ----------------------------------------------------------------------------
// Drives the FRONTEND Collection Atlas command provider + recipe registry + the
// shared role filter directly from node (every module on the path is pure JS — it
// imports only commandTypes/commandGroups, no React/DOM), the same way
// showcaseCommandsContract does. It also reads the block + verseNav source to
// prove the runtime-action bridge is wired end-to-end without a browser.
//
// Proves: provider registered for `collection_atlas`; label "Collection Atlas";
// the EIGHT owner/member/visitor commands exist; every command dispatches
// COLLECTION_ATLAS_RUNTIME_ACTION with one of the EIGHT wired atlas actions (no
// fake / unhandled action); role gating disables owner/mod commands for member +
// visitor and open-sources for visitors, while leaving open/share enabled;
// capability gating drops add-source / view-setup when disabled; add-source
// reuses the Resource Core flow; the block listens for
// rora:collection-atlas-action and handles all eight actions; verseNav forwards
// COLLECTION_ATLAS_RUNTIME_ACTION → rora:collection-atlas-action; and the Reader
// + Showcase providers/bridges are unchanged.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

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

// The eight actions the Phase 3 block actually handles in its
// `rora:collection-atlas-action` switch — the provider must never emit anything else.
const WIRED_ACTIONS = new Set([
  "new-entry", "open-atlas", "open-sections", "open-sources", "add-source",
  "manage-sections", "share-atlas", "view-setup",
]);

function build(caps) {
  return atlasProvider.buildCommands({
    recipeKey: "collection_atlas",
    recipeLabel: "Collection Atlas",
    capabilities: caps || {},
  });
}
// Fresh normalized copies each call — filterByRole mutates enabled/status.
function normalized(caps) { return build(caps).map(normalize.normalizeCommand); }
function roleView(role, caps) { return normalize.filterByRole(normalized(caps), role); }
function byId(list) { return Object.fromEntries(list.map((c) => [c.id, c])); }

// ── Registration ─────────────────────────────────────────────────────────────
assert("[registry] provider registered for collection_atlas",
  registry.RECIPE_COMMAND_PROVIDERS.collection_atlas === atlasProvider.buildCommands);
assert("[registry] getRecipeCommandProvider('collection_atlas') resolves the atlas provider",
  registry.getRecipeCommandProvider("collection_atlas") === atlasProvider.buildCommands);
assert("[registry] getRecipeCommandProvider is case-insensitive",
  registry.getRecipeCommandProvider("COLLECTION_ATLAS") === atlasProvider.buildCommands);
assert("[registry] label is 'Collection Atlas'", registry.recipeUserFacingLabel("collection_atlas") === "Collection Atlas");
assert("[registry] RECIPE_LABELS.collection_atlas === 'Collection Atlas'", registry.RECIPE_LABELS.collection_atlas === "Collection Atlas");
assert("[registry] never returns aesthetic_club label", registry.recipeUserFacingLabel("collection_atlas") !== "aesthetic_club");

// ── Command list (full capabilities) ─────────────────────────────────────────
const full = build({});
const fullIds = full.map((c) => c.id);
const expectedIds = [
  "collection-atlas:new-entry", "collection-atlas:open-atlas", "collection-atlas:open-sections",
  "collection-atlas:open-sources", "collection-atlas:add-source", "collection-atlas:manage-sections",
  "collection-atlas:share-atlas", "collection-atlas:view-setup",
];
assert("[commands] all eight commands present", expectedIds.every((id) => fullIds.includes(id)));
assert("[commands] no extra/unknown command ids", fullIds.every((id) => expectedIds.includes(id)) && fullIds.length === 8);

// ── Action payloads — every command dispatches the runtime bridge ────────────
assert("[bridge] every command uses COLLECTION_ATLAS_RUNTIME_ACTION intent",
  full.every((c) => c.intent === "COLLECTION_ATLAS_RUNTIME_ACTION"));
assert("[bridge] every command carries a wired action + recipe + command-panel source",
  full.every((c) => WIRED_ACTIONS.has(c.payload?.action)
    && c.payload?.recipe === "collection_atlas"
    && c.payload?.source === "command-panel"));
const emittedActions = new Set(full.map((c) => c.payload?.action));
assert("[bridge] emitted actions === the eight wired block actions (no fake actions)",
  emittedActions.size === 8 && [...WIRED_ACTIONS].every((a) => emittedActions.has(a)));

// Specific action mappings (lockstep with the block switch).
const fid = byId(full.map(normalize.normalizeCommand));
assert("[bridge] new-entry action", fid["collection-atlas:new-entry"].payload.action === "new-entry");
assert("[bridge] open-atlas action", fid["collection-atlas:open-atlas"].payload.action === "open-atlas");
assert("[bridge] open-sections action", fid["collection-atlas:open-sections"].payload.action === "open-sections");
assert("[bridge] open-sources action", fid["collection-atlas:open-sources"].payload.action === "open-sources");
assert("[bridge] add-source reuses Resource Core via add-source action", fid["collection-atlas:add-source"].payload.action === "add-source");
assert("[bridge] manage-sections action", fid["collection-atlas:manage-sections"].payload.action === "manage-sections");
assert("[bridge] share-atlas action", fid["collection-atlas:share-atlas"].payload.action === "share-atlas");
assert("[bridge] view-setup action", fid["collection-atlas:view-setup"].payload.action === "view-setup");

// The provider must NOT re-implement global Resource Core management commands
// (open-library / add-link / add-text / upload / import-pack) — those stay in
// resourceCommands.js. It only bridges into the block's own source-cabinet view.
assert("[reuse] provider does not duplicate global resource-management command ids",
  full.every((c) => !["resources:open-library", "resources:add", "resources:add-link",
    "resources:add-text", "resources:upload-public-file", "resources:import-pack"].includes(c.id)));
assert("[reuse] provider never uses the global OPEN_COMMAND_PANEL resource intent directly",
  full.every((c) => c.intent !== "OPEN_COMMAND_PANEL"));

// ── Role gating ──────────────────────────────────────────────────────────────
const owner   = byId(roleView("owner"));
const member  = byId(roleView("member"));
const visitor = byId(roleView("visitor"));

assert("[role] owner: new-entry enabled", owner["collection-atlas:new-entry"].enabled === true);
assert("[role] owner: add-source enabled", owner["collection-atlas:add-source"].enabled === true);
assert("[role] owner: manage-sections enabled", owner["collection-atlas:manage-sections"].enabled === true);
assert("[role] owner: view-setup enabled", owner["collection-atlas:view-setup"].enabled === true);
assert("[role] owner: open-sources enabled", owner["collection-atlas:open-sources"].enabled === true);

assert("[role] member: new-entry disabled (owner only)", member["collection-atlas:new-entry"].enabled === false);
assert("[role] member: add-source disabled (mod only)", member["collection-atlas:add-source"].enabled === false);
assert("[role] member: manage-sections disabled (owner only)", member["collection-atlas:manage-sections"].enabled === false);
assert("[role] member: view-setup disabled (owner only)", member["collection-atlas:view-setup"].enabled === false);
assert("[role] member: open-sources enabled (member+)", member["collection-atlas:open-sources"].enabled === true);
assert("[role] member: open-atlas enabled", member["collection-atlas:open-atlas"].enabled === true);
assert("[role] member: open-sections enabled", member["collection-atlas:open-sections"].enabled === true);
assert("[role] member: share-atlas enabled", member["collection-atlas:share-atlas"].enabled === true);

// PHASE 1 (Command Panel V2) — CORRECTED, and to a STRONGER property. These
// asserted "disabled for visitor". A row a visitor could not run is now removed
// rather than dimmed: the panel educates INSIDERS, and publishing the Verse's
// operational surface to an outsider is not education.
assert("[role] visitor: new-entry ABSENT", visitor["collection-atlas:new-entry"] === undefined);
assert("[role] visitor: add-source ABSENT", visitor["collection-atlas:add-source"] === undefined);
assert("[role] visitor: manage-sections ABSENT", visitor["collection-atlas:manage-sections"] === undefined);
assert("[role] visitor: view-setup ABSENT", visitor["collection-atlas:view-setup"] === undefined);
assert("[role] visitor: open-sources ABSENT (member+)", visitor["collection-atlas:open-sources"] === undefined);
assert("[role] visitor: open/share commands enabled",
  visitor["collection-atlas:open-atlas"].enabled === true
  && visitor["collection-atlas:open-sections"].enabled === true
  && visitor["collection-atlas:share-atlas"].enabled === true);

// ── Capability gating ────────────────────────────────────────────────────────
assert("[caps] resources:false drops add-source", build({ resources: false }).every((c) => c.id !== "collection-atlas:add-source"));
assert("[caps] resources:false keeps open-sources (browse stays)", build({ resources: false }).some((c) => c.id === "collection-atlas:open-sources"));
assert("[caps] setup:false drops view-setup", build({ setup: false }).every((c) => c.id !== "collection-atlas:view-setup"));

// ── Runtime-action bridge source proof (no browser) ──────────────────────────
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const blockSrc = fs.readFileSync(path.join(repoRoot, "rora-frontend/src/blocks/features/collectionAtlasBlock.jsx"), "utf8");
const navSrc   = fs.readFileSync(path.join(repoRoot, "rora-frontend/src/verseNav.jsx"), "utf8");

assert("[block] listens for rora:collection-atlas-action", blockSrc.includes('window.addEventListener("rora:collection-atlas-action"'));
assert("[block] handles all eight wired actions",
  [...WIRED_ACTIONS].every((a) => blockSrc.includes(`case "${a}":`)));
assert("[block] add-source reuses the Command Panel Resources create flow",
  blockSrc.includes("const openAddSource") && blockSrc.includes('resourceAction: "create"')
  && /case "add-source":\s*openAddSource\(\)/.test(blockSrc));
// PHASE 0 CORRECTION. The bridge no longer builds a bare `new CustomEvent(...)`
// inline: it goes through `dispatchRuntimeWindowAction`, which attaches an
// acknowledgement slot and lets the caller learn whether a MOUNTED listener
// actually took the action. The event name and the behaviour are unchanged; the
// old assertion matched the construction, not the contract, so a strict
// improvement read as a broken runtime — the same failure mode the Phase 0a
// report diagnosed for Showcase (§G1). It now asserts the event name AND that
// the arm reports an unmounted runtime instead of swallowing the command.
assert("[nav] forwards COLLECTION_ATLAS_RUNTIME_ACTION → rora:collection-atlas-action",
  navSrc.includes('case "COLLECTION_ATLAS_RUNTIME_ACTION"')
  && navSrc.includes('dispatchRuntimeWindowAction("rora:collection-atlas-action"'));
assert("[nav] an unmounted atlas is reported, not swallowed",
  navSrc.includes("COMMAND_REASON.RUNTIME_NOT_MOUNTED"));

// ── focusPostId hardening (regression guards, mirrors Reader/Showcase) ────────
assert("[nav] focus guard excludes collection_atlas from generic OPEN_POST_FOCUS",
  navSrc.includes('focusRecipeKey === "collection_atlas"'));
assert("[block] captures focusPostId at mount (survives URL cleanup)",
  blockSrc.includes("initialFocusRef") && /const fp = initialFocusRef\.current/.test(blockSrc));

// ── Setup completion is idempotent + honest (source proof) ───────────────────
assert("[setup] block emits COMPLETE_SETUP_TASK through the existing intent",
  blockSrc.includes('type: "COMPLETE_SETUP_TASK"'));
assert("[setup] data-backed completion is de-duped via a persisted-set guard",
  blockSrc.includes("persistedSetupRef") && /persistedSetupRef\.current\.add\(key\)/.test(blockSrc));
assert("[setup] import-starter-kit is data-backed by real pack-import provenance (no fake completion)",
  blockSrc.includes('source_pack_slug === "collection-atlas-starter-kit"')
  && /d\["import-starter-kit"\]\s*=\s*true/.test(blockSrc));

// ── Reader + Showcase providers/bridges unchanged ────────────────────────────
assert("[reader] registry still maps reader → reader provider",
  registry.RECIPE_COMMAND_PROVIDERS.reader === readerProvider.buildCommands);
assert("[showcase] registry still maps showcase_wall → showcase provider",
  registry.RECIPE_COMMAND_PROVIDERS.showcase_wall === showcaseProvider.buildCommands);
assert("[reader] still uses READER_RUNTIME_ACTION (not the atlas intent)",
  readerProvider.buildCommands({ recipeKey: "reader", capabilities: {} }).some((c) => c.intent === "READER_RUNTIME_ACTION")
  && readerProvider.buildCommands({ recipeKey: "reader", capabilities: {} }).every((c) => c.intent !== "COLLECTION_ATLAS_RUNTIME_ACTION"));
assert("[showcase] still uses SHOWCASE_RUNTIME_ACTION (not the atlas intent)",
  showcaseProvider.buildCommands({ recipeKey: "showcase_wall", capabilities: {} }).some((c) => c.intent === "SHOWCASE_RUNTIME_ACTION")
  && showcaseProvider.buildCommands({ recipeKey: "showcase_wall", capabilities: {} }).every((c) => c.intent !== "COLLECTION_ATLAS_RUNTIME_ACTION"));
assert("[nav] Reader + Showcase runtime bridges remain present",
  navSrc.includes('case "READER_RUNTIME_ACTION"') && navSrc.includes('case "SHOWCASE_RUNTIME_ACTION"')
  && navSrc.includes("dispatchRecipeRuntimeAction")
  && navSrc.includes('dispatchRuntimeWindowAction("rora:showcase-action"'));

// ─── Summary ────────────────────────────────────────────────────────────────
const total = passed + failed;
if (failures.length) console.log(failures.join("\n"));
console.log(`Collection Atlas command provider (Phase 4) contract — ${passed}/${total} passed`);
if (failed > 0) process.exit(1);
