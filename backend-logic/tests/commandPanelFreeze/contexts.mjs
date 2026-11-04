// Command Panel V2 — Phase 0a. Certification-matrix fixture generator.
// ---------------------------------------------------------------------------
// Produces CONTEXTS, not assertions. Phase 0 and later phases write their own
// assertions against these. Every axis is derived from the real vocabulary that
// owns it — layout catalogs, the lifecycle status module, the Design Studio
// binding lifecycle, and the normalizer's own role table — so an axis cannot
// drift from the product without this generator changing with it.
//
// Offline: no database, no network, no model calls.

import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { summarizeSetup } from "../../verseArch/recipes/setupSummary.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../..");
const require = createRequire(import.meta.url);

const FRONTEND = (p) => resolve(REPO_ROOT, "rora-frontend/src", p);
// import() takes a URL: a bare absolute path is refused on Windows ("protocol 'c:'").
const importPath = (p) => import(pathToFileURL(p).href);

// ── Axis 1: recipe × layout ─────────────────────────────────────────────────
// Nine valid pairs, not 3 recipes × 9 layout ids. Derived from the three layout
// catalogs so adding a fourth layout to any recipe changes the matrix here.
const designAuthority = await importPath(FRONTEND("main/utils/channelHubDesignAuthority.js"));
const chLayouts   = await importPath(FRONTEND("blocks/features/channel-hub/presentation/channelHubLayoutCatalog.js"));
const rdLayouts   = await importPath(FRONTEND("blocks/features/reader/presentation/readerLayoutCatalog.js"));
const swLayouts   = await importPath(FRONTEND("blocks/features/showcase/presentation/showcaseLayoutCatalog.js"));

export const RECIPE_LAYOUT_PAIRS = Object.freeze([
  ...chLayouts.CHANNEL_HUB_LAYOUT_CATALOG.map((l) => ({ recipeKey: "channel_hub",   layoutId: l.id, canonical: l.id === chLayouts.CHANNEL_HUB_CANONICAL_LAYOUT })),
  ...rdLayouts.READER_LAYOUT_CATALOG.map((l)      => ({ recipeKey: "reader",        layoutId: l.id, canonical: l.id === rdLayouts.READER_CANONICAL_LAYOUT })),
  ...swLayouts.SHOWCASE_LAYOUT_CATALOG.map((l)    => ({ recipeKey: "showcase_wall", layoutId: l.id, canonical: l.id === swLayouts.SHOWCASE_CANONICAL_LAYOUT })),
]);

// ── Axis 2: role inputs ─────────────────────────────────────────────────────
// The SAME fourteen inputs Phase 0a froze, deliberately unchanged so the role
// axis stays comparable across the phase boundary. What changed underneath is
// what they RESOLVE to: Phase 0a derived them from `commandNormalize.ROLE_RANK`,
// an eleven-key rank table that ranked `admin` as owner-equivalent and five
// spellings of the co-host idea as moderator-equivalent. Phase 1 replaced that
// table with `verseAuthority`, so the axis is now derived from the canonical
// roles plus the withdrawn spellings that table used to rank — which is the same
// fourteen keys, and the freeze diff is in the STATES, where it belongs.
const authority = await importPath(FRONTEND("commands/verseAuthority.js"));

export const ROLE_INPUTS = Object.freeze([
  { key: "owner",     value: "owner",     kind: "canonical", rank: null },
  { key: "admin",     value: "admin",     kind: "withdrawn", rank: null },
  { key: "cohost",    value: "cohost",    kind: "withdrawn", rank: null },
  { key: "co_host",   value: "co_host",   kind: "withdrawn", rank: null },
  { key: "co-host",   value: "co-host",   kind: "withdrawn", rank: null },
  { key: "host",      value: "host",      kind: "withdrawn", rank: null },
  { key: "steward",   value: "steward",   kind: "withdrawn", rank: null },
  { key: "mod",       value: "mod",       kind: "canonical", rank: null },
  { key: "moderator", value: "moderator", kind: "alias",     rank: null },
  { key: "member",    value: "member",    kind: "canonical", rank: null },
  { key: "guest",     value: "guest",     kind: "alias",     rank: null },
  { key: "visitor",   value: "visitor",   kind: "alias",     rank: null },
  { key: "unknown_string", value: "curator_emeritus", kind: "unranked", rank: null },
  { key: "missing",        value: null,               kind: "absent",   rank: null },
]);

