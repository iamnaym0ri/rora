#!/usr/bin/env node
// Reader Recipe — command provider contract (backend-run, PURE).
// ----------------------------------------------------------------------------
// Showcase, Collection Atlas and Discovery Loop each have one of these. Reader
// did not: its rows were asserted only incidentally by readerCanonicalRuntime /
// readerCatalogCompiler, and by the "reader provider unchanged" tail-checks the
// other three contracts run. So Reader's ELEVEN commands were the only active
// recipe inventory nothing owned. Phase 0a closes that gap in the peers' shape.
//
// Drives the FRONTEND Reader command provider + recipe registry + the shared
// role filter directly from node (every module on the path is pure JS — it
// imports only commandTypes/commandGroups/channelHubDesignAuthority, no
// React/DOM), the same way showcaseCommandsContract does. It also reads the
// runtime + verseNav source to prove the runtime-action bridge is wired end to
// end without a browser.
//
// Proves: provider registered for `reader`; label "Reader"; the eleven commands
// exist; every archive command dispatches READER_RUNTIME_ACTION with one of the
// EIGHT actions the Reader Runtime Model actually registers (no fake / unhandled
// action); the three generic commands fire their own real intents; role gating
// disables owner/mod commands for member + visitor while leaving open/share
// enabled; capability gating drops add-reference / view-setup / stats / design
// when disabled; the legacy design row withdraws exactly when an exact Design
// Studio descriptor is present; the runtime registers all eight actions; verseNav
// forwards READER_RUNTIME_ACTION through dispatchRecipeRuntimeAction; and the
// Showcase provider is unchanged.
//
// NOTE ON THE PATTERN. The three peer contracts assert runtime wiring by
// substring-matching a HARDCODED block path. That is why showcaseCommandsContract
// is currently red: its listener moved from `showcaseWallBlock.jsx` to
// `showcase/ShowcaseHost.jsx` and the assertion still reads the old file, so a
// relocation with no behaviour change reads as a regression. This contract keeps
// the peers' idiom but asserts the anchor file resolves FIRST, so the failure
// says "the runtime host moved" instead of "the runtime is broken."

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const readerProvider   = await import("../../rora-frontend/src/commands/providers/readerCommands.js");
const showcaseProvider = await import("../../rora-frontend/src/commands/providers/showcaseCommands.js");
const registry         = await import("../../rora-frontend/src/commands/providers/recipeProviderRegistry.js");
const normalize        = await import("../../rora-frontend/src/commands/commandNormalize.js");
const designAuthority  = await import("../../rora-frontend/src/main/utils/channelHubDesignAuthority.js");

let passed = 0;
let failed = 0;
const failures = [];
function assert(label, value) {
  if (value) { passed += 1; return; }
  failed += 1;
  failures.push(`✗ ${label}`);
}

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

// The eight actions `useReaderRuntime` registers through
// registerRecipeRuntimeActions — the provider must never emit anything else,
// because an unregistered action dispatches, misses, and only toasts.
const WIRED_ACTIONS = new Set([
  "new-work", "open-references", "add-reference", "open-curator",
  "edit-profile", "edit-curator", "share-archive", "view-setup",
]);

const ALL_IDS = [
  "reader:new-work", "reader:open-references", "reader:add-reference",
  "reader:open-curator", "reader:edit-profile", "reader:edit-curator",
  "reader:view-setup", "reader:share-archive", "reader:design",
  "reader:stats", "reader:report-archive",
];

function build(caps, extra = {}) {
  return readerProvider.buildCommands({
    recipeKey: "reader",
    recipeLabel: "Reader",
    capabilities: caps || {},
    ...extra,
  });
}
// Fresh normalized copies each call — filterByRole mutates enabled/status.
function normalized(caps, extra) { return build(caps, extra).map(normalize.normalizeCommand); }
function roleView(role, caps, extra) { return normalize.filterByRole(normalized(caps, extra), role); }
function byId(list) { return Object.fromEntries(list.map((c) => [c.id, c])); }

// ── Registration ─────────────────────────────────────────────────────────────
assert("[registry] provider registered for reader",
  registry.RECIPE_COMMAND_PROVIDERS.reader === readerProvider.buildCommands);
assert("[registry] getRecipeCommandProvider('reader') resolves the reader provider",
  registry.getRecipeCommandProvider("reader") === readerProvider.buildCommands);
assert("[registry] user-facing label is 'Reader'", registry.recipeUserFacingLabel("reader") === "Reader");

