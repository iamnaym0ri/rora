// Showcase Wall Recipe Phase 4 — command provider contract (backend-run, PURE).
// ----------------------------------------------------------------------------
// Drives the FRONTEND Showcase command provider + recipe registry + the shared
// role filter directly from node (every module on the path is pure JS — it
// imports only commandTypes/commandGroups, no React/DOM), the same way
// showcaseWorkAdapterContract imports the pure adapter. It also reads the block
// + verseNav source to prove the runtime-action bridge is wired end-to-end
// without a browser.
//
// Proves: provider registered for `showcase_wall`; label "Showcase Wall"; the
// seven owner/visitor commands exist; every command dispatches
// SHOWCASE_RUNTIME_ACTION with one of the SEVEN wired wall actions (no fake /
// unhandled action); role gating disables owner/mod commands for member +
// visitor while leaving open/share enabled; capability gating drops
// add-material / view-setup when disabled; add-material reuses the Resource Core
// flow; the block listens for rora:showcase-action and handles all seven
// actions; verseNav forwards SHOWCASE_RUNTIME_ACTION → rora:showcase-action; and
// the Reader provider is unchanged.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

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

// The seven actions the Phase 3 block actually handles in its
// `rora:showcase-action` switch — the provider must never emit anything else.
const WIRED_ACTIONS = new Set([
  "new-work", "open-works", "open-sets", "open-materials", "add-material", "share-wall", "view-setup",
]);

function build(caps) {
  return showcaseProvider.buildCommands({
    recipeKey: "showcase_wall",
    recipeLabel: "Showcase Wall",
    capabilities: caps || {},
  });
}
// Fresh normalized copies each call — filterByRole mutates enabled/status.
function normalized(caps) { return build(caps).map(normalize.normalizeCommand); }
function roleView(role, caps) { return normalize.filterByRole(normalized(caps), role); }
function byId(list) { return Object.fromEntries(list.map((c) => [c.id, c])); }

// ── Registration ─────────────────────────────────────────────────────────────
assert("[registry] provider registered for showcase_wall",
  registry.RECIPE_COMMAND_PROVIDERS.showcase_wall === showcaseProvider.buildCommands);
assert("[registry] getRecipeCommandProvider('showcase_wall') resolves the showcase provider",
  registry.getRecipeCommandProvider("showcase_wall") === showcaseProvider.buildCommands);
assert("[registry] getRecipeCommandProvider is case-insensitive",
  registry.getRecipeCommandProvider("SHOWCASE_WALL") === showcaseProvider.buildCommands);
assert("[registry] label is 'Showcase Wall'", registry.recipeUserFacingLabel("showcase_wall") === "Showcase Wall");
assert("[registry] RECIPE_LABELS.showcase_wall === 'Showcase Wall'", registry.RECIPE_LABELS.showcase_wall === "Showcase Wall");
assert("[registry] never returns aesthetic_club label", registry.recipeUserFacingLabel("showcase_wall") !== "aesthetic_club");

// ── Command list (full capabilities) ─────────────────────────────────────────
const full = build({});
const fullIds = full.map((c) => c.id);
const expectedIds = [
  "showcase:new-work", "showcase:open-works", "showcase:open-sets", "showcase:open-materials",
  "showcase:add-material", "showcase:share-wall", "showcase:view-setup",
];
assert("[commands] all seven commands present", expectedIds.every((id) => fullIds.includes(id)));
assert("[commands] no extra/unknown command ids", fullIds.every((id) => expectedIds.includes(id)) && fullIds.length === 7);

// ── Action payloads — every command dispatches the runtime bridge ────────────
assert("[bridge] every command uses SHOWCASE_RUNTIME_ACTION intent",
  full.every((c) => c.intent === "SHOWCASE_RUNTIME_ACTION"));
assert("[bridge] every command carries a wired action + recipe + command-panel source",
  full.every((c) => WIRED_ACTIONS.has(c.payload?.action)
    && c.payload?.recipe === "showcase_wall"
    && c.payload?.source === "command-panel"));
const emittedActions = new Set(full.map((c) => c.payload?.action));
assert("[bridge] emitted actions === the seven wired block actions (no fake actions)",
  emittedActions.size === 7 && [...WIRED_ACTIONS].every((a) => emittedActions.has(a)));