// Asserted rather than assumed: every input the axis carries is either a
// canonical role, a declared alias, or a declared withdrawn spelling. A future
// phase that adds a role to the authority without adding it here fails HERE
// rather than producing a quietly smaller matrix.
{
  const declared = new Set([
    ...authority.VERSE_ROLE_KEYS,
    ...Object.keys(authority.ROLE_ALIASES),
    ...authority.WITHDRAWN_ROLE_SPELLINGS,
  ]);
  const covered = new Set(ROLE_INPUTS.filter((r) => r.kind !== "unranked" && r.kind !== "absent").map((r) => r.key));

  // Every CANONICAL role and every WITHDRAWN spelling must be swept: those are
  // the two sets whose behaviour this baseline exists to pin.
  for (const key of [...authority.VERSE_ROLE_KEYS, ...authority.WITHDRAWN_ROLE_SPELLINGS]) {
    if (!covered.has(key)) throw new Error(`contexts: role axis is missing the declared role "${key}"`);
  }
  // Nothing may be swept that the authority no longer knows about.
  for (const key of covered) {
    if (!declared.has(key)) throw new Error(`contexts: role axis carries "${key}", which the authority no longer declares`);
  }
  // Aliases are asserted as a SET rather than swept one by one — `anonymous`
  // resolves identically to `guest`, and adding a fifteenth column for it would
  // break comparability with the Phase 0a baseline for no information. A NEW
  // alias still fails here, loudly, rather than entering the model unswept.
  const aliases = Object.keys(authority.ROLE_ALIASES).sort().join(",");
  const expected = "anonymous,guest,member,mod,moderator,owner,visitor";
  if (aliases !== expected) {
    throw new Error(`contexts: role aliases changed — expected [${expected}], got [${aliases}]. Add the new spelling to the axis or to this list, deliberately.`);
  }
}

// Kept for readers that still ask what the pre-Phase-1 rank model said. It is a
// RECORD, not an input to anything.
export const RETIRED_ROLE_RANK = Object.freeze({
  owner: 3, admin: 3, cohost: 2, co_host: 2, "co-host": 2,
  host: 2, steward: 2, mod: 2, moderator: 2, member: 1, guest: 0, visitor: 0,
});

// ── Axis 3: lifecycle ───────────────────────────────────────────────────────
const { VERSE_STATUS } = await importPath(resolve(REPO_ROOT, "backend-logic/verseArch/lifecycle/verseLifecycleStatus.js"));
export const LIFECYCLE_STATES = Object.freeze(Object.values(VERSE_STATUS));

// ── Axis 4: design authority ────────────────────────────────────────────────
// Three real binding states plus `absent` — a Verse with no binding row at all,
// which is a distinct authority state and the default for most Verses.
const { DESIGN_STUDIO_BINDING_STATES } = await importPath(
  resolve(REPO_ROOT, "backend-logic/verseArch/designStudio/designStudioBindingLifecycle.js")
);
export const DESIGN_AUTHORITY_STATES = Object.freeze([
  ...Object.values(DESIGN_STUDIO_BINDING_STATES),
  "absent",
]);

// ── Axis 5: panel enabled ───────────────────────────────────────────────────
export const PANEL_ENABLED_STATES = Object.freeze([true, false]);

// ── Capability profiles ─────────────────────────────────────────────────────
// The real declared sets, read through the compiler's recipe-agnostic operations
// contract builder. Keeping fixtures on that builder is important: approximating
// its structured fields here would quietly exercise a smaller panel contract.
const diversityCatalog = require(resolve(REPO_ROOT, "backend-logic/verseArch/templateCompiler/diversityCatalog.cjs"));
const commandPanelContract = require(resolve(REPO_ROOT, "backend-logic/verseArch/templateCompiler/commandPanelContract.cjs"));

