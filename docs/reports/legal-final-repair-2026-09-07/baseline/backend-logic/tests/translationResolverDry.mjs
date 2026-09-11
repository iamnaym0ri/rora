#!/usr/bin/env node
// Translation Layer V1 — everything about the resolver that can be proven
// WITHOUT writing to the database.
//
// The live Phase 3 gate creates real, permanent Verses. This suite proves every
// deterministic part of the path first — plan validity, builder-config
// assembly, preset expansion, override precedence, operation shape — so that
// the live run is exercising integration and authority, not arithmetic.

import assert from "node:assert/strict";

import {
  buildReaderChoiceSpace,
  readerCatalogDefaults,
} from "../verseArch/translation/recipes/reader/index.mjs";
import { validatePlan } from "../verseArch/translation/core/planValidator.mjs";
import {
  discardOnFailure,
  expandPresentationOperations,
  resolvePlan,
  RESOLVER_STEP,
} from "../verseArch/translation/core/resolver.mjs";
import readerAdapter, {
  buildReaderBuilderConfig,
} from "../verseArch/translation/recipes/reader/index.mjs";
import { GATE_PLANS, bindGatePlan } from "../verseArch/translation/recipes/reader/gatePlans.mjs";
import { PLAN_KEYS } from "../verseArch/translation/core/planSchema.mjs";
import compilerFacade from "../verseArch/templateCompiler/index.cjs";
import { validateReaderLayoutSelection } from "../verseArch/reader/layoutSelection.js";

const { compileVersePayload } = compilerFacade;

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

const choiceSpace = buildReaderChoiceSpace();
const catalogDefaults = readerCatalogDefaults();
const hash = choiceSpace.contract.contractHash;

function validatedGatePlan(gatePlan) {
  const result = validatePlan(bindGatePlan(gatePlan, hash), choiceSpace);
  assert.equal(result.ok, true, `${gatePlan.key}: ${JSON.stringify(result.errors)}`);
  return result.plan;
}

// ----------------------------------------------------------- gate fixtures --

test("all three gate plans validate against the live choice space", () => {
  assert.equal(GATE_PLANS.length, 3);
  for (const gatePlan of GATE_PLANS) validatedGatePlan(gatePlan);
});

test("the three gate plans are genuinely separating", () => {
  const plans = GATE_PLANS.map(validatedGatePlan);
  const layouts = new Set(plans.map((plan) => plan.structure.layoutId));
  const presets = new Set(plans.map((plan) => plan.presentation.presetKey));
  const tones = new Set(plans.map((plan) => plan.structure.tone));
  const palettes = new Set(plans.map((plan) => plan.structure.heroPalette));
  assert.equal(layouts.size, 3, "three distinct layouts");
  assert.equal(presets.size, 3, "three distinct presets");
  assert.equal(tones.size, 3, "three distinct tones");
  assert.equal(palettes.size, 3, "three distinct palettes");
  // Every registered layout is exercised.
  assert.deepEqual([...layouts].sort(), choiceSpace.layouts.map((l) => l.id).sort());
});

test("the gate exercises none / one / several override strategies", () => {
  const counts = GATE_PLANS.map((gatePlan) => validatedGatePlan(gatePlan).presentation.overrides.length);
  assert.deepEqual(counts.sort(), [0, 1, 3]);
});

test("the gate exercises every coordinate value kind the plan allows", () => {
  const kinds = new Set();
  for (const gatePlan of GATE_PLANS) {
    for (const override of validatedGatePlan(gatePlan).presentation.overrides) {
      const coordinate = choiceSpace.coordinates.find((c) =>
        c.surfaceKey === override.surfaceKey && c.propertyKey === override.propertyKey);
      kinds.add(coordinate.kind);
    }
  }
  assert.deepEqual([...kinds].sort(), ["color", "fontFamily", "number", "paint"]);
});

test("fixtures carry no baked contract hash", () => {
  for (const gatePlan of GATE_PLANS) {
    assert.equal(gatePlan.plan.contractBinding.contractHash, null, `${gatePlan.key} pins a hash`);
  }
});

// ---------------------------------------------------- builder-config shape --

test("every gate plan compiles to a valid Reader payload", () => {
  for (const gatePlan of GATE_PLANS) {
    const plan = validatedGatePlan(gatePlan);
    const builderConfig = buildReaderBuilderConfig({
      plan,
      identity: gatePlan.identity,
      catalogDefaults,
    });
    const compiled = compileVersePayload("aesthetic_club", builderConfig, {
      enforceCreationEligibility: true,
    });
    assert.equal(compiled.valid, true, `${gatePlan.key}: ${JSON.stringify(compiled.errors)}`);
    assert.equal(compiled.payload.manifest.recipe.key, "reader");
    assert.equal(compiled.payload.manifest.recipe.mode.key, "archive");
  }
});