// Specific action mappings (lockstep with the block switch).
const fid = byId(full.map(normalize.normalizeCommand));
assert("[bridge] new-work → composer action", fid["showcase:new-work"].payload.action === "new-work");
assert("[bridge] open-works action", fid["showcase:open-works"].payload.action === "open-works");
assert("[bridge] open-sets action", fid["showcase:open-sets"].payload.action === "open-sets");
assert("[bridge] open-materials action", fid["showcase:open-materials"].payload.action === "open-materials");
assert("[bridge] add-material reuses Resource Core via add-material action", fid["showcase:add-material"].payload.action === "add-material");
assert("[bridge] share-wall action", fid["showcase:share-wall"].payload.action === "share-wall");
assert("[bridge] view-setup action", fid["showcase:view-setup"].payload.action === "view-setup");

// ── Role gating ──────────────────────────────────────────────────────────────
const owner   = byId(roleView("owner"));
const member  = byId(roleView("member"));
const visitor = byId(roleView("visitor"));

assert("[role] owner: new-work enabled", owner["showcase:new-work"].enabled === true);
assert("[role] owner: add-material enabled", owner["showcase:add-material"].enabled === true);
assert("[role] owner: view-setup enabled", owner["showcase:view-setup"].enabled === true);

assert("[role] member: new-work disabled (owner only)", member["showcase:new-work"].enabled === false);
assert("[role] member: add-material disabled (mod only)", member["showcase:add-material"].enabled === false);
assert("[role] member: view-setup disabled (owner only)", member["showcase:view-setup"].enabled === false);
assert("[role] member: open-works enabled", member["showcase:open-works"].enabled === true);
assert("[role] member: open-sets enabled", member["showcase:open-sets"].enabled === true);
assert("[role] member: open-materials enabled", member["showcase:open-materials"].enabled === true);
assert("[role] member: share-wall enabled", member["showcase:share-wall"].enabled === true);

// PHASE 1 (Command Panel V2) — CORRECTED, and to a STRONGER property. These
// asserted "disabled for visitor". A row a visitor could not run is now removed
// rather than dimmed: the panel educates INSIDERS, and publishing the Verse's
// operational surface to an outsider is not education. The lanes and share rows
// below are ungated and stay enabled, so the visitor's transparent surface is
// unchanged.
assert("[role] visitor: new-work ABSENT", visitor["showcase:new-work"] === undefined);
assert("[role] visitor: add-material ABSENT", visitor["showcase:add-material"] === undefined);
assert("[role] visitor: view-setup ABSENT", visitor["showcase:view-setup"] === undefined);
assert("[role] visitor: open/share commands enabled",
  visitor["showcase:open-works"].enabled === true
  && visitor["showcase:open-sets"].enabled === true
  && visitor["showcase:open-materials"].enabled === true
  && visitor["showcase:share-wall"].enabled === true);

// ── Capability gating ────────────────────────────────────────────────────────
assert("[caps] resources:false drops add-material", build({ resources: false }).every((c) => c.id !== "showcase:add-material"));
assert("[caps] resources:false keeps open-materials (browse stays)", build({ resources: false }).some((c) => c.id === "showcase:open-materials"));
assert("[caps] setup:false drops view-setup", build({ setup: false }).every((c) => c.id !== "showcase:view-setup"));

// ── Runtime-action bridge source proof (no browser) ──────────────────────────
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const blockSrc = fs.readFileSync(path.join(repoRoot, "rora-frontend/src/blocks/features/showcaseWallBlock.jsx"), "utf8");
const navSrc   = fs.readFileSync(path.join(repoRoot, "rora-frontend/src/verseNav.jsx"), "utf8");

assert("[block] listens for rora:showcase-action", blockSrc.includes('window.addEventListener("rora:showcase-action"'));
assert("[block] handles all seven wired actions",
  [...WIRED_ACTIONS].every((a) => blockSrc.includes(`case "${a}":`)));
assert("[block] add-material reuses the Command Panel Resources create flow",
  blockSrc.includes("const openAddMaterial") && blockSrc.includes('resourceAction: "create"')
  && /case "add-material":\s*openAddMaterial/.test(blockSrc));