// Recipes are nested under archetypes in the catalog, so the archetype that owns
// a recipe is derived rather than assumed. This matters: `archetypeCommands`
// only emits rows for `chat_community`, so pinning the wrong archetype on a
// Reader or Showcase fixture would invent four commands those Verses never see.
export const ARCHETYPE_BY_RECIPE = Object.freeze(
  Object.entries(diversityCatalog.ARCHETYPE_DEFINITIONS).reduce((acc, [archetypeKey, def]) => {
    for (const recipeKey of Object.keys(def?.recipes || {})) acc[recipeKey] = archetypeKey;
    return acc;
  }, {}),
);

// Recipes retired for NEW creation whose existing instances still resolve a
// provider and still render commands. They have no layout catalog, so they are
// not part of the nine recipe-layout pairs — but leaving them out of the freeze
// would leave half the authored command surface unbaselined while it is still
// reachable in production.
export const RETIRED_RECIPE_KEYS = Object.freeze(
  Object.keys(ARCHETYPE_BY_RECIPE).filter((k) => !RECIPE_LAYOUT_PAIRS.some((p) => p.recipeKey === k)),
);

export function capabilitiesForRecipe(recipeKey) {
  const archetypeKey = ARCHETYPE_BY_RECIPE[recipeKey] || null;
  const def = archetypeKey ? diversityCatalog.getRecipeDefinition(archetypeKey, recipeKey) : null;
  const capabilities = commandPanelContract.buildCommandPanelCapabilities(recipeKey, def);
  return {
    capabilities,
    declaredByRecipe: !!(def && typeof def.commandPanelCapabilities === "object"),
    shellKind: def?.shellKind || null,
    archetypeKey,
  };
}

// ── Fixture bodies ──────────────────────────────────────────────────────────
const VERSE_ID = 90001;

// A Design Studio descriptor is not a loose object: `isExactDesignStudioDescriptor`
// requires status/owner/intent/binding to match a REGISTERED binding exactly,
// and the binding hash is per-recipe. Building it from the frontend's own
// binding registry is the only way a fixture can be exact — an approximated
// descriptor silently fails the check and drops `design:studio` out of the
// baseline entirely, which is precisely what a hand-written fixture did here
// before this was derived.
function designStudioDescriptor(state, recipeKey) {
  if (state === "absent" || state === "suspended") return null;
  const binding = designAuthority.designStudioBindingForRecipe(recipeKey);
  if (!binding) return null;
  return {
    status: "available",
    owner: "design_studio",
    bindingState: state,
    intent: { type: "OPEN_DESIGN_STUDIO", verseId: VERSE_ID },
    binding: { ...binding },
  };
}

function sampleRooms() {
  return [
    { id: 501, name: "Main", slug: "main", status: "active", channels: [
      { id: 9001, name: "general", slug: "general" },
      { id: 9002, name: "notices", slug: "notices" },
    ] },
    { id: 502, name: "Archive", slug: "archive", status: "archived", channels: [] },
  ];
}

// CP03-FREEZE-07 (S2-25, C6-S2-SETUP-SUMMARY): `setup_tasks` are recorded
// COMPLETIONS (`task_key`, `completed_at`), never a to-do list, and the count
// the panel shows is the server's `setup_summary`, sent to the canonical owner
// only (`null` for everyone else). The earlier context passed one undone
// `setup_tasks` row, a shape the server never sends. This is the same state
// ("one step left") as the real serializer answers it: two declared steps, one
// recorded completion, through `summarizeSetup` itself. The context serves
// seven recipes, so its steps name no recipe command (`commandId: null` is a
// shape the serializer allows); each recipe's real declared steps are proven
// in tests/verseB6S2Increment4.test.mjs (SETUP-SUMMARY).
const SETUP_DECLARED = Object.freeze([
  { key: "first-task", label: "First step", commandId: null },
  { key: "second-task", label: "Second step", commandId: null },
]);
const SETUP_RECORDED = Object.freeze([{ task_key: "second-task", completed_at: "2026-10-26T00:00:00.000Z" }]);
export function setupState({ ownsVerse }) {
  return {
    setup_tasks: SETUP_RECORDED.map((row) => ({ ...row })),
    setup_summary: ownsVerse
      ? summarizeSetup({ declared: SETUP_DECLARED, progress: [], recorded: SETUP_RECORDED })
      : null,
  };
}