test("the builder config is assembled, never spread from the plan", () => {
  const gatePlan = GATE_PLANS[0];
  const plan = validatedGatePlan(gatePlan);
  const builderConfig = buildReaderBuilderConfig({
    plan,
    identity: gatePlan.identity,
    catalogDefaults,
  });
  // Nothing that lives only in the plan may appear as a builder key.
  for (const key of [...PLAN_KEYS.root, "curator", "works", "overrides", "presetKey", "layoutId"]) {
    assert.ok(!(key in builderConfig), `builder config leaked plan key "${key}"`);
  }
  // The identity fields are the human's, verbatim.
  assert.equal(builderConfig.name, gatePlan.identity.name);
  assert.equal(builderConfig.slug, gatePlan.identity.slug);
  assert.equal(builderConfig.privacy, gatePlan.identity.privacy);
});

test("the builder config carries the plan's structural choices", () => {
  for (const gatePlan of GATE_PLANS) {
    const plan = validatedGatePlan(gatePlan);
    const builderConfig = buildReaderBuilderConfig({
      plan,
      identity: gatePlan.identity,
      catalogDefaults,
    });
    assert.equal(builderConfig.recipeLayout, plan.structure.layoutId);
    assert.equal(builderConfig.tone, plan.structure.tone);
    assert.equal(builderConfig.hero.value, plan.structure.heroPalette);
    assert.equal(builderConfig.tagline, plan.content.tagline);
    assert.equal(builderConfig.description, plan.content.description);
  }
});

test("the layout survives the server's own creation-boundary authority", () => {
  for (const gatePlan of GATE_PLANS) {
    const plan = validatedGatePlan(gatePlan);
    const verdict = validateReaderLayoutSelection({
      archetypeKey: "editorial_journal",
      recipeKey: "reader",
      recipeVersion: "1",
      requestedLayoutId: plan.structure.layoutId,
    });
    assert.equal(verdict.ok, true, `${gatePlan.key}: ${verdict.code}`);
    assert.equal(verdict.layoutId, plan.structure.layoutId);
  }
});