// PHASE 0 CORRECTION. The bridge no longer builds a bare `new CustomEvent(...)`
// inline: it goes through `dispatchRuntimeWindowAction`, which attaches an
// acknowledgement slot and lets the caller learn whether a MOUNTED listener
// actually took the action. The event name and the behaviour are unchanged; the
// old assertion matched the construction, not the contract, so a strict
// improvement read as a broken runtime — the same failure mode the Phase 0a
// report diagnosed for Showcase (§G1). It now asserts the event name AND that
// the arm reports an unmounted runtime instead of swallowing the command.
assert("[nav] forwards SHOWCASE_RUNTIME_ACTION → rora:showcase-action",
  navSrc.includes('case "SHOWCASE_RUNTIME_ACTION"')
  && navSrc.includes('dispatchRuntimeWindowAction("rora:showcase-action"'));
assert("[nav] an unmounted wall is reported, not swallowed",
  navSrc.includes("COMMAND_REASON.RUNTIME_NOT_MOUNTED"));

// ── Phase 5 focusPostId hardening (regression guards for two live bugs) ──────
// BUG-1: verseNav's global focusPostId handler dispatched the generic aesthetic
// OPEN_POST_FOCUS block for every recipe EXCEPT reader — so a shared Showcase
// work URL replaced the gallery surface with a feed card instead of the
// Showcase Work View. The guard must exclude showcase_wall too.
assert("[nav] focus guard excludes showcase_wall from generic OPEN_POST_FOCUS",
  /focusRecipeKey === "reader" \|\| focusRecipeKey === "showcase_wall"/.test(navSrc));
// BUG-2: the verse runtime fires navigate(".", { replace:true }) on entry, which
// drops ?focusPostId before a works-gated effect can read window.location.search
// — so the shared work never opened.
//
// RULE TRANSITION (Showcase logical closure): the block used to work around this
// with a transient `initialFocusRef` that consumed the parameter and deleted it,
// which is exactly why reload/Back/deep-link state was not durable (SW-R12). The
// coordinate now lives in the URL and is owned by the runtime hook, which reads
// the search string ONCE at mount (surviving the same cleanup) and canonicalizes
// it. `focusPostId` is still ACCEPTED so links already in circulation keep
// opening the right work; it is simply never written back.
const runtimeHookSrc = fs.readFileSync(
  path.join(repoRoot, "rora-frontend/src/blocks/features/showcase/useShowcaseRuntime.js"), "utf8");
const runtimeModelSrc = fs.readFileSync(
  path.join(repoRoot, "rora-frontend/src/blocks/features/showcase/showcaseRuntimeModel.js"), "utf8");
assert("[runtime] captures the entry URL once at mount (survives URL cleanup)",
  /useMemo\(\s*\(\)\s*=>\s*parseShowcaseUrl\(/.test(runtimeHookSrc)
  && runtimeHookSrc.includes("window.location.search"));
assert("[runtime] still accepts the legacy focusPostId share coordinate",
  /params\.get\("work"\)\s*\|\|\s*params\.get\("focusPostId"\)/.test(runtimeModelSrc));
assert("[runtime] never writes focusPostId back into the URL",
  runtimeModelSrc.includes('url.searchParams.delete("focusPostId")'));
assert("[runtime] stamps its own history so the Verse Back-seal lets it through",
  runtimeModelSrc.includes("SHOWCASE_HISTORY_STATE_KEY")
  && navSrc.includes("SHOWCASE_HISTORY_STATE_KEY"));

// ── Reader provider unchanged ────────────────────────────────────────────────
assert("[reader] registry still maps reader → reader provider",
  registry.RECIPE_COMMAND_PROVIDERS.reader === readerProvider.buildCommands);
assert("[reader] label still 'Reader'", registry.recipeUserFacingLabel("reader") === "Reader");
const readerCmds = readerProvider.buildCommands({ recipeKey: "reader", recipeLabel: "Reader", capabilities: {} });
const readerIds = readerCmds.map((c) => c.id);
assert("[reader] still emits its known commands (new-work + references + share)",
  readerIds.includes("reader:new-work") && readerIds.includes("reader:open-references") && readerIds.includes("reader:share-archive"));
assert("[reader] still uses READER_RUNTIME_ACTION (not the showcase intent)",
  readerCmds.some((c) => c.intent === "READER_RUNTIME_ACTION")
  && readerCmds.every((c) => c.intent !== "SHOWCASE_RUNTIME_ACTION"));

// ─── Summary ────────────────────────────────────────────────────────────────
const total = passed + failed;
if (failures.length) console.log(failures.join("\n"));
console.log(`Showcase Wall command provider (Phase 4) contract — ${passed}/${total} passed`);
if (failed > 0) process.exit(1);