// PHASE 1 — `ownership` selects how the fixture expresses the viewer's relation
// to the Verse, which the pre-Phase-1 context could not express at all:
//   "legacy"  — a role string and nothing else. This is exactly what Phase 0a
//               froze, and it is what the role axis keeps sweeping so the diff
//               is attributable to the ROLE MODEL alone.
//   "owner"   — canonical owner with an ACTIVE membership row.
//   "drifted" — canonical owner with NO membership row (H17). The panel must
//               keep the owner's controls, and must NOT enable the ones whose
//               backends additionally require an active membership.
// W24: the existing certification/supply matrix represents an allowed public
// read. Share is an explicit server capability, not a consequence of role or
// ownership. Boundary proofs can model a denied/private or missing/unknown
// response without changing any of the existing matrix axes or cases.
// W26: the positive supply lane also carries the explicit room capability.
// Ownership remains independently enforced; denied/missing lanes test that a
// role cannot substitute for permission. These are fixtures, not policy logic.
export function buildContext({ recipeKey, layoutId, role, lifecycle, designAuthority, panelEnabled, archetype = null, ownership = "legacy", sharePermission = "allowed", roomPermission = "allowed" }) {
  if (!["allowed", "denied", "missing"].includes(sharePermission)) {
    throw new Error("contexts: unknown share permission fixture");
  }
  if (!["allowed", "denied", "missing"].includes(roomPermission)) {
    throw new Error("contexts: unknown room permission fixture");
  }
  const resolved = capabilitiesForRecipe(recipeKey);
  const { capabilities } = resolved;
  archetype = archetype || resolved.archetypeKey;
  const rooms = recipeKey === "channel_hub" ? sampleRooms() : [];
  const activeRoom = rooms.find((r) => r.status === "active") || null;

  const manifest = {
    recipe: { key: recipeKey },
    archetype,
    isSelfVerse: true,
    runtime: {
      blockMode: "self_verse",
      archetype,
      commandPanel: {
        enabled: panelEnabled,
        hotkey: "mod+k",
        style: "rora_admin",
        recipeKey,
        archetype,
        capabilities,
      },
      layoutId,
    },
  };

  const ownershipFields =
    ownership === "owner"   ? { viewerUserId: 7, ownerUserId: 7, membership: { role: "owner", status: "active" } }
      : ownership === "drifted" ? { viewerUserId: 7, ownerUserId: 7, membership: null }
        : {};

  return {
    verseId: VERSE_ID,
    role: role.value,
    ...ownershipFields,
    manifest,
    rawPayload: {
      verse: {
        id: VERSE_ID,
        status: lifecycle,
        is_self_verse: true,
        archetype,
        governance: { recipe: recipeKey },
        supportState: { chat: "ok", resources: "ok" },
        ...(roomPermission === "missing" ? {} : { capabilities: { canCreateRooms: roomPermission === "allowed" } }),
      },
    },
    routeState: activeRoom
      ? { activeRoomId: activeRoom.id, activeChannelId: activeRoom.channels[0]?.id ?? null }
      : {},
    verseRooms: rooms,
    recipeState: {
      ...(sharePermission === "missing" ? {} : { capabilities: { canShare: sharePermission === "allowed" } }),
      design_studio: designStudioDescriptor(designAuthority, recipeKey),
      ...setupState({ ownsVerse: role.value === "owner" || ownership === "owner" || ownership === "drifted" }),
      access_requests: [],
    },
    recipeLiveContext: null,
  };
}

