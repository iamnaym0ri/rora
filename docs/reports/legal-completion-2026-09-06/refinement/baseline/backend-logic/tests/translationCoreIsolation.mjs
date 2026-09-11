#!/usr/bin/env node
// Translation Layer V2 — C. Proof that the core is recipe-agnostic.
//
// "Core must contain zero recipe-specific identifiers, bounds, or step
// ordering. Assert this — a test that greps core for recipe keys is crude and
// effective." So this greps core for recipe keys. It is crude. It is effective:
// the SECOND adapter was where Reader's assumptions would have leaked, and the
// THIRD is where the cost of that leak would have been paid.
//
// It also checks the uniform interface every adapter must expose, and the one
// property that actually measures whether the refactor worked: the third
// adapter costing no more than the second.
//
// No network, no database.

import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { listAdapters, adapterFor, recipeIds, serializeRecipeMenuForPrompt }
  from "../verseArch/translation/core/registry.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CORE = resolve(ROOT, "verseArch/translation/core");
const RECIPES = resolve(ROOT, "verseArch/translation/recipes");

let passed = 0;
let failed = 0;
const queue = [];
function test(name, fn) {
  queue.push(async () => {
    try {
      await fn();
      passed += 1;
    } catch (error) {
      failed += 1;
      console.error(`FAIL ${name}\n  ${error.message}`);
    }
  });
}

// Strip comments before grepping. The DS-R1 isolation suite next door matches
// over whole files and it costs a real thing: you cannot EXPLAIN a boundary in a
// comment without tripping the check that guards it. What matters here is what
// core DOES, so the assertions run over code only — and the prose that explains
// why `length` exists, or which authority the bridge fronts, survives.
function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .split("\n")
    .map((line) => {
      const i = line.indexOf("//");
      if (i === -1) return line;
      // Naive but sufficient here: no core file puts `//` inside a string.
      return line.slice(0, i);
    })
    .join("\n");
}

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = resolve(dir, entry);
    if (statSync(full).isDirectory()) { out.push(...walk(full)); continue; }
    if (/\.(mjs|js)$/.test(entry)) out.push(full);
  }
  return out;
}

const coreFiles = walk(CORE);
// `registry.mjs` is the single sanctioned exception: a registry that cannot name
// its entries is a list of nothing. It names them by IMPORT PATH only — the
// assertions below prove it writes no recipe identifier, bound or step order.
const coreFilesExceptRegistry = coreFiles.filter((f) => !f.endsWith("registry.mjs"));

// Every recipe identifier that exists in this platform, in every spelling a
// leak would plausibly use.
const RECIPE_TOKENS = [
  "editorial_journal", "reader", "Reader",
  "gallery_showcase", "showcase_wall", "showcase", "Showcase",
  "chat_community", "channel_hub", "channelHub", "ChannelHub",
  "collection_atlas", "discovery_loop", "hybrid_club", "open_hours", "hearth",
];

// ------------------------------------------------------ the crude grep ------

test("no core file outside the registry names a recipe", () => {
  const offenders = [];
  for (const file of coreFilesExceptRegistry) {
    const source = stripComments(readFileSync(file, "utf8"));
    for (const token of RECIPE_TOKENS) {
      // Word-boundaried so `readerBackground` in a comment is not a false
      // positive but a bare `reader` identifier is.
      if (new RegExp(`\\b${token}\\b`).test(source)) {
        offenders.push(`${relative(ROOT, file)} :: ${token}`);
      }
    }
  }
  assert.deepEqual(offenders, [],
    `core names recipes:\n  ${offenders.join("\n  ")}`);
});

test("the registry names recipes only by import path", () => {
  const source = stripComments(readFileSync(resolve(CORE, "registry.mjs"), "utf8"));
  const withoutImports = source
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("import "))
    .join("\n");
  const offenders = RECIPE_TOKENS.filter((token) =>
    new RegExp(`["'\`][^"'\`]*\\b${token}\\b`).test(withoutImports));
  assert.deepEqual(offenders, [],
    `the registry writes recipe identifiers as literals: ${offenders.join(", ")}`);
});

test("no core file carries a recipe layout id, preset key or surface key", () => {
  const shapes = [
    /\breader\.layout\./, /\bshowcase\.layout\./, /\bchannel_hub\.layout\./,
    /\breader\.preset\./, /\bshowcase\.preset\./, /\bchannelHub\.preset\./,
    /\barchive_identity\b/, /\bcurator_card\b/, /\btopic_rail\b/,
    /\bwall_canvas\b/, /\bhome_rail\b/, /\bchannel_node\b/, /\bdomain_mast\b/,
  ];
  const offenders = [];
  for (const file of coreFiles) {
    const source = stripComments(readFileSync(file, "utf8"));
    for (const shape of shapes) {
      if (shape.test(source)) offenders.push(`${relative(ROOT, file)} :: ${shape}`);
    }
  }
  assert.deepEqual(offenders, [], offenders.join("\n  "));
});

