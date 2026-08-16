#!/usr/bin/env node

/**
 * Reader structural layout — server authority + client/server parity.
 *
 * The frontend deliberately keeps its own hardcoded copy of the layout
 * vocabulary, because it must not treat a value as valid merely because the
 * server sent it. That duplication is only safe if the two lists cannot
 * silently diverge — which is what the parity section here enforces, using the
 * same pattern as `channelHubLayoutSelectionContract.mjs`.
 *
 * It also proves the properties the execution brief makes non-negotiable:
 *   · the server, not the browser, decides the layout;
 *   · a layout belonging to this recipe cannot be applied to another recipe,
 *     and a CHANNEL HUB layout id cannot be applied to the Reader;
 *   · a path, module specifier, CSS class, oversized blob or non-string is
 *     refused before the allowlist is even consulted;
 *   · an omitted selection resolves to the canonical Ink Archive, so every
 *     Reader Verse created before this coordinate existed is unchanged;
 *   · a corrupted durable value fails closed and never crosses the HTTP
 *     boundary verbatim;
 *   · the durable home is an EXISTING column written by the EXISTING atomic
 *     creation writer — no new table, RPC, endpoint or authority;
 *   · layout selection is not a Design Studio property and touches no Shape
 *     Contract, hash or presentation override;
 *   · the generic dispatcher composes the two per-recipe authorities without
 *     merging their vocabularies, and returns the Channel Hub result unchanged
 *     for every Channel Hub instance.
 *
 * Run with:
 *   node tests/readerLayoutSelectionContract.mjs
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  READER_CANONICAL_LAYOUT,
  READER_LAYOUT,
  READER_LAYOUT_ENTRIES,
  READER_LAYOUT_ERROR,
  READER_LAYOUT_FLAG_KEY,
  READER_LAYOUT_FLAG_NAMESPACE,
  READER_LAYOUT_UNRECOGNIZED,
  isReaderLayoutIdentity,
  isRegisteredReaderLayout,
  readerLayoutIds,
  readerLayoutRuntimeFlags,
  resolveReaderLayoutSelection,
  validateReaderLayoutSelection,
} from "../verseArch/reader/layoutSelection.js";

import {
  CHANNEL_HUB_LAYOUT,
  CHANNEL_HUB_CANONICAL_LAYOUT,
  channelHubLayoutRuntimeFlags,
  resolveChannelHubLayoutSelection,
} from "../verseArch/channelHub/layoutSelection.js";

import { projectRecipeStateLayout } from "../verseArch/recipeLayoutSelection.js";

import {
  READER_CANONICAL_LAYOUT as CLIENT_CANONICAL,
  READER_LAYOUT as CLIENT_LAYOUT,
  READER_LAYOUT_CATALOG as CLIENT_CATALOG,
  READER_LAYOUT_RECIPE_KEY as CLIENT_RECIPE_KEY,
  isRegisteredReaderLayoutId,
  readerLayoutIdFromProjection,
} from "../../rora-frontend/src/blocks/features/reader/presentation/readerLayoutCatalog.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const backend = path.resolve(here, "..");
const repo = path.resolve(backend, "..");
const frontend = path.join(repo, "rora-frontend");

const verseService = fs.readFileSync(path.join(backend, "verseArch/verseService.js"), "utf8");
const verseController = fs.readFileSync(path.join(backend, "verseArch/verseController.js"), "utf8");
const layoutSource = fs.readFileSync(path.join(backend, "verseArch/reader/layoutSelection.js"), "utf8");
const recipeService = fs.readFileSync(path.join(backend, "verseArch/services/recipeInstanceService.js"), "utf8");
const verseModel = fs.readFileSync(path.join(backend, "verseArch/verseModel.js"), "utf8");
const creator = fs.readFileSync(path.join(frontend, "src/pages/VerseCreatorFlow.jsx"), "utf8");
const registry = fs.readFileSync(
  path.join(frontend, "src/blocks/features/reader/presentation/readerLayoutRegistry.js"), "utf8");
const host = fs.readFileSync(path.join(frontend, "src/blocks/features/readerArchiveBlock.jsx"), "utf8");
const roots = ["ReaderInkArchiveRoot", "ReaderReadingRoomRoot", "ReaderBroadsheetRoot"].map((name) => ({
  name,
  source: fs.readFileSync(path.join(frontend, `src/blocks/features/reader/roots/${name}.jsx`), "utf8"),
}));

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

const READER_IDENTITY = Object.freeze({
  archetypeKey: "editorial_journal",
  recipeKey: "reader",
  recipeVersion: "1",
});

function instance(runtimeFlags = {}, overrides = {}) {
  return {
    id: "33333333-3333-4333-8333-333333333333",
    verse_id: 88,
    archetype_key: "editorial_journal",
    recipe_key: "reader",
    status: "active",
    runtime_flags: runtimeFlags,
    ...overrides,
  };
}

function storedLayout(layoutId) {
  return { [READER_LAYOUT_FLAG_NAMESPACE]: { [READER_LAYOUT_FLAG_KEY]: layoutId } };
}

// ── 1. Client / server vocabulary parity ────────────────────────────────────

test("server and client declare the exact same three ids, in the same order", () => {
  assert.deepEqual(readerLayoutIds(), CLIENT_CATALOG.map((entry) => entry.id));
  assert.deepEqual(readerLayoutIds(), [
    "reader.layout.ink_archive.v1",
    "reader.layout.reading_room.v1",
    "reader.layout.broadsheet.v1",
  ]);
  assert.deepEqual(Object.keys(READER_LAYOUT), Object.keys(CLIENT_LAYOUT));
  for (const key of Object.keys(READER_LAYOUT)) {
    assert.equal(READER_LAYOUT[key], CLIENT_LAYOUT[key], key);
  }
});

test("server and client agree on the canonical default and its user-facing copy", () => {
  assert.equal(READER_CANONICAL_LAYOUT, CLIENT_CANONICAL);
  assert.equal(READER_CANONICAL_LAYOUT, READER_LAYOUT.INK_ARCHIVE);
  assert.equal(READER_LAYOUT_ENTRIES.length, CLIENT_CATALOG.length);
  for (let i = 0; i < READER_LAYOUT_ENTRIES.length; i += 1) {
    const server = READER_LAYOUT_ENTRIES[i];
    const client = CLIENT_CATALOG[i];
    assert.equal(server.id, client.id);
    assert.equal(server.label, client.label);
    assert.equal(server.summary, client.summary);
    assert.equal(server.canonical, client.canonical);
  }
  assert.equal(READER_LAYOUT_ENTRIES.filter((e) => e.canonical).length, 1);
  assert.equal(CLIENT_RECIPE_KEY, "reader");
});

test("the Reader and Channel Hub vocabularies share no identifier", () => {
  const readerIds = new Set(readerLayoutIds());
  for (const id of Object.values(CHANNEL_HUB_LAYOUT)) {
    assert.equal(readerIds.has(id), false, id);
  }
});

test("both sides agree on which ids are registered", () => {
  for (const id of readerLayoutIds()) {
    assert.equal(isRegisteredReaderLayout(id), true, id);
    assert.equal(isRegisteredReaderLayoutId(id), true, id);
  }
  for (const rogue of [
    READER_LAYOUT_UNRECOGNIZED,
    "reader.layout.ink_archive.v2",
    CHANNEL_HUB_LAYOUT.SWITCHBOARD,
    "ink_archive",
    "",
    null,
    7,
  ]) {
    assert.equal(isRegisteredReaderLayout(rogue), false, String(rogue));
    assert.equal(isRegisteredReaderLayoutId(rogue), false, String(rogue));
  }
});

test("the fail-closed sentinel is deliberately NOT a registered layout on either side", () => {
  assert.equal(isRegisteredReaderLayout(READER_LAYOUT_UNRECOGNIZED), false);
  assert.equal(isRegisteredReaderLayoutId(READER_LAYOUT_UNRECOGNIZED), false);
  assert.equal(readerLayoutIdFromProjection(READER_LAYOUT_UNRECOGNIZED), READER_LAYOUT_UNRECOGNIZED);
});

test("absent is the only projection that resolves to canonical on the client", () => {
  for (const absent of [undefined, null, ""]) {
    assert.equal(readerLayoutIdFromProjection(absent), CLIENT_CANONICAL);
  }
});

// ── 2. Creation-boundary validation is authoritative ────────────────────────

test("an omitted selection resolves to the canonical Ink Archive", () => {
  for (const absent of [undefined, null, ""]) {
    const out = validateReaderLayoutSelection({ ...READER_IDENTITY, requestedLayoutId: absent });
    assert.equal(out.ok, true);
    assert.equal(out.layoutId, READER_CANONICAL_LAYOUT);
  }
});

test("each registered id is accepted exactly as supplied", () => {
  for (const id of readerLayoutIds()) {
    const out = validateReaderLayoutSelection({ ...READER_IDENTITY, requestedLayoutId: id });
    assert.equal(out.ok, true);
    assert.equal(out.layoutId, id);
  }
});

test("a layout cannot be applied to another recipe, archetype or recipe version", () => {
  const foreign = [
    { archetypeKey: "chat_community", recipeKey: "channel_hub", recipeVersion: "1" },
    { archetypeKey: "gallery_showcase", recipeKey: "showcase_wall", recipeVersion: "1" },
    { archetypeKey: "chat_community", recipeKey: "hybrid_club", recipeVersion: "1" },
    { archetypeKey: "media_social", recipeKey: "reader", recipeVersion: "1" },
    { archetypeKey: "editorial_journal", recipeKey: "reader", recipeVersion: "2" },
  ];
  for (const identity of foreign) {
    assert.equal(isReaderLayoutIdentity(identity), false, JSON.stringify(identity));
    const denied = validateReaderLayoutSelection({
      ...identity,
      requestedLayoutId: READER_LAYOUT.BROADSHEET,
    });
    assert.equal(denied.ok, false);
    assert.equal(denied.code, READER_LAYOUT_ERROR.WRONG_RECIPE);
    const silent = validateReaderLayoutSelection({ ...identity, requestedLayoutId: undefined });
    assert.equal(silent.ok, true);
    assert.equal(silent.layoutId, null);
  }
});

test("a CHANNEL HUB layout id is refused for the Reader recipe", () => {
  for (const id of Object.values(CHANNEL_HUB_LAYOUT)) {
    const out = validateReaderLayoutSelection({ ...READER_IDENTITY, requestedLayoutId: id });
    assert.equal(out.ok, false, id);
    assert.equal(out.code, READER_LAYOUT_ERROR.MALFORMED, id);
    assert.equal(out.message.includes(id), false);
  }
});

test("a path, module specifier, CSS class, URL or oversized blob is refused", () => {
  const hostile = [
    "../../../etc/passwd",
    "./roots/ReaderBroadsheetRoot.jsx",
    "https://evil.example/root.js",
    "rd-broadsheet",
    ".rb-ribbon",
    "reader.layout.<script>alert(1)</script>.v1",
    "reader.layout.broadsheet.v1 ",
    " reader.layout.broadsheet.v1",
    "READER.LAYOUT.INK_ARCHIVE.V1",
    "reader.layout." + "a".repeat(200) + ".v1",
  ];
  for (const value of hostile) {
    const out = validateReaderLayoutSelection({ ...READER_IDENTITY, requestedLayoutId: value });
    assert.equal(out.ok, false, value);
    assert.ok(
      out.code === READER_LAYOUT_ERROR.MALFORMED || out.code === READER_LAYOUT_ERROR.UNKNOWN,
      `${value} -> ${out.code}`,
    );
    assert.equal(out.message.includes(value), false, value);
  }
});

test("a well-formed but unregistered id is refused", () => {
  const out = validateReaderLayoutSelection({
    ...READER_IDENTITY,
    requestedLayoutId: "reader.layout.secret_room.v1",
  });
  assert.equal(out.ok, false);
  assert.equal(out.code, READER_LAYOUT_ERROR.UNKNOWN);
});

test("a non-string selection is refused rather than coerced", () => {
  for (const value of [7, true, {}, [], [READER_LAYOUT.BROADSHEET], () => {}, Symbol("x")]) {
    const out = validateReaderLayoutSelection({ ...READER_IDENTITY, requestedLayoutId: value });
    assert.equal(out.ok, false, String(value));
    assert.equal(out.code, READER_LAYOUT_ERROR.NOT_A_STRING);
  }
});

// ── 3. The server-derived durable write ─────────────────────────────────────

test("runtime flags carry the layout under one namespaced coordinate", () => {
  const flags = readerLayoutRuntimeFlags({
    ...READER_IDENTITY,
    layoutId: READER_LAYOUT.READING_ROOM,
    instanceStatus: "active",
    isPredefined: false,
    isSynthetic: false,
  });
  assert.deepEqual(flags, storedLayout(READER_LAYOUT.READING_ROOM));
  // Sibling namespaces: merging can never clobber Design Studio's or Channel Hub's.
  assert.equal(READER_LAYOUT_FLAG_NAMESPACE === "designStudio", false);
  assert.equal(READER_LAYOUT_FLAG_NAMESPACE === "channelHub", false);
  const merged = { designStudio: { kept: true }, channelHub: { layoutId: "x" }, ...flags };
  assert.deepEqual(merged.designStudio, { kept: true });
  assert.deepEqual(merged.channelHub, { layoutId: "x" });
  assert.equal(merged[READER_LAYOUT_FLAG_NAMESPACE][READER_LAYOUT_FLAG_KEY], READER_LAYOUT.READING_ROOM);
});

test("the two recipes' runtime-flag contributions can never both be non-empty", () => {
  const args = {
    instanceStatus: "active", isPredefined: false, isSynthetic: false,
  };
  for (const identity of [
    { archetypeKey: "editorial_journal", recipeKey: "reader", recipeVersion: "1" },
    { archetypeKey: "chat_community", recipeKey: "channel_hub", recipeVersion: "1" },
  ]) {
    const reader = readerLayoutRuntimeFlags({ ...identity, ...args, layoutId: READER_LAYOUT.BROADSHEET });
    const hub = channelHubLayoutRuntimeFlags({ ...identity, ...args, layoutId: CHANNEL_HUB_LAYOUT.STAGE_RAIL });
    assert.ok(
      Object.keys(reader).length === 0 || Object.keys(hub).length === 0,
      JSON.stringify({ identity, reader, hub }),
    );
  }
});

test("every lane outside the rule contributes an EMPTY object, never a namespace", () => {
  const outside = [
    { ...READER_IDENTITY, layoutId: READER_LAYOUT.BROADSHEET, instanceStatus: "archived" },
    { ...READER_IDENTITY, layoutId: READER_LAYOUT.BROADSHEET, instanceStatus: "active", isPredefined: true },
    { ...READER_IDENTITY, layoutId: READER_LAYOUT.BROADSHEET, instanceStatus: "active", isSynthetic: true },
    { archetypeKey: "chat_community", recipeKey: "channel_hub", recipeVersion: "1", layoutId: READER_LAYOUT.BROADSHEET, instanceStatus: "active" },
    { ...READER_IDENTITY, layoutId: "reader.layout.secret_room.v1", instanceStatus: "active" },
    { ...READER_IDENTITY, layoutId: READER_LAYOUT_UNRECOGNIZED, instanceStatus: "active" },
    { ...READER_IDENTITY, layoutId: null, instanceStatus: "active" },
    {},
  ];
  for (const input of outside) {
    assert.deepEqual(readerLayoutRuntimeFlags(input), {}, JSON.stringify(input));
  }
});

// ── 4. Fail-closed read of the durable value ────────────────────────────────

test("an instance with no stored layout resolves to the canonical Ink Archive", () => {
  for (const flags of [{}, null, undefined, [], "nonsense", { reader: {} }, { reader: null }, { reader: { layoutId: "" } }]) {
    assert.equal(resolveReaderLayoutSelection({ instance: instance(flags) }), READER_CANONICAL_LAYOUT, JSON.stringify(flags));
  }
});

test("a registered stored layout resolves to itself and projects as layoutKey", () => {
  for (const id of readerLayoutIds()) {
    assert.equal(resolveReaderLayoutSelection({ instance: instance(storedLayout(id)) }), id);
    assert.deepEqual(projectRecipeStateLayout(instance(storedLayout(id))), { layoutKey: id });
  }
});

test("a tampered durable value fails closed and never crosses the boundary verbatim", () => {
  const tampered = [
    "reader.layout.evil.v1",
    "../../ReaderBroadsheetRoot.jsx",
    "https://evil.example/x.js",
    42,
    { toString: () => READER_LAYOUT.BROADSHEET },
    [READER_LAYOUT.BROADSHEET],
  ];
  for (const value of tampered) {
    const resolved = resolveReaderLayoutSelection({ instance: instance(storedLayout(value)) });
    assert.equal(resolved, READER_LAYOUT_UNRECOGNIZED, JSON.stringify(value));
    assert.equal(String(resolved).includes("evil"), false);
    assert.equal(isRegisteredReaderLayoutId(resolved), false);
  }
});

test("a corrupted value is NOT silently repaired to canonical", () => {
  assert.notEqual(
    resolveReaderLayoutSelection({ instance: instance(storedLayout("reader.layout.evil.v1")) }),
    READER_CANONICAL_LAYOUT,
  );
});

test("inactive, other-recipe and absent instances stay outside the rule", () => {
  const outside = [
    null,
    undefined,
    instance(storedLayout(READER_LAYOUT.BROADSHEET), { status: "archived" }),
    instance(storedLayout(READER_LAYOUT.BROADSHEET), { recipe_key: "channel_hub" }),
    instance(storedLayout(READER_LAYOUT.BROADSHEET), { recipe_key: "predefined" }),
  ];
  for (const row of outside) {
    assert.equal(resolveReaderLayoutSelection({ instance: row }), null);
  }
});

// ── 5. The generic dispatcher composes without merging ──────────────────────

test("the dispatcher returns the Channel Hub result unchanged for a Channel Hub instance", () => {
  const hub = (flags) => ({
    id: "1", verse_id: 1, archetype_key: "chat_community", recipe_key: "channel_hub",
    status: "active", runtime_flags: flags,
  });
  for (const flags of [{}, { channelHub: { layoutId: CHANNEL_HUB_LAYOUT.COMMUNITY_MAP } }, { channelHub: { layoutId: "bogus" } }]) {
    assert.deepEqual(
      projectRecipeStateLayout(hub(flags)),
      { layoutKey: resolveChannelHubLayoutSelection({ instance: hub(flags) }) },
      JSON.stringify(flags),
    );
  }
  // …and a Channel Hub row never picks up a Reader value that happens to sit
  // beside it on the same jsonb column.
  const both = hub({ channelHub: { layoutId: CHANNEL_HUB_LAYOUT.STAGE_RAIL }, reader: { layoutId: READER_LAYOUT.BROADSHEET } });
  assert.equal(projectRecipeStateLayout(both).layoutKey, CHANNEL_HUB_LAYOUT.STAGE_RAIL);
});

test("the dispatcher yields null for a recipe that carries no layout", () => {
  const other = {
    id: "2", verse_id: 2, archetype_key: "gallery_showcase", recipe_key: "showcase_wall",
    status: "active", runtime_flags: { reader: { layoutId: READER_LAYOUT.BROADSHEET } },
  };
  assert.deepEqual(projectRecipeStateLayout(other), { layoutKey: null });
});

// ── 6. Where the authority lives in the running application ─────────────────

test("the create boundary validates BEFORE any write and rejects with no partial Verse", () => {
  const validateAt = verseService.indexOf("validateReaderLayoutSelection({");
  const writeAt = verseService.indexOf("createVerseWithRecipeInstance({");
  assert.ok(validateAt > 0, "the create handler validates the selection");
  assert.ok(writeAt > 0);
  assert.ok(validateAt < writeAt, "validation runs before the atomic writer");
  assert.match(verseService, /if \(!readerLayoutSelection\.ok\) \{[\s\S]{0,240}res\.status\(400\)/);
  assert.match(verseService, /requestedLayoutId: builder_config\.recipeLayout/);
});

test("the selection reaches the durable row through the EXISTING atomic writer only", () => {
  assert.match(verseService, /runtime_flags:\s+recipeRuntimeFlags/);
  assert.match(verseService, /runtimeFlags:\s+recipeRuntimeFlags/);
  assert.match(verseService, /\.\.\.readerLayoutRuntimeFlags\(\{/);
  // No second writer, no new RPC, no new table, no new route.
  assert.equal(verseService.includes("verse_reader_layouts"), false);
  assert.equal(verseModel.includes("set_reader_layout"), false);
  assert.equal(verseModel.includes("verse_reader_layouts"), false);
  assert.equal(/router\.[a-z]+\([^)]*reader[^)]*layout/i.test(verseController), false);
  // The recipe-instance service remains the single writer of instance rows and
  // learns nothing about layouts.
  assert.equal(recipeService.includes("layoutId"), false);
  assert.equal(recipeService.includes("readerLayout"), false);
});

test("the canonical Verse bootstrap projects the stored layout beside the presentation key", () => {
  assert.match(verseService, /out\.layoutKey\s+= projectRecipeStateLayout\(instance\)\.layoutKey;/);
  assert.match(verseService, /layoutKey: resolveChannelHubLayoutSelection\(\{ instance: recipeInstance \}\)\s*\n?\s*\?\? resolveReaderLayoutSelection\(\{ instance: recipeInstance \}\)/);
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
  assert.match(verseService, /defaultDesignStudioRuntimeFlagsForRecipeInstance\(\{/);
});

// ── 7. The frontend registry is fixed and fails closed ──────────────────────

test("the registry binds three STATIC imports and builds no specifier from data", () => {
  for (const name of ["ReaderInkArchiveRoot", "ReaderReadingRoomRoot", "ReaderBroadsheetRoot"]) {
    assert.ok(registry.includes(`import ${name}`), name);
  }
  const registryCode = registry.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  assert.equal(/import\s*\(/.test(registryCode), false, "no dynamic import");
  assert.equal(/localStorage|sessionStorage|document\.cookie|URLSearchParams|fetch\(|axios/.test(registryCode), false);
});

test("no layout root imports transport, runtime or persistence code", () => {
  for (const { name, source } of roots) {
    const code = source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    assert.equal(/from ["'].*axios/.test(code), false, `${name} imports axios`);
    assert.equal(/useReaderRuntime/.test(code), false, `${name} mounts the runtime`);
    assert.equal(/localStorage|sessionStorage|document\.cookie/.test(code), false, `${name} persists`);
    assert.equal(/recipeState|useVerse\(/.test(code), false, `${name} reads Verse context directly`);
  }
});

test("the host mounts the runtime exactly once, ABOVE layout resolution", () => {
  const hostCode = host.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  const mounts = hostCode.match(/useReaderRuntime\(\{/g) || [];
  assert.equal(mounts.length, 1, "exactly one runtime mount");
  const mountAt = hostCode.indexOf("useReaderRuntime({");
  const resolveAt = hostCode.indexOf("resolveReaderLayout(");
  assert.ok(mountAt > 0 && resolveAt > mountAt, "layout resolution happens below the runtime");
});

// ── 8. The Creator offers, and only for this recipe ─────────────────────────

test("the Creator reads the shared catalogue and never hardcodes a layout id", () => {
  assert.match(creator, /readerLayoutCatalog\.js/);
  assert.match(creator, /READER_LAYOUT_CATALOG\.map\(/);
  assert.equal(/["']reader\.layout\./.test(creator), false);
});

test("the Reader-only key can never leak into another recipe's payload", () => {
  assert.match(
    creator,
    /activeRecipe\?\.key === READER_LAYOUT_RECIPE_KEY && isRegisteredReaderLayoutId\(readerLayout\)\s*\?\s*\{ recipeLayout: readerLayout \}/,
  );
  assert.match(creator, /setReaderLayout\(READER_CANONICAL_LAYOUT\);/);
  assert.match(creator, /recipeKey === READER_LAYOUT_RECIPE_KEY \? \(\s*<section/);
});

test("the Creator carries the user-facing layout warning verbatim", () => {
  assert.match(
    creator,
    /Layout is chosen when the Verse is created and changes the structure of the Reader\./,
  );
  assert.match(creator, /Colours, type, and Reader surfaces remain editable in Design Studio\./);
});

test("the Creator persists nothing locally and invents no layout authority", () => {
  const creatorCode = creator.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  assert.equal(/localStorage|sessionStorage|document\.cookie|URLSearchParams/.test(creatorCode), false);
  assert.match(creatorCode, /axios\.post\("\/verses\/create", \{/);
});

process.stdout.write(`\nReader layout selection contract — ${passed} passed, ${failed} failed\n`);
if (failed) process.exit(1);