// ── Inventory ────────────────────────────────────────────────────────────────
const all = build({});
const ids = all.map((c) => c.id);
assert("[inventory] emits exactly eleven commands with full capabilities", all.length === 11);
for (const id of ALL_IDS) assert(`[inventory] emits ${id}`, ids.includes(id));
assert("[inventory] every id is unique", new Set(ids).size === ids.length);
assert("[inventory] every command declares a telemetry key",
  all.every((c) => typeof c.telemetryKey === "string" && c.telemetryKey.startsWith("command.reader.")));
assert("[inventory] every command declares a group", all.every((c) => typeof c.group === "string" && c.group.length > 0));

// ── Runtime-action bridge ────────────────────────────────────────────────────
const runtimeCmds = all.filter((c) => c.intent === "READER_RUNTIME_ACTION");
assert("[bridge] eight commands ride READER_RUNTIME_ACTION", runtimeCmds.length === 8);
assert("[bridge] every runtime command names a WIRED action",
  runtimeCmds.every((c) => WIRED_ACTIONS.has(c.payload?.action)));
assert("[bridge] every WIRED action has a command",
  [...WIRED_ACTIONS].every((a) => runtimeCmds.some((c) => c.payload?.action === a)));
assert("[bridge] every runtime payload stamps recipe 'reader'",
  runtimeCmds.every((c) => c.payload?.recipe === "reader"));

// The three generic rows fire their own real intents rather than the bridge.
const map = byId(all);
assert("[bridge] design fires OPEN_DESIGN_CUSTOMIZE_SHEET", map["reader:design"].intent === "OPEN_DESIGN_CUSTOMIZE_SHEET");
assert("[bridge] stats fires OPEN_VERSE_STATS_SHEET", map["reader:stats"].intent === "OPEN_VERSE_STATS_SHEET");
assert("[bridge] report fires OPEN_REPORT_TARGET_SHEET", map["reader:report-archive"].intent === "OPEN_REPORT_TARGET_SHEET");
assert("[bridge] reader never emits the showcase or atlas intent",
  all.every((c) => c.intent !== "SHOWCASE_RUNTIME_ACTION" && c.intent !== "COLLECTION_ATLAS_RUNTIME_ACTION"));

// ── Role gating ──────────────────────────────────────────────────────────────
const ownerView   = byId(roleView("owner", {}));
const modView     = byId(roleView("mod", {}));
const memberView  = byId(roleView("member", {}));
const visitorView = byId(roleView("visitor", {}));

const OWNER_ONLY = ["reader:new-work", "reader:edit-profile", "reader:edit-curator", "reader:view-setup", "reader:design"];
const MOD_PLUS   = ["reader:add-reference", "reader:stats"];
const EVERYONE   = ["reader:open-references", "reader:open-curator", "reader:share-archive", "reader:report-archive"];

for (const id of OWNER_ONLY) {
  assert(`[roles] ${id} enabled for owner`, ownerView[id]?.enabled === true);
  assert(`[roles] ${id} disabled for mod`, modView[id]?.enabled === false);
  assert(`[roles] ${id} disabled for member`, memberView[id]?.enabled === false);
  // PHASE 1 (Command Panel V2) — CORRECTED, and to a STRONGER property. This
  // asserted "disabled for visitor"; the tiering rule now removes an owner-only
  // row for someone outside the Verse entirely, because a dimmed control
  // educates a member and merely publishes the operational surface to a visitor.
  assert(`[roles] ${id} ABSENT for visitor (not merely disabled)`, visitorView[id] === undefined);
  assert(`[roles] ${id} stays VISIBLE when disabled (educates rather than hides)`, !!memberView[id]);
}
for (const id of MOD_PLUS) {
  assert(`[roles] ${id} enabled for owner`, ownerView[id]?.enabled === true);
  assert(`[roles] ${id} enabled for mod`, modView[id]?.enabled === true);
  assert(`[roles] ${id} disabled for member`, memberView[id]?.enabled === false);
}
for (const id of EVERYONE) {
  assert(`[roles] ${id} enabled for member`, memberView[id]?.enabled === true);
  assert(`[roles] ${id} enabled for visitor`, visitorView[id]?.enabled === true);
}
assert("[roles] a disabled owner row carries a reason", memberView["reader:new-work"]?.disabledReason === "Owner only.");

// ── Capability gating ────────────────────────────────────────────────────────
assert("[caps] resources:false drops add-reference",
  !build({ resources: false }).some((c) => c.id === "reader:add-reference"));
assert("[caps] setup:false drops view-setup",
  !build({ setup: false }).some((c) => c.id === "reader:view-setup"));
assert("[caps] stats:false drops stats",
  !build({ stats: false }).some((c) => c.id === "reader:stats"));
assert("[caps] design:false drops design",
  !build({ design: false }).some((c) => c.id === "reader:design"));