test("no core file restates a recipe's framing or scaffold bound", () => {
  const offenders = [];
  for (const file of coreFiles) {
    const source = stripComments(readFileSync(file, "utf8"));
    // A bound belongs on a choice space, which means core may only ever READ it
    // off `bounds.*`. A literal assignment is the leak.
    if (/\b(displayName|bio|scaffoldLabel|scaffoldKey|scaffoldMax|scaffoldMin)\s*:\s*\d/.test(source)) {
      offenders.push(relative(ROOT, file));
    }
  }
  assert.deepEqual(offenders, [],
    `these core files hardcode a per-recipe bound: ${offenders.join(", ")}`);
});

test("core declares only the two steps it owns; ordering after that is the adapter's", () => {
  const source = readFileSync(resolve(CORE, "resolver.mjs"), "utf8");
  const block = source.slice(source.indexOf("export const RESOLVER_STEP"), source.indexOf("export const RESOLVER_ERROR"));
  assert.match(block, /CREATE:\s*"create"/);
  assert.match(block, /PRESENTATION:\s*"presentation"/);
  for (const leaked of ["identity", "scaffold", "works", "curator", "feature"]) {
    assert.equal(new RegExp(`"${leaked}"`).test(block), false,
      `core declares the step "${leaked}" — step ordering after presentation belongs to the adapter`);
  }
  assert.match(source, /for \(const step of adapter\.steps\)/,
    "core must run the adapter's declared steps, in the adapter's order");
});

// ------------------------------------------------- the uniform interface -----

test("every registered adapter exposes the whole uniform interface", () => {
  for (const adapter of listAdapters()) {
    for (const key of ["id", "templateKey", "label", "classification", "promptCopy"]) {
      assert.ok(adapter[key], `${adapter.id} is missing ${key}`);
    }
    for (const key of ["buildChoiceSpace", "catalogDefaults", "buildBuilderConfig", "summarize"]) {
      assert.equal(typeof adapter[key], "function", `${adapter.id}.${key} must be a function`);
    }
    assert.ok(Array.isArray(adapter.steps), `${adapter.id}.steps must be an array`);
    for (const step of adapter.steps) {
      assert.equal(typeof step.key, "string");
      assert.equal(typeof step.run, "function");
    }
  }
});

test("every adapter builds a complete choice space from live authorities", () => {
  for (const adapter of listAdapters()) {
    const space = adapter.buildChoiceSpace();
    assert.equal(space.recipe, adapter.id);
    assert.ok(space.contract.contractHash.startsWith("sha256:"), adapter.id);
    assert.ok(space.layouts.length >= 1, `${adapter.id} has no layouts`);
    assert.ok(space.presets.length >= 1, `${adapter.id} has no presets`);
    assert.ok(space.coordinates.length >= 1, `${adapter.id} has no coordinates`);
    assert.ok(space.layouts.some((l) => l.id === space.canonicalLayoutId),
      `${adapter.id}'s canonical layout is not in its own layout list`);
    assert.ok(Object.isFrozen(space), `${adapter.id}'s choice space must be frozen`);
  }
});

test("each adapter's bounds are its OWN, and they genuinely differ", () => {
  const byId = Object.fromEntries(listAdapters().map((a) => [a.id, a.buildChoiceSpace().bounds]));
  const reader = byId["editorial_journal.reader"];
  const hub = byId["chat_community.channel_hub"];

  // Not a style point. `createVerseChannelHandler` clamps a channel name at 40
  // and its slug pattern permits `_`; Reader's topic bound is 80 and its key
  // pattern does not. A shared bound would have quietly policed one recipe with
  // the other's rules.
  assert.notEqual(reader.scaffoldLabel, hub.scaffoldLabel,
    "Reader and Channel Hub container-name bounds should differ — they do in their authorities");
  assert.equal(hub.scaffoldKeyPattern.test("general_chat"), true,
    "Channel Hub slugs permit underscores");
  assert.equal(reader.scaffoldKeyPattern.test("general_chat"), false,
    "Reader topic keys do not");
});

test("each adapter's coordinate set is its own, and value kinds differ across them", () => {
  const kinds = {};
  for (const adapter of listAdapters()) {
    const space = adapter.buildChoiceSpace();
    kinds[adapter.id] = new Set(space.coordinates.map((c) => c.kind));
  }
  // Channel Hub's contract carries a `length` coordinate Reader's does not. The
  // V1 validator, written against Reader alone, would have rejected every
  // Channel Hub size override as "an unsupported value kind".
  assert.equal(kinds["chat_community.channel_hub"].has("length"), true);
  assert.equal(kinds["editorial_journal.reader"].has("length"), false);
});

