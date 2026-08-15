#!/usr/bin/env node

/**
 * Channel Hub structural layout — server authority + client/server parity.
 *
 * The frontend deliberately keeps its own hardcoded copy of the layout
 * vocabulary, because it must not treat a value as valid merely because the
 * server sent it. That duplication is only safe if the two lists cannot
 * silently diverge — which is what the parity section here enforces, using the
 * same pattern as `channelHubProfileContractParity.mjs`.
 *
 * It also proves the properties the execution brief makes non-negotiable:
 *   · the server, not the browser, decides the layout;
 *   · a layout belonging to this recipe cannot be applied to another recipe;
 *   · a path, module specifier, CSS class, oversized blob or non-string is
 *     refused before the allowlist is even consulted;
 *   · an omitted selection resolves to the canonical Switchboard, so every
 *     Verse created before this coordinate existed is unchanged;
 *   · a corrupted durable value fails closed and never crosses the HTTP
 *     boundary verbatim;
 *   · the durable home is an EXISTING column written by the EXISTING atomic
 *     creation writer — no new table, RPC, endpoint or authority;
 *   · layout selection is not a Design Studio property and touches no Shape
 *     Contract, hash or presentation override.
 *
 * Run with:
 *   node tests/channelHubLayoutSelectionContract.mjs
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  CHANNEL_HUB_CANONICAL_LAYOUT,
  CHANNEL_HUB_LAYOUT,
  CHANNEL_HUB_LAYOUT_ENTRIES,
  CHANNEL_HUB_LAYOUT_ERROR,
  CHANNEL_HUB_LAYOUT_FLAG_KEY,
  CHANNEL_HUB_LAYOUT_FLAG_NAMESPACE,
  CHANNEL_HUB_LAYOUT_UNRECOGNIZED,
  channelHubLayoutIds,
  channelHubLayoutRuntimeFlags,
  isChannelHubLayoutIdentity,
  isRegisteredChannelHubLayout,
  projectRecipeStateLayout,
  resolveChannelHubLayoutSelection,
  validateChannelHubLayoutSelection,
} from "../verseArch/channelHub/layoutSelection.js";

import {
  CHANNEL_HUB_CANONICAL_LAYOUT as CLIENT_CANONICAL,
  CHANNEL_HUB_LAYOUT as CLIENT_LAYOUT,
  CHANNEL_HUB_LAYOUT_CATALOG as CLIENT_CATALOG,
  CHANNEL_HUB_LAYOUT_RECIPE_KEY as CLIENT_RECIPE_KEY,
  channelHubLayoutIdFromProjection,
  isRegisteredChannelHubLayoutId,
} from "../../rora-frontend/src/blocks/features/channel-hub/presentation/channelHubLayoutCatalog.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const backend = path.resolve(here, "..");
const repo = path.resolve(backend, "..");
const frontend = path.join(repo, "rora-frontend");

const verseService = fs.readFileSync(path.join(backend, "verseArch/verseService.js"), "utf8");
const verseController = fs.readFileSync(path.join(backend, "verseArch/verseController.js"), "utf8");
const layoutSource = fs.readFileSync(path.join(backend, "verseArch/channelHub/layoutSelection.js"), "utf8");
const recipeService = fs.readFileSync(path.join(backend, "verseArch/services/recipeInstanceService.js"), "utf8");
const verseModel = fs.readFileSync(path.join(backend, "verseArch/verseModel.js"), "utf8");
const creator = fs.readFileSync(path.join(frontend, "src/pages/VerseCreatorFlow.jsx"), "utf8");

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed += 1;
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failed += 1;
    process.stderr.write(`  ✗ ${name}\n      ${error?.stack || error}\n`);
  }
}

const CHANNEL_HUB_IDENTITY = Object.freeze({
  archetypeKey: "chat_community",
  recipeKey: "channel_hub",
  recipeVersion: "1",
});

function instance(runtimeFlags = {}, overrides = {}) {
  return {
    id: "22222222-2222-4222-8222-222222222222",
    verse_id: 77,
    archetype_key: "chat_community",
    recipe_key: "channel_hub",
    status: "active",
    runtime_flags: runtimeFlags,
    ...overrides,
  };
}

function storedLayout(layoutId) {
  return { [CHANNEL_HUB_LAYOUT_FLAG_NAMESPACE]: { [CHANNEL_HUB_LAYOUT_FLAG_KEY]: layoutId } };
}

// ── 1. Client / server vocabulary parity ────────────────────────────────────

test("server and client declare the exact same three ids, in the same order", () => {
  assert.deepEqual(channelHubLayoutIds(), CLIENT_CATALOG.map((entry) => entry.id));
  assert.deepEqual(channelHubLayoutIds(), [
    "channel_hub.layout.switchboard.v1",
    "channel_hub.layout.stage_forward_rail.v1",
    "channel_hub.layout.community_map.v1",
  ]);
  assert.deepEqual(Object.keys(CHANNEL_HUB_LAYOUT), Object.keys(CLIENT_LAYOUT));
  for (const key of Object.keys(CHANNEL_HUB_LAYOUT)) {
    assert.equal(CHANNEL_HUB_LAYOUT[key], CLIENT_LAYOUT[key], key);
  }
});

test("server and client agree on the canonical default and its user-facing copy", () => {
  assert.equal(CHANNEL_HUB_CANONICAL_LAYOUT, CLIENT_CANONICAL);
  assert.equal(CHANNEL_HUB_CANONICAL_LAYOUT, CHANNEL_HUB_LAYOUT.SWITCHBOARD);
  assert.equal(CHANNEL_HUB_LAYOUT_ENTRIES.length, CLIENT_CATALOG.length);
  for (let i = 0; i < CHANNEL_HUB_LAYOUT_ENTRIES.length; i += 1) {
    const server = CHANNEL_HUB_LAYOUT_ENTRIES[i];
    const client = CLIENT_CATALOG[i];
    assert.equal(server.id, client.id);
    assert.equal(server.label, client.label);
    assert.equal(server.summary, client.summary);
    assert.equal(server.canonical, client.canonical);
  }
  assert.equal(CHANNEL_HUB_LAYOUT_ENTRIES.filter((e) => e.canonical).length, 1);
  assert.equal(CLIENT_RECIPE_KEY, "channel_hub");
});

test("both sides agree on which ids are registered", () => {
  for (const id of channelHubLayoutIds()) {
    assert.equal(isRegisteredChannelHubLayout(id), true, id);
    assert.equal(isRegisteredChannelHubLayoutId(id), true, id);
  }
  for (const rogue of [
    CHANNEL_HUB_LAYOUT_UNRECOGNIZED,
    "channel_hub.layout.switchboard.v2",
    "switchboard",
    "",
    null,
    7,
  ]) {
    assert.equal(isRegisteredChannelHubLayout(rogue), false, String(rogue));
    assert.equal(isRegisteredChannelHubLayoutId(rogue), false, String(rogue));
  }
});

test("the fail-closed sentinel is deliberately NOT a registered layout on either side", () => {
  assert.equal(isRegisteredChannelHubLayout(CHANNEL_HUB_LAYOUT_UNRECOGNIZED), false);
  assert.equal(isRegisteredChannelHubLayoutId(CHANNEL_HUB_LAYOUT_UNRECOGNIZED), false);
  // The client passes it straight to its fixed registry, which refuses it.
  assert.equal(
    channelHubLayoutIdFromProjection(CHANNEL_HUB_LAYOUT_UNRECOGNIZED),
    CHANNEL_HUB_LAYOUT_UNRECOGNIZED,
  );
});

test("absent is the only projection that resolves to canonical on the client", () => {
  for (const absent of [undefined, null, ""]) {
    assert.equal(channelHubLayoutIdFromProjection(absent), CLIENT_CANONICAL);
  }
});

// ── 2. Creation-boundary validation is authoritative ────────────────────────

test("an omitted selection resolves to the canonical Switchboard", () => {
  for (const absent of [undefined, null, ""]) {
    const out = validateChannelHubLayoutSelection({ ...CHANNEL_HUB_IDENTITY, requestedLayoutId: absent });
    assert.equal(out.ok, true);
    assert.equal(out.layoutId, CHANNEL_HUB_CANONICAL_LAYOUT);
  }
});

test("each registered id is accepted exactly as supplied", () => {
  for (const id of channelHubLayoutIds()) {
    const out = validateChannelHubLayoutSelection({ ...CHANNEL_HUB_IDENTITY, requestedLayoutId: id });
    assert.equal(out.ok, true);
    assert.equal(out.layoutId, id);
  }
});

test("a layout cannot be applied to another recipe, archetype or recipe version", () => {
  const foreign = [
    { archetypeKey: "editorial_journal", recipeKey: "reader", recipeVersion: "1" },
    { archetypeKey: "gallery_showcase", recipeKey: "showcase_wall", recipeVersion: "1" },
    { archetypeKey: "chat_community", recipeKey: "hybrid_club", recipeVersion: "1" },
    { archetypeKey: "media_social", recipeKey: "channel_hub", recipeVersion: "1" },
    { archetypeKey: "chat_community", recipeKey: "channel_hub", recipeVersion: "2" },
  ];
  for (const identity of foreign) {
    assert.equal(isChannelHubLayoutIdentity(identity), false, JSON.stringify(identity));
    const denied = validateChannelHubLayoutSelection({
      ...identity,
      requestedLayoutId: CHANNEL_HUB_LAYOUT.STAGE_RAIL,
    });
    assert.equal(denied.ok, false);
    assert.equal(denied.code, CHANNEL_HUB_LAYOUT_ERROR.WRONG_RECIPE);
    // …but a foreign recipe that asks for nothing simply has no layout.
    const silent = validateChannelHubLayoutSelection({ ...identity, requestedLayoutId: undefined });
    assert.equal(silent.ok, true);
    assert.equal(silent.layoutId, null);
  }
});

test("a path, module specifier, CSS class, URL or oversized blob is refused", () => {
  const hostile = [
    "../../../etc/passwd",
    "./layouts/stageRail/StageRailLayoutRoot.jsx",
    "https://evil.example/root.js",
    "chx-rail",
    ".sbw-shell",
    "channel_hub.layout.<script>alert(1)</script>.v1",
    "channel_hub.layout.stage_forward_rail.v1 ",
    " channel_hub.layout.stage_forward_rail.v1",
    "CHANNEL_HUB.LAYOUT.SWITCHBOARD.V1",
    "channel_hub.layout." + "a".repeat(200) + ".v1",
    "channel_hub.layout.switchboard.v1 ",
  ];
  for (const value of hostile) {
    const out = validateChannelHubLayoutSelection({ ...CHANNEL_HUB_IDENTITY, requestedLayoutId: value });
    assert.equal(out.ok, false, value);
    assert.ok(
      out.code === CHANNEL_HUB_LAYOUT_ERROR.MALFORMED || out.code === CHANNEL_HUB_LAYOUT_ERROR.UNKNOWN,
      `${value} -> ${out.code}`,
    );
    // The refusal never echoes the submitted value back to the client.
    assert.equal(out.message.includes(value), false, value);
  }
});

test("a well-formed but unregistered id is refused", () => {
  const out = validateChannelHubLayoutSelection({
    ...CHANNEL_HUB_IDENTITY,
    requestedLayoutId: "channel_hub.layout.secret_room.v1",
  });
  assert.equal(out.ok, false);
  assert.equal(out.code, CHANNEL_HUB_LAYOUT_ERROR.UNKNOWN);
});

test("a non-string selection is refused rather than coerced", () => {
  for (const value of [7, true, {}, [], [CHANNEL_HUB_LAYOUT.STAGE_RAIL], () => {}, Symbol("x")]) {
    const out = validateChannelHubLayoutSelection({ ...CHANNEL_HUB_IDENTITY, requestedLayoutId: value });
    assert.equal(out.ok, false, String(value));
    assert.equal(out.code, CHANNEL_HUB_LAYOUT_ERROR.NOT_A_STRING);
  }
});

// ── 3. The server-derived durable write ─────────────────────────────────────

test("runtime flags carry the layout under one namespaced coordinate", () => {
  const flags = channelHubLayoutRuntimeFlags({
    ...CHANNEL_HUB_IDENTITY,
    layoutId: CHANNEL_HUB_LAYOUT.COMMUNITY_MAP,
    instanceStatus: "active",
    isPredefined: false,
    isSynthetic: false,
  });
  assert.deepEqual(flags, storedLayout(CHANNEL_HUB_LAYOUT.COMMUNITY_MAP));
  // It is a SIBLING namespace: merging it can never clobber Design Studio's.
  assert.equal(CHANNEL_HUB_LAYOUT_FLAG_NAMESPACE === "designStudio", false);
  const merged = { designStudio: { kept: true }, ...flags };
  assert.deepEqual(merged.designStudio, { kept: true });
  assert.equal(merged[CHANNEL_HUB_LAYOUT_FLAG_NAMESPACE][CHANNEL_HUB_LAYOUT_FLAG_KEY], CHANNEL_HUB_LAYOUT.COMMUNITY_MAP);
});

test("every lane outside the rule contributes an EMPTY object, never a namespace", () => {
  const outside = [
    { ...CHANNEL_HUB_IDENTITY, layoutId: CHANNEL_HUB_LAYOUT.STAGE_RAIL, instanceStatus: "archived" },
    { ...CHANNEL_HUB_IDENTITY, layoutId: CHANNEL_HUB_LAYOUT.STAGE_RAIL, instanceStatus: "active", isPredefined: true },
    { ...CHANNEL_HUB_IDENTITY, layoutId: CHANNEL_HUB_LAYOUT.STAGE_RAIL, instanceStatus: "active", isSynthetic: true },
    { archetypeKey: "editorial_journal", recipeKey: "reader", recipeVersion: "1", layoutId: CHANNEL_HUB_LAYOUT.STAGE_RAIL, instanceStatus: "active" },
    { ...CHANNEL_HUB_IDENTITY, layoutId: "channel_hub.layout.secret_room.v1", instanceStatus: "active" },
    { ...CHANNEL_HUB_IDENTITY, layoutId: CHANNEL_HUB_LAYOUT_UNRECOGNIZED, instanceStatus: "active" },
    { ...CHANNEL_HUB_IDENTITY, layoutId: null, instanceStatus: "active" },
    {},
  ];
  for (const input of outside) {
    assert.deepEqual(channelHubLayoutRuntimeFlags(input), {}, JSON.stringify(input));
  }
});

// ── 4. Fail-closed read of the durable value ────────────────────────────────

test("an instance with no stored layout resolves to the canonical Switchboard", () => {
  for (const flags of [{}, null, undefined, [], "nonsense", { channelHub: {} }, { channelHub: null }, { channelHub: { layoutId: "" } }]) {
    assert.equal(resolveChannelHubLayoutSelection({ instance: instance(flags) }), CHANNEL_HUB_CANONICAL_LAYOUT, JSON.stringify(flags));
  }
});

test("a registered stored layout resolves to itself", () => {
  for (const id of channelHubLayoutIds()) {
    assert.equal(resolveChannelHubLayoutSelection({ instance: instance(storedLayout(id)) }), id);
    assert.deepEqual(projectRecipeStateLayout(instance(storedLayout(id))), { layoutKey: id });
  }
});

test("a tampered durable value fails closed and never crosses the boundary verbatim", () => {
  const tampered = [
    "channel_hub.layout.evil.v1",
    "../../StageRailLayoutRoot.jsx",
    "https://evil.example/x.js",
    42,
    { toString: () => CHANNEL_HUB_LAYOUT.STAGE_RAIL },
    [CHANNEL_HUB_LAYOUT.STAGE_RAIL],
  ];
  for (const value of tampered) {
    const resolved = resolveChannelHubLayoutSelection({ instance: instance(storedLayout(value)) });
    assert.equal(resolved, CHANNEL_HUB_LAYOUT_UNRECOGNIZED, JSON.stringify(value));
    assert.equal(String(resolved).includes("evil"), false);
    // …and the client refuses the sentinel rather than mounting anything.
    assert.equal(isRegisteredChannelHubLayoutId(resolved), false);
  }
});

test("a corrupted value is NOT silently repaired to canonical", () => {
  assert.notEqual(
    resolveChannelHubLayoutSelection({ instance: instance(storedLayout("channel_hub.layout.evil.v1")) }),
    CHANNEL_HUB_CANONICAL_LAYOUT,
  );
});

test("inactive, other-recipe and absent instances stay outside the rule", () => {
  const outside = [
    null,
    undefined,
    instance(storedLayout(CHANNEL_HUB_LAYOUT.STAGE_RAIL), { status: "archived" }),
    instance(storedLayout(CHANNEL_HUB_LAYOUT.STAGE_RAIL), { recipe_key: "reader" }),
    instance(storedLayout(CHANNEL_HUB_LAYOUT.STAGE_RAIL), { recipe_key: "predefined" }),
  ];
  for (const row of outside) {
    assert.equal(resolveChannelHubLayoutSelection({ instance: row }), null);
    assert.deepEqual(projectRecipeStateLayout(row), { layoutKey: null });
  }
});

// ── 5. Where the authority lives in the running application ─────────────────

test("the create boundary validates BEFORE any write and rejects with no partial Verse", () => {
  const validateAt = verseService.indexOf("validateChannelHubLayoutSelection({");
  const writeAt = verseService.indexOf("createVerseWithRecipeInstance({");
  assert.ok(validateAt > 0, "the create handler validates the selection");
  assert.ok(writeAt > 0);
  assert.ok(validateAt < writeAt, "validation runs before the atomic writer");
  assert.match(verseService, /if \(!layoutSelection\.ok\) \{[\s\S]{0,240}res\.status\(400\)/);
  assert.match(verseService, /requestedLayoutId: builder_config\.recipeLayout/);
});

test("the selection reaches the durable row through the EXISTING atomic writer only", () => {
  // One composition point feeds both the RPC and its sequential fallback.
  assert.match(verseService, /runtime_flags:\s+recipeRuntimeFlags/);
  assert.match(verseService, /runtimeFlags:\s+recipeRuntimeFlags/);
  assert.match(verseService, /\.\.\.channelHubLayoutRuntimeFlags\(\{/);
  // No second writer, no new RPC, no new table, no new route.
  assert.equal(verseService.includes("verse_channel_hub_layouts"), false);
  assert.equal(verseModel.includes("set_channel_hub_layout"), false);
  assert.equal(verseModel.includes("verse_channel_hub_layouts"), false);
  assert.equal(/rpc\(\s*"[^"]*layout/i.test(verseModel), false);
  assert.equal(/router\.[a-z]+\([^)]*layout/i.test(verseController), false);
  // The recipe-instance service remains the single writer of instance rows and
  // learns nothing about layouts.
  assert.equal(recipeService.includes("layoutId"), false);
  assert.equal(recipeService.includes("channelHubLayout"), false);
});

test("the canonical Verse bootstrap projects the stored layout beside the presentation key", () => {
  assert.match(verseService, /out\.layoutKey\s+= projectRecipeStateLayout\(instance\)\.layoutKey;/);
  const presentationAt = verseService.indexOf("out.presentationKey      = projectRecipeStatePresentation(instance)");
  const layoutAt = verseService.indexOf("out.layoutKey            = projectRecipeStateLayout(instance)");
  assert.ok(presentationAt > 0 && layoutAt > presentationAt);
  // The creation response carries server-projected truth read back from the row.
  assert.match(verseService, /layoutKey: resolveChannelHubLayoutSelection\(\{ instance: recipeInstance \}\)/);
});

// Assert on real CODE, not on the prose that documents the ban.
const layoutCode = layoutSource.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");

test("the authority module is pure: no I/O, no env, no request, no role", () => {
  assert.equal(/supabase|\.from\(|\.rpc\(|process\.env|require\(|axios|fetch\(/.test(layoutCode), false);
  assert.equal(/\breq\b|res\.status|logger/.test(layoutCode), false);
  assert.equal(/isOwner|role\s*===|hasPermission/.test(layoutCode), false);
});

test("layout selection is not a Design Studio property and rotates no contract", () => {
  assert.equal(/designStudio|shapeContract|contractHash|sha256:/i.test(layoutCode), false);
  assert.equal(/presentationOverride|presentation_overrides/i.test(layoutCode), false);
  // Design Studio's own default-binding flags are untouched by the composition.
  assert.match(verseService, /defaultDesignStudioRuntimeFlagsForRecipeInstance\(\{/);
});

// ── 6. The Creator offers, and only for this recipe ─────────────────────────

test("the Creator reads the shared catalogue and never hardcodes a layout id", () => {
  assert.match(creator, /channelHubLayoutCatalog\.js/);
  assert.match(creator, /CHANNEL_HUB_LAYOUT_CATALOG\.map\(/);
  assert.equal(/["']channel_hub\.layout\./.test(creator), false);
});

test("the Channel Hub-only key can never leak into another recipe's payload", () => {
  assert.match(
    creator,
    /activeRecipe\?\.key === CHANNEL_HUB_LAYOUT_RECIPE_KEY && isRegisteredChannelHubLayoutId\(recipeLayout\)\s*\?\s*\{ recipeLayout \}/,
  );
  // Changing recipe resets the value.
  assert.match(creator, /setRecipeLayout\(CHANNEL_HUB_CANONICAL_LAYOUT\);/);
  // The selector itself is gated on the recipe.
  assert.match(creator, /recipeKey === CHANNEL_HUB_LAYOUT_RECIPE_KEY \? \(\s*<section/);
});

test("the Creator persists nothing locally and invents no layout authority", () => {
  const creatorCode = creator.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  assert.equal(/localStorage|sessionStorage|document\.cookie|URLSearchParams/.test(creatorCode), false);
  // The selection travels in the ordinary create payload, nowhere else.
  assert.match(creatorCode, /axios\.post\("\/verses\/create", \{/);
});

process.stdout.write(`\nChannel Hub layout selection contract — ${passed} passed, ${failed} failed\n`);
if (failed) process.exit(1);