assert("[caps] disabling all four leaves the seven always-on rows",
  build({ resources: false, setup: false, stats: false, design: false }).length === 7);
assert("[caps] no capability flag can drop the report row",
  build({ resources: false, setup: false, stats: false, design: false, moderation: false })
    .some((c) => c.id === "reader:report-archive"));

// ── Legacy design withdrawal ─────────────────────────────────────────────────
// The legacy sheet is withdrawn exactly when an exact Studio descriptor exists,
// so the archive is never offered two design surfaces at once and never loses
// one before its replacement is there.
// Built from the frontend's own binding registry, because the authority accepts
// only a descriptor whose binding matches a registered one byte for byte. An
// approximated descriptor fails the check silently and would make this assertion
// pass for the wrong reason.
const readerBinding = designAuthority.designStudioBindingForRecipe("reader");
const boundDescriptor = {
  status: "available",
  owner: "design_studio",
  intent: { type: "OPEN_DESIGN_STUDIO", verseId: 4242 },
  binding: { ...readerBinding },
};
assert("[design] the frontend registry knows a Reader binding", !!readerBinding);
assert("[design] the fixture descriptor is exact by the real authority",
  designAuthority.isExactDesignStudioDescriptor(boundDescriptor, 4242));
const bound = build({}, { verseId: 4242, recipeState: { design_studio: boundDescriptor } });
assert("[design] legacy design row withdraws when an exact descriptor is present",
  !bound.some((c) => c.id === "reader:design"));
assert("[design] withdrawal removes exactly one row", bound.length === 10);
assert("[design] legacy design row survives for an unbound archive",
  build({}, { verseId: 4242, recipeState: { design_studio: null } }).some((c) => c.id === "reader:design"));

// ── Runtime + nav wiring (source-level) ──────────────────────────────────────
const RUNTIME_PATH = "rora-frontend/src/blocks/features/reader/useReaderRuntime.js";
const NAV_PATH     = "rora-frontend/src/verseNav.jsx";
const runtimeFile  = path.join(repoRoot, RUNTIME_PATH);
const navFile      = path.join(repoRoot, NAV_PATH);

assert(`[runtime] anchor file exists at ${RUNTIME_PATH}`, fs.existsSync(runtimeFile));
assert(`[nav] anchor file exists at ${NAV_PATH}`, fs.existsSync(navFile));

if (fs.existsSync(runtimeFile) && fs.existsSync(navFile)) {
  const runtimeSrc = fs.readFileSync(runtimeFile, "utf8");
  const navSrc     = fs.readFileSync(navFile, "utf8");

  assert("[runtime] registers through registerRecipeRuntimeActions for recipeKey 'reader'",
    runtimeSrc.includes("registerRecipeRuntimeActions({") && /recipeKey:\s*"reader"/.test(runtimeSrc));
  assert("[runtime] registers all eight wired actions",
    [...WIRED_ACTIONS].every((a) => new RegExp(`"${a}":`).test(runtimeSrc)));
  assert("[runtime] registration is keyed by verseId AND generation",
    /verseId,/.test(runtimeSrc) && /generation,/.test(runtimeSrc));

  assert("[nav] forwards READER_RUNTIME_ACTION through dispatchRecipeRuntimeAction",
    navSrc.includes('case "READER_RUNTIME_ACTION"') && navSrc.includes("dispatchRecipeRuntimeAction"));
  // PHASE 0 CORRECTION. The arm's own `toast.error` is gone; the unmounted case
  // now returns a typed `unavailable` result that the panel's single reporter
  // renders. Two notices for one command was the alternative, and the property
  // being certified — the user is told — is unchanged.
  assert("[nav] tells the user when the Reader runtime is not mounted",
    /if \(!result\.handled\) \{[\s\S]{0,400}COMMAND_REASON\.RUNTIME_NOT_MOUNTED/.test(navSrc));
}

// ── Peer provider unchanged ──────────────────────────────────────────────────
assert("[showcase] registry still maps showcase_wall → showcase provider",
  registry.RECIPE_COMMAND_PROVIDERS.showcase_wall === showcaseProvider.buildCommands);
assert("[showcase] still uses SHOWCASE_RUNTIME_ACTION (not the reader intent)",
  showcaseProvider.buildCommands({ recipeKey: "showcase_wall", capabilities: {} })
    .every((c) => c.intent !== "READER_RUNTIME_ACTION"));

// ─── Summary ────────────────────────────────────────────────────────────────
const total = passed + failed;
if (failures.length) console.log(failures.join("\n"));
console.log(`Reader command provider contract — ${passed}/${total} passed`);
if (failed > 0) process.exit(1);