// ── Matrix generation ───────────────────────────────────────────────────────
// Invalid combinations are excluded WITH a reason, never dropped. An archived or
// discarded Verse does not mount a runtime, so its expected result is exclusion
// from the route — encoded as `expectation: "not-mountable"` rather than skipped,
// because "the panel offers nothing" and "the Verse never loads" are different
// outcomes and Phase 0 must not conflate them.
export function generateMatrix({ full = false } = {}) {
  const cases = [];
  const exclusions = [];

  const pairs = full ? RECIPE_LAYOUT_PAIRS : RECIPE_LAYOUT_PAIRS.filter((p) => p.canonical);
  const roles = full ? ROLE_INPUTS : ROLE_INPUTS.filter((r) => ["owner", "mod", "member", "admin", "co-host", "missing"].includes(r.key));
  const lifecycles = LIFECYCLE_STATES;
  const authorities = full ? DESIGN_AUTHORITY_STATES : ["sealed", "absent"];
  const enabledStates = PANEL_ENABLED_STATES;

  for (const pair of pairs) {
    for (const role of roles) {
      for (const lifecycle of lifecycles) {
        for (const designAuthority of authorities) {
          for (const panelEnabled of enabledStates) {
            const id = `${pair.recipeKey}/${pair.layoutId}/${role.key}/${lifecycle}/${designAuthority}/${panelEnabled ? "on" : "off"}`;
            if (lifecycle !== "active") {
              exclusions.push({ id, reason: "not-mountable", detail: `lifecycle=${lifecycle} does not mount a Verse runtime; expected result is route exclusion, not command parity` });
              cases.push({ id, ...pair, role, lifecycle, designAuthority, panelEnabled, expectation: "not-mountable", context: null });
              continue;
            }
            cases.push({
              id, ...pair, role, lifecycle, designAuthority, panelEnabled,
              expectation: panelEnabled ? "command-parity" : "panel-off",
              context: buildContext({ recipeKey: pair.recipeKey, layoutId: pair.layoutId, role, lifecycle, designAuthority, panelEnabled }),
            });
          }
        }
      }
    }
  }

  return {
    mode: full ? "full" : "fast",
    axes: {
      recipeLayoutPairs: pairs.length,
      roles: roles.length,
      lifecycle: lifecycles.length,
      designAuthority: authorities.length,
      panelEnabled: enabledStates.length,
    },
    declaredProduct: pairs.length * roles.length * lifecycles.length * authorities.length * enabledStates.length,
    generated: cases.length,
    mountable: cases.filter((c) => c.expectation !== "not-mountable").length,
    excluded: exclusions.length,
    exclusions,
    cases,
  };
}

// ── Boundary lanes ──────────────────────────────────────────────────────────
// Predefined and pinned-legacy Verses are NOT lifecycle states — they are
// different Verse kinds with their own command-construction path. Kept as their
// own small fixture set so they are never averaged into the main matrix.
export function boundaryLaneFixtures() {
  return [
    {
      id: "boundary/predefined/no-recipe",
      lane: "predefined",
      note: "No recipe key and not a self-Verse: member and resource providers are skipped; the Cmd/Ctrl+K listener is still unconditional.",
      context: {
        verseId: 70001,
        role: "member",
        manifest: { runtime: { commandPanel: { enabled: true, capabilities: {} } } },
        rawPayload: { verse: { id: 70001, status: "active", is_self_verse: false } },
        routeState: {}, verseRooms: [], recipeState: null, recipeLiveContext: null,
      },
    },
    {
      id: "boundary/predefined/panel-disabled",
      lane: "predefined",
      note: "Manifest explicitly disables the panel; getVerseCommands must return [].",
      context: {
        verseId: 70002,
        role: "owner",
        manifest: { runtime: { commandPanel: { enabled: false, capabilities: {} } } },
        rawPayload: { verse: { id: 70002, status: "active", is_self_verse: false } },
        routeState: {}, verseRooms: [], recipeState: null, recipeLiveContext: null,
      },
    },
    {
      id: "boundary/pinned-legacy/builder-config-fallback",
      lane: "pinned-legacy",
      note: "No manifest recipe; archetype resolves through builder_config. Lifecycle refuses archive/restore until recovery.",
      context: {
        verseId: 70003,
        role: "owner",
        manifest: null,
        rawPayload: { verse: { id: 70003, status: "active", is_self_verse: true, builder_config: { archetype: "chat_community" } } },
        routeState: {}, verseRooms: [], recipeState: null, recipeLiveContext: null,
      },
    },
  ];
}