test("catalog defaults match the Creator's own derivation for Reader", () => {
  assert.equal(catalogDefaults.styleProfile, "editorial");
  assert.equal(catalogDefaults.defaultSurface, "feed");
  assert.match(catalogDefaults.accentColor, /^#[0-9a-fA-F]{6}$/);
});

// ------------------------------------------------------- preset expansion ---

test("a preset with no overrides expands to exactly its own entries", () => {
  const gatePlan = GATE_PLANS[0];
  const plan = validatedGatePlan(gatePlan);
  assert.equal(plan.presentation.overrides.length, 0);
  const operations = expandPresentationOperations({ plan, choiceSpace });
  const preset = choiceSpace.presets.find((p) => p.presetKey === plan.presentation.presetKey);
  assert.equal(operations.length, preset.entries.length);
});

test("every emitted operation has the exact Design Studio shape", () => {
  for (const gatePlan of GATE_PLANS) {
    const plan = validatedGatePlan(gatePlan);
    for (const operation of expandPresentationOperations({ plan, choiceSpace })) {
      assert.deepEqual(Object.keys(operation).sort(), ["operation", "propertyKey", "scope", "value"]);
      assert.equal(operation.operation, "set");
      assert.deepEqual(Object.keys(operation.scope).sort(), ["kind", "surfaceKey"]);
      assert.equal(operation.scope.kind, "verse");
      assert.ok(
        choiceSpace.coordinates.some((c) =>
          c.surfaceKey === operation.scope.surfaceKey && c.propertyKey === operation.propertyKey),
        `operation targets unknown coordinate ${operation.scope.surfaceKey}.${operation.propertyKey}`,
      );
    }
  }
});

test("an override REPLACES the preset operation at the same coordinate", () => {
  const gatePlan = GATE_PLANS[2];
  const plan = validatedGatePlan(gatePlan);
  const preset = choiceSpace.presets.find((p) => p.presetKey === plan.presentation.presetKey);
  const operations = expandPresentationOperations({ plan, choiceSpace });

  // The three overrides all land on coordinates the preset already sets, so the
  // count must NOT grow.
  for (const override of plan.presentation.overrides) {
    assert.ok(
      preset.entries.some((e) =>
        e.surfaceKey === override.surfaceKey && e.propertyKey === override.propertyKey),
      `${override.surfaceKey}.${override.propertyKey} is not a preset coordinate`,
    );
  }
  assert.equal(operations.length, preset.entries.length);

  for (const override of plan.presentation.overrides) {
    const matching = operations.filter((op) =>
      op.scope.surfaceKey === override.surfaceKey && op.propertyKey === override.propertyKey);
    assert.equal(matching.length, 1, "coordinate emitted more than once");
    assert.deepEqual(matching[0].value, override.value, "override did not win");
  }
});

test("an override on a coordinate the preset inherits ADDS an operation", () => {
  const preset = choiceSpace.presets.find((p) => p.presetKey === "reader.preset.ivoryDossier.v1");
  const untouched = choiceSpace.coordinates.find((coordinate) =>
    coordinate.kind === "color"
    && !preset.entries.some((e) =>
      e.surfaceKey === coordinate.surfaceKey && e.propertyKey === coordinate.propertyKey));

  if (!untouched) return; // every coordinate is set by this preset; nothing to prove

  const result = validatePlan({
    ...bindGatePlan(GATE_PLANS[2], hash),
    presentation: {
      presetKey: "reader.preset.ivoryDossier.v1",
      overrides: [
        { surfaceKey: untouched.surfaceKey, propertyKey: untouched.propertyKey, value: "#123456" },
      ],
    },
  }, choiceSpace);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  const operations = expandPresentationOperations({ plan: result.plan, choiceSpace });
  assert.equal(operations.length, preset.entries.length + 1);
});

test("operation order is deterministic", () => {
  const plan = validatedGatePlan(GATE_PLANS[1]);
  const first = expandPresentationOperations({ plan, choiceSpace });
  const second = expandPresentationOperations({ plan, choiceSpace });
  assert.deepEqual(first, second);
  const keys = first.map((op) => `${op.scope.surfaceKey}.${op.propertyKey}`);
  assert.deepEqual(keys, [...keys].sort());
});

// -------------------------------------------------------- authority guard ---

test("the resolver refuses a plan that did not come from the validator", async () => {
  const impostor = JSON.parse(JSON.stringify(bindGatePlan(GATE_PLANS[0], hash)));
  const result = await resolvePlan({
    plan: impostor,
    identity: GATE_PLANS[0].identity,
    actor: { id: 1 },
    choiceSpace,
    catalogDefaults,
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, "plan_not_validated");
  assert.equal(result.verseId, null);
});

// ------------------------------------------ A4: discard on resolver failure --
// The whole point of workstream A: a generation that fails no longer leaves
// permanent litter. The positive path needs a created Verse, so the contract is
// proven on the helper that carries it; the live forced-failure matrix (A5)
// proves it end to end.

test("no Verse was created, so nothing is discarded", async () => {
  let called = 0;
  const result = await discardOnFailure({
    verseId: null, actor: { id: 50 }, discard: async () => { called += 1; return { ok: true }; },
  });
  assert.deepEqual(result, { attempted: false, ok: false });
  assert.equal(called, 0);
});

test("a non-numeric or non-positive verse id never reaches the authority", async () => {
  for (const verseId of [undefined, 0, -1, "abc", {}, NaN]) {
    let called = 0;
    const result = await discardOnFailure({
      verseId, actor: { id: 50 }, discard: async () => { called += 1; return { ok: true }; },
    });
    assert.equal(result.attempted, false, JSON.stringify(verseId));
    assert.equal(called, 0, JSON.stringify(verseId));
  }
});

test("a created Verse is discarded as a generation failure, by its owner", async () => {
  const seen = [];
  const result = await discardOnFailure({
    verseId: 321,
    actor: { id: 50 },
    detail: "presentation:design_studio_unavailable",
    discard: async (args) => { seen.push(args); return { ok: true, status: "discarded" }; },
  });
  assert.deepEqual(result, { attempted: true, ok: true, code: null });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].verseId, 321);
  assert.equal(seen[0].actorUserId, 50);
  assert.equal(seen[0].origin, "generation_failure");
  assert.equal(seen[0].detail, "presentation:design_studio_unavailable");
});

test("a REFUSED discard is reported, never silently swallowed", async () => {
  const result = await discardOnFailure({
    verseId: 321, actor: { id: 50 },
    discard: async () => ({ ok: false, code: "not_verse_owner" }),
  });
  assert.deepEqual(result, { attempted: true, ok: false, code: "not_verse_owner" });
});

test("a THROWING discard is contained — cleanup never replaces the real failure", async () => {
  const result = await discardOnFailure({
    verseId: 321, actor: { id: 50 },
    discard: async () => { throw new Error("db down"); },
  });
  assert.equal(result.attempted, true);
  assert.equal(result.ok, false);
  assert.equal(result.code, "discard_threw");
});