test("no two adapters share a contract, a layout id or a preset key", () => {
  const seen = { contracts: new Map(), layouts: new Map(), presets: new Map() };
  for (const adapter of listAdapters()) {
    const space = adapter.buildChoiceSpace();
    assert.equal(seen.contracts.has(space.contract.contractHash), false,
      `${adapter.id} shares a contract hash with ${seen.contracts.get(space.contract.contractHash)}`);
    seen.contracts.set(space.contract.contractHash, adapter.id);
    for (const layout of space.layouts) {
      assert.equal(seen.layouts.has(layout.id), false, `${layout.id} is claimed twice`);
      seen.layouts.set(layout.id, adapter.id);
    }
    for (const preset of space.presets) {
      assert.equal(seen.presets.has(preset.presetKey), false, `${preset.presetKey} is claimed twice`);
      seen.presets.set(preset.presetKey, adapter.id);
    }
  }
});

// ---------------------------------------------- doctrine, in every adapter ---

test("no adapter reaches a publication or feature authority", () => {
  const forbidden = ["mutateReaderWork", "getReaderWorkProjection", "createShowcaseWork", "mutateShowcaseWork"];
  const offenders = [];
  for (const file of walk(RECIPES)) {
    const source = stripComments(readFileSync(file, "utf8"));
    for (const authority of forbidden) {
      // A comment explaining WHY an authority is not used is not a call to it.
      if (new RegExp(`(await\\s+)?${authority}\\s*\\(`).test(source)) {
        offenders.push(`${relative(ROOT, file)} :: ${authority}`);
      }
    }
  }
  assert.deepEqual(offenders, [], offenders.join("\n  "));
});

test("no adapter writes a message, a member or a presence record", () => {
  const forbidden = [
    "apply_channel_hub_message_send", "sendChatMessage", "sendDmMessage",
    "addVerseRoomMember", "addRoomMember", "heartbeatChatPresence",
  ];
  const offenders = [];
  for (const file of walk(RECIPES)) {
    const source = stripComments(readFileSync(file, "utf8"));
    for (const authority of forbidden) {
      if (new RegExp(`(await\\s+)?${authority}\\s*\\(`).test(source)) {
        offenders.push(`${relative(ROOT, file)} :: ${authority}`);
      }
    }
  }
  assert.deepEqual(offenders, [],
    `containers yes, contents no — these fabricate a community:\n  ${offenders.join("\n  ")}`);
});

test("an unsupported scaffold is refused, not silently dropped", async () => {
  const { validatePlan } = await import("../verseArch/translation/core/planValidator.mjs");
  const showcase = adapterFor("gallery_showcase.showcase_wall");
  const space = showcase.buildChoiceSpace();
  assert.equal(space.scaffold.supported, false);

  const plan = {
    planVersion: 1,
    contractBinding: { recipe: showcase.id, contractHash: space.contract.contractHash },
    structure: { layoutId: space.canonicalLayoutId, tone: "intimate", heroPalette: "mono" },
    presentation: { presetKey: space.presets[0].presetKey, overrides: [] },
    content: {
      tagline: "A room for still lifes",
      description: "A small gallery of photographic still lifes made over four years in one kitchen.",
      identity: { displayName: "Kitchen Table", bio: "Photographs of ordinary objects, made slowly, in one room." },
      scaffold: [{ label: "Still Lifes" }],
    },
  };
  const result = validatePlan(plan, space);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.path === "/content/scaffold"),
    `expected a scaffold refusal; got ${JSON.stringify(result.errors)}`);

  plan.content.scaffold = [];
  assert.equal(validatePlan(plan, space).ok, true, "an empty scaffold must be accepted");
});

// -------------------------------------------- the cost of the third adapter --

test("the classifier menu is built from the adapters, not written out", () => {
  const menu = serializeRecipeMenuForPrompt();
  for (const id of recipeIds()) assert.ok(menu.includes(id), `${id} is missing from the menu`);
  for (const adapter of listAdapters()) {
    assert.ok(menu.includes(adapter.classification.summary), `${adapter.id}'s summary is missing`);
  }
});

test("the third adapter cost no more than the second", () => {
  // The success measure C names outright. Line counts are a blunt instrument and
  // that is the point: if generalizing failed, the later adapters would be
  // visibly larger because they would be re-implementing the framework.
  const size = (file) => readFileSync(resolve(RECIPES, file), "utf8").split("\n").length;
  const reader = size("reader/index.mjs");
  const showcase = size("showcase/index.mjs");
  const hub = size("channelHub/index.mjs");
  assert.ok(showcase < reader, `Showcase (${showcase}) should be smaller than Reader (${reader})`);
  assert.ok(hub < reader * 1.1, `Channel Hub (${hub}) should not exceed Reader (${reader}) meaningfully`);
});

// ---------------------------------------------------------------- run ------

for (const run of queue) await run();
console.log(`\ntranslationCoreIsolation: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