test("an unvalidated plan is refused BEFORE anything could be created or discarded", async () => {
  let called = 0;
  const result = await resolvePlan({
    plan: { structure: {}, presentation: {}, content: {} },
    identity: { name: "x", slug: "x", privacy: "invite_only" },
    actor: { id: 50 },
    adapter: readerAdapter,
    choiceSpace,
    discard: async () => { called += 1; return { ok: true }; },
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, "plan_not_validated");
  assert.equal(result.verseId, null);
  assert.equal(called, 0);
});

// -------------------------------- V2 doctrine: nothing is ever published ----
// "Generation furnishes the room; the user brings the work." These assertions
// are the code-level half of that: a resolver that cannot reach a publication
// call cannot publish, whatever a plan says.

test("no publication or feature authority is reachable from the Reader adapter", async () => {
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, resolve } = await import("node:path");
  const root = dirname(fileURLToPath(import.meta.url));
  const source = readFileSync(resolve(root, "../verseArch/translation/recipes/reader/index.mjs"), "utf8");

  // The V1 authorities that published or featured a Work. `mutateReaderWork` is
  // the typed work mutation (feature/archive/restore); `getReaderWorkProjection`
  // exists only to feed it. Neither may be reachable from the ADAPTER either —
  // moving the doctrine into an adapter would not make it less of a violation.
  for (const authority of ["mutateReaderWork", "getReaderWorkProjection"]) {
    assert.equal(source.includes(authority), false,
      `${authority} is still reachable from the resolver — V2 publishes nothing`);
  }
  // `createAestheticPost` DOES survive, because a Reader topic can only exist as
  // a work row. It must be CALLED exactly once, and only by the scaffold step.
  // (Its name also appears in the import and in prose; only the call matters.)
  const callSites = source.split("callHandler(createAestheticPost").length - 1;
  assert.equal(callSites, 1, "createAestheticPost must have exactly one call site");
  const scaffoldStart = source.indexOf("async function stepScaffold");
  const callSite = source.indexOf("callHandler(createAestheticPost");
  assert.ok(callSite > scaffoldStart, "the only call site must be inside stepScaffold");
});

test("the Reader scaffold step sends NO caption and owner-only visibility", async () => {
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, resolve } = await import("node:path");
  const root = dirname(fileURLToPath(import.meta.url));
  const source = readFileSync(resolve(root, "../verseArch/translation/recipes/reader/index.mjs"), "utf8");
  const step = source.slice(source.indexOf("async function stepScaffold"),
    source.indexOf("// ------------------------------------------------------------- the adapter --"));

  assert.equal(/caption\s*:/.test(step), false, "a scaffold entry has no body — no caption may be sent");
  // `private` IS the owner-only state at the column: the policy normalizes
  // `private` and `owner_only` to the same OWNER_ONLY semantic, but
  // `rora_posts_visibility_check` accepts only the former. Asserting the
  // WRITABLE value is what stops this regressing back to a 23514.
  assert.match(step, /visibility:\s*"private"/,
    "a scaffold draft must be owner-only at the column, or it is a published empty work");
  assert.equal(/visibility:\s*"owner_only"/.test(step), false,
    "`owner_only` is rejected by rora_posts_visibility_check — the gate found this live");
  assert.equal(/excerpt/.test(step), false, "an excerpt is authored content");
  assert.match(step, /featured:\s*false/);
});

test("the step vocabulary carries no publication step at all", () => {
  // Core owns two; the Reader adapter declares the rest, in order.
  assert.deepEqual(Object.values(RESOLVER_STEP), ["create", "presentation"]);
  assert.deepEqual(readerAdapter.steps.map((step) => step.key), ["identity", "scaffold"]);
});

test("a validated gate plan carries no authored content anywhere in it", () => {
  const forbidden = ["works", "posts", "messages", "body", "excerpt", "featured"];
  for (const gatePlan of GATE_PLANS) {
    const plan = validatedGatePlan(gatePlan);
    const walk = (value, path) => {
      if (value === null || typeof value !== "object") return;
      if (Array.isArray(value)) { value.forEach((v, i) => walk(v, `${path}/${i}`)); return; }
      for (const [key, child] of Object.entries(value)) {
        assert.equal(forbidden.includes(key), false, `${gatePlan.key}: ${path}/${key} is authored content`);
        walk(child, `${path}/${key}`);
      }
    };
    walk(plan, "");
  }
});

test("the gate exercises several / a few / no containers", () => {
  const counts = GATE_PLANS
    .map((gatePlan) => validatedGatePlan(gatePlan).content.scaffold.length)
    .sort((a, b) => a - b);
  assert.deepEqual(counts, [0, 3, 4],
    "an archive with no shelves must be exercised alongside ones that have them");
});

for (const run of queue) await run();

console.log(`\ntranslationResolverDry: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
