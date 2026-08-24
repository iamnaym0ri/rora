#!/usr/bin/env node
// Variant Reachability Audit — the standing offline suite.
//
// Three jobs, none of which cost a model call or touch a database:
//
//   1. COVERAGE. The directed-description catalog is diffed against the LIVE
//      choice space. A new layout, preset or coordinate with no directed test
//      fails this suite. That is the mechanism that keeps the audit honest as
//      the variant space grows — an audit that silently stops covering the
//      thing it audits is worse than no audit at all.
//
//   2. THE REJECTION CORPUS, as a regression suite. Every case carries the
//      verdict it is supposed to get. A future change to the contrast validator
//      that re-breaks a fixed case, or that starts admitting a genuinely
//      illegible pair, fails here rather than in production.
//
//   3. PLAN-VALIDATOR RANGE. Every coordinate's full declared range is walked
//      and must be accepted. A value the contract permits and the plan
//      validator refuses is a translation-layer bug by definition.
//
// Run: node tests/variantReachabilityCorpus.mjs

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { listAdapters } from "../verseArch/translation/core/registry.mjs";
import { validatePlan } from "../verseArch/translation/core/planValidator.mjs";
import {
  serializeChoiceSpaceForPrompt,
  serializeCoordinatesForPrompt,
  serializePresetForPrompt,
} from "../verseArch/translation/core/choiceSpace.mjs";
import { parseValueForSchema } from "../verseArch/designStudio/core/logic/valueSchema.mjs";
import { getPresentationProperty } from "../verseArch/designStudio/core/logic/presentationCapabilitySchema.mjs";
import {
  contractForChoiceSpace,
  judgeGeneratedPlan,
  judgePresentation,
  operationsForPlan,
} from "./support/variantAuditProbe.mjs";
import { describeRepair } from "../verseArch/translation/core/presentationRepair.mjs";
import {
  DESCRIPTION_NOISE_FLOOR,
  MISSING_FRAGMENT_MAX,
  usableFragment,
} from "../verseArch/translation/core/planner.mjs";
import { GENERATED_DESCRIPTION_NOISE_FLOOR } from "../../rora-frontend/src/pages/verseGenerateLogic.js";
import compilerFacade from "../verseArch/templateCompiler/index.cjs";
import {
  COORDINATE_DESCRIPTIONS,
  LAYOUT_DESCRIPTIONS,
  PRESET_DESCRIPTIONS,
  COORDINATE_EXPECTED_VALUE,
  SUFFICIENCY_CORPUS,
  SUBJECTS,
} from "./support/variantAuditCatalog.mjs";

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${name}\n  ${error.message}`);
  }
}

const SPACES = listAdapters().map((adapter) => ({
  adapter,
  choiceSpace: adapter.buildChoiceSpace(),
}));
for (const entry of SPACES) entry.contract = contractForChoiceSpace(entry.choiceSpace);

const { listBuilderCatalog } = compilerFacade;

// ─────────────────────────────────────────────── 1. coverage ────────────────

test("every recipe has a directed subject", () => {
  const live = SPACES.map((entry) => entry.adapter.id).sort();
  assert.deepEqual(Object.keys(SUBJECTS).sort(), live);
});

test("the Describe-it overlay uses the planner's real description noise floor", () => {
  assert.equal(GENERATED_DESCRIPTION_NOISE_FLOOR, DESCRIPTION_NOISE_FLOOR);
});

test("the translation registry covers every recipe open in the manual Creator", () => {
  const catalog = listBuilderCatalog();
  const manual = (catalog.archetypes || []).flatMap((archetype) =>
    (archetype.recipes || []).map((recipe) => `${archetype.key}.${recipe.key}`)).sort();
  const generated = SPACES.map((entry) => entry.adapter.id).sort();
  assert.deepEqual(generated, manual);
});

test("every generated recipe has a curated owner-facing selection reason", () => {
  for (const { adapter } of SPACES) {
    assert.ok(
      typeof adapter.classification?.ownerReason === "string"
        && adapter.classification.ownerReason.length >= 20,
      `${adapter.id} has no usable owner-facing reason`,
    );
  }
});

test("every live layout has exactly one directed description", () => {
  const live = SPACES.flatMap((entry) => entry.choiceSpace.layouts.map((l) => l.id)).sort();
  const catalogued = Object.keys(LAYOUT_DESCRIPTIONS).sort();
  assert.deepEqual(catalogued, live,
    `directed layout coverage drifted.\n  live:      ${live.join(", ")}\n  catalogued: ${catalogued.join(", ")}`);
});

test("every live preset has exactly one directed description", () => {
  const live = SPACES.flatMap((entry) => entry.choiceSpace.presets.map((p) => p.presetKey)).sort();
  const catalogued = Object.keys(PRESET_DESCRIPTIONS).sort();
  assert.deepEqual(catalogued, live,
    `directed preset coverage drifted.\n  live:      ${live.join(", ")}\n  catalogued: ${catalogued.join(", ")}`);
});

test("every live coordinate has exactly one directed description", () => {
  const live = [...new Set(SPACES.flatMap((entry) =>
    entry.choiceSpace.coordinates.map((c) => `${c.surfaceKey}.${c.propertyKey}`)))].sort();
  const catalogued = Object.keys(COORDINATE_DESCRIPTIONS).sort();
  assert.deepEqual(catalogued, live,
    `directed coordinate coverage drifted.\n  live:      ${live.join(", ")}\n  catalogued: ${catalogued.join(", ")}`);
});

test("every expected coordinate value is legal for its own coordinate", () => {
  const bad = [];
  for (const [id, expected] of Object.entries(COORDINATE_EXPECTED_VALUE)) {
    const [surfaceKey, propertyKey] = id.split(".");
    const coordinate = SPACES
      .flatMap((entry) => entry.choiceSpace.coordinates)
      .find((c) => c.surfaceKey === surfaceKey && c.propertyKey === propertyKey);
    if (!coordinate) { bad.push(`${id} is not a live coordinate`); continue; }
    if (coordinate.kind === "fontFamily" && !coordinate.values.includes(expected)) {
      bad.push(`${id} cannot take "${expected}" — its own list is ${coordinate.values.join(", ")}`);
    }
    if ((coordinate.kind === "number" || coordinate.kind === "length")
      && (expected < coordinate.min || expected > coordinate.max)) {
      bad.push(`${id}=${expected} is outside ${coordinate.min}-${coordinate.max}`);
    }
  }
  assert.deepEqual(bad, []);
});

test("no directed description names the identifier it is meant to select", () => {
  const offenders = [];
  for (const [id, text] of [
    ...Object.entries(LAYOUT_DESCRIPTIONS),
    ...Object.entries(PRESET_DESCRIPTIONS),
    ...Object.entries(COORDINATE_DESCRIPTIONS),
  ]) {
    if (text.includes(id)) offenders.push(id);
  }
  assert.deepEqual(offenders, [], `a description that quotes its own identifier tests string copying: ${offenders.join(", ")}`);
});

// ────────────────────────────────── 2. the rejection corpus ─────────────────

// Every shipped preset, applied with no overrides, is the floor. A preset that
// blocks is a product defect, not an owner mistake, and the audit must notice
// on the day it appears.
test("all 24 shipped presets resolve without a blocking diagnostic", () => {
  const blocked = [];
  for (const { choiceSpace, contract } of SPACES) {
    for (const preset of choiceSpace.presets) {
      const verdict = judgePresentation({
        contract,
        operations: operationsForPlan({ preset }),
      });
      if (verdict.blocking) blocked.push(preset.presetKey);
    }
  }
  assert.deepEqual(blocked, []);
  const total = SPACES.reduce((sum, entry) => sum + entry.choiceSpace.presets.length, 0);
  assert.equal(total, 24, `preset count moved to ${total}; re-pin this figure deliberately`);
});

const preset = (recipeId, presetKey) => {
  const entry = SPACES.find((candidate) => candidate.adapter.id === recipeId);
  return { entry, preset: entry.choiceSpace.presets.find((p) => p.presetKey === presetKey) };
};

// Each case states the verdict it must get and WHY, so a future change that
// flips one has to argue with the reason rather than edit a number.
const CORPUS = Object.freeze([
  {
    id: "reader/paper-preset/deep-green-page",
    reason: "Ivory Dossier's ink is tuned for a pale page; a deep green page really is illegible under it.",
    recipe: "editorial_journal.reader",
    presetKey: "reader.preset.ivoryDossier.v1",
    overrides: [{ surfaceKey: "reader_shell", propertyKey: "readerBackground", value: "#12351F" }],
    expect: "blocked",
  },
  {
    id: "reader/paper-preset/deep-green-page-with-matching-name",
    reason: "The same page colour is fine once the foreground that reads on it moves with it.",
    recipe: "editorial_journal.reader",
    presetKey: "reader.preset.ivoryDossier.v1",
    overrides: [
      { surfaceKey: "reader_shell", propertyKey: "readerBackground", value: "#12351F" },
      { surfaceKey: "archive_identity", propertyKey: "displayNameColor", value: "#F3F1E7" },
    ],
    expect: "ready",
  },
  {
    id: "reader/unjudged-bed/any-colour-passes",
    reason: "topic_rail.railBackground carries no declared foreground, so nothing checks it. "
      + "Recorded as a corpus case because the SILENCE is the finding.",
    recipe: "editorial_journal.reader",
    presetKey: "reader.preset.highLegibility.v1",
    overrides: [{ surfaceKey: "topic_rail", propertyKey: "railBackground", value: "#FFFF00" }],
    expect: "ready",
  },
  {
    id: "showcase/white-cube/white-wall-keeps-dark-titles",
    reason: "White Cube already pairs a light wall with dark headings; leaving it alone must pass.",
    recipe: "gallery_showcase.showcase_wall",
    presetKey: "showcase.preset.whiteCube.v1",
    overrides: [],
    expect: "ready",
  },
  {
    id: "showcase/white-cube/pale-heading-on-pale-wall",
    reason: "A pale heading on White Cube's pale wall is a genuine readability failure.",
    recipe: "gallery_showcase.showcase_wall",
    presetKey: "showcase.preset.whiteCube.v1",
    overrides: [{ surfaceKey: "works_heading", propertyKey: "worksTitleColor", value: "#E8E8E8" }],
    expect: "blocked",
  },
  {
    id: "showcase/wall-override-hits-three-headings-at-once",
    reason: "wall_canvas.wallBackground is the bed for three separate headings, so one edit "
      + "invalidates three relationships the operation never mentioned.",
    recipe: "gallery_showcase.showcase_wall",
    presetKey: "showcase.preset.nocturneGallery.v1",
    overrides: [{ surfaceKey: "wall_canvas", propertyKey: "wallBackground", value: "#D8D4CC" }],
    expect: "blocked",
    expectFailingForegrounds: [
      "featuring_heading.featuringTitleColor",
      "verse_identity.verseTitleColor",
      "works_heading.worksTitleColor",
    ],
  },
  {
    id: "hub/preset-gradient-bed-resolves",
    reason: "Ember Court ships a two-stop gradient on the hub background. The whole-field lower "
      + "bound must clear it, or a shipped preset would be unusable.",
    recipe: "chat_community.channel_hub",
    presetKey: "channelHub.preset.emberCourt.v1",
    overrides: [],
    expect: "ready",
  },
  {
    id: "hub/two-beds-one-foreground",
    reason: "The mast title reads on the wide hub bed AND the compact bed. Both must be judged, "
      + "and the owner-facing worst case is the WORSE of the two, not whichever is found first.",
    recipe: "chat_community.channel_hub",
    presetKey: "channelHub.preset.basalt.v1",
    overrides: [
      { surfaceKey: "verse_shell", propertyKey: "hubBackground", value: { mode: "solid", color: "#2A2A2A" } },
      { surfaceKey: "verse_shell", propertyKey: "compactBackground", value: "#6E6E6E" },
      { surfaceKey: "domain_mast", propertyKey: "verseTitleColor", value: "#7A7A7A" },
    ],
    expect: "blocked",
    expectRawObservationsFor: { coordinate: "domain_mast.verseTitleColor", atLeast: 2 },
  },
  {
    id: "hub/kiosk/untouched",
    reason: "The maximum-legibility preset is the one that must never block.",
    recipe: "chat_community.channel_hub",
    presetKey: "channelHub.preset.kiosk.v1",
    overrides: [],
    expect: "ready",
  },
]);

for (const entry of CORPUS) {
  test(`corpus: ${entry.id} -> ${entry.expect}`, () => {
    const { entry: space, preset: chosen } = preset(entry.recipe, entry.presetKey);
    const verdict = judgePresentation({
      contract: space.contract,
      operations: operationsForPlan({ preset: chosen, overrides: entry.overrides }),
    });
    assert.equal(
      verdict.blocking ? "blocked" : "ready",
      entry.expect,
      `${entry.reason}\n  diagnostics: ${JSON.stringify(verdict.diagnostics.map((d) =>
        `${d.surfaceKey}.${d.propertyKey} ${d.detail?.measuredRatio}/${d.detail?.requiredRatio}`))}`,
    );
    if (entry.expectFailingForegrounds) {
      const seen = [...new Set(verdict.rawDiagnostics
        .filter((d) => d.severity === "error")
        .map((d) => `${d.surfaceKey}.${d.propertyKey}`))].sort();
      assert.deepEqual(seen, [...entry.expectFailingForegrounds].sort());
    }
    if (entry.expectRawObservationsFor) {
      const { coordinate, atLeast } = entry.expectRawObservationsFor;
      const count = verdict.rawDiagnostics.filter((d) =>
        `${d.surfaceKey}.${d.propertyKey}` === coordinate && d.severity === "error").length;
      assert.ok(count >= atLeast,
        `expected at least ${atLeast} raw observations on ${coordinate}, saw ${count}`);
    }
  });
}

// A foreground that fails on two different beds is TWO facts. The service used
// to collapse them by `code:surface:property` and keep whichever arrived first,
// reporting 3.34:1 on the wide bed while suppressing 1.19:1 on the compact one.
// Both must survive to the caller, or every repair computed from the reported
// ratio is computed against the wrong bed.
test("both beds of a two-bed failure survive deduplication", () => {
  const { entry: space, preset: chosen } = preset("chat_community.channel_hub", "channelHub.preset.basalt.v1");
  const verdict = judgePresentation({
    contract: space.contract,
    operations: operationsForPlan({
      preset: chosen,
      overrides: [
        { surfaceKey: "verse_shell", propertyKey: "hubBackground", value: { mode: "solid", color: "#2A2A2A" } },
        { surfaceKey: "verse_shell", propertyKey: "compactBackground", value: "#6E6E6E" },
        { surfaceKey: "domain_mast", propertyKey: "verseTitleColor", value: "#7A7A7A" },
      ],
    }),
  });
  const mast = verdict.diagnostics.filter((entry) =>
    `${entry.surfaceKey}.${entry.propertyKey}` === "domain_mast.verseTitleColor");
  const beds = mast.map((entry) => entry.detail?.background?.propertyKey).sort();
  assert.deepEqual(beds, ["compactBackground", "hubBackground"]);
  const worst = Math.min(...mast.map((entry) => entry.detail.measuredRatio));
  assert.ok(worst < 1.5, `the worse of the two beds must reach the caller, saw ${worst}`);
});

// ───────────────────────── A — repair, don't discard ────────────────────────

const REPAIR_CORPUS = Object.freeze([
  {
    id: "repair/audit-survivor",
    reason: "The one plan the audit's post-repair run still lost. Repair is what closes it.",
    recipe: "gallery_showcase.showcase_wall",
    presetKey: "showcase.preset.paperArchive.v1",
    overrides: [{ surfaceKey: "featuring_heading", propertyKey: "featuringTitleColor", value: "#FFAA00" }],
    expectRepairedTo: "ready",
    expectMoved: ["featuring_heading.featuringTitleColor"],
  },
  {
    id: "repair/bed-override-moves-the-text-not-the-bed",
    reason: "'A deep green page' is what the description asked for. The bed must survive "
      + "the repair and the preset's ink must be the thing that moves.",
    recipe: "editorial_journal.reader",
    presetKey: "reader.preset.ivoryDossier.v1",
    overrides: [{ surfaceKey: "reader_shell", propertyKey: "readerBackground", value: "#12351F" }],
    expectRepairedTo: "ready",
    expectMoved: ["archive_identity.displayNameColor"],
    expectUnmoved: ["reader_shell.readerBackground"],
  },
  {
    id: "repair/one-bed-three-foregrounds",
    reason: "Moving the wall invalidates three headings the operation never mentioned. "
      + "All three must be walked to the floor, not just the first.",
    recipe: "gallery_showcase.showcase_wall",
    presetKey: "showcase.preset.nocturneGallery.v1",
    overrides: [{ surfaceKey: "wall_canvas", propertyKey: "wallBackground", value: "#D8D4CC" }],
    expectRepairedTo: "ready",
    expectMoved: [
      "featuring_heading.featuringTitleColor",
      "verse_identity.verseTitleColor",
      "works_heading.worksTitleColor",
    ],
    expectUnmoved: ["wall_canvas.wallBackground"],
  },
  {
    id: "repair/two-beds-one-foreground",
    reason: "A foreground on two beds must be repaired against BOTH, or the repair "
      + "clears the wide bed and still fails on the phone.",
    recipe: "chat_community.channel_hub",
    presetKey: "channelHub.preset.basalt.v1",
    overrides: [
      { surfaceKey: "verse_shell", propertyKey: "hubBackground", value: { mode: "solid", color: "#2A2A2A" } },
      { surfaceKey: "verse_shell", propertyKey: "compactBackground", value: "#6E6E6E" },
      { surfaceKey: "domain_mast", propertyKey: "verseTitleColor", value: "#7A7A7A" },
    ],
    expectRepairedTo: "ready",
    // BOTH foregrounds that land on the moved compact bed, not just the one the
    // case was written about. The stage title clears the wide bed and fails the
    // compact one at 4.46:1, which is exactly the second-bed observation the
    // audit's dedupe fix stopped suppressing.
    expectMoved: ["domain_mast.verseTitleColor", "stage.channelTitleColor"],
    expectUnmoved: ["verse_shell.hubBackground", "verse_shell.compactBackground"],
  },
]);

for (const entry of REPAIR_CORPUS) {
  test(`repair: ${entry.id} -> ${entry.expectRepairedTo}`, () => {
    const { entry: space, preset: chosen } = preset(entry.recipe, entry.presetKey);
    const verdict = judgeGeneratedPlan({
      contract: space.contract,
      choiceSpace: space.choiceSpace,
      preset: chosen,
      overrides: entry.overrides,
    });
    assert.equal(verdict.blocking, true, "this case is supposed to block before repair");
    assert.equal(
      verdict.blockingAfterRepair ? "blocked" : "ready",
      entry.expectRepairedTo,
      `${entry.reason}\n  unrepaired: ${JSON.stringify(verdict.unrepaired)}`,
    );
    const moved = verdict.repairs.map((repair) => repair.coordinate).sort();
    assert.deepEqual(moved, [...entry.expectMoved].sort());
    for (const untouched of entry.expectUnmoved || []) {
      assert.ok(!moved.includes(untouched), `${untouched} was repaired; the bed must never move`);
    }
    // No threshold moved: every repair cleared the floor the contract demanded.
    for (const repair of verdict.repairs) {
      assert.ok(repair.measuredAfter + 1e-9 >= repair.requiredRatio,
        `${repair.coordinate} repaired to ${repair.measuredAfter}, below its ${repair.requiredRatio} floor`);
      assert.ok(repair.measuredAfter > repair.measuredBefore,
        `${repair.coordinate} did not actually improve`);
    }
  });
}

test("no shipped preset ever needs a repair", () => {
  const needed = [];
  for (const { choiceSpace, contract } of SPACES) {
    for (const chosen of choiceSpace.presets) {
      const verdict = judgeGeneratedPlan({ contract, choiceSpace, preset: chosen, overrides: [] });
      if (verdict.repairs.length > 0 || verdict.blocking) needed.push(chosen.presetKey);
    }
  }
  assert.deepEqual(needed, [], "a preset repairing itself would hide a platform defect");
});

test("a repair explains itself in one plain sentence", () => {
  const { entry: space, preset: chosen } = preset("editorial_journal.reader", "reader.preset.ivoryDossier.v1");
  const verdict = judgeGeneratedPlan({
    contract: space.contract,
    choiceSpace: space.choiceSpace,
    preset: chosen,
    overrides: [{ surfaceKey: "reader_shell", propertyKey: "readerBackground", value: "#12351F" }],
  });
  const sentence = describeRepair(verdict.repairs[0]);
  assert.match(sentence, /^The .+ was (deepened|lightened) slightly so it stays readable on the .+\.$/);
  // No identifier, no hex, no ratio — the owner is told what happened, not shown
  // the contract.
  assert.ok(!/#[0-9A-F]{6}|[a-z]+\.[a-z]+[A-Z]|\d\.\d/.test(sentence), sentence);
});

// ──────────────────────── the contrast constraint is offered ────────────────

test("every declared contrast relationship reaches the choice space", () => {
  const missing = [];
  for (const { choiceSpace, contract } of SPACES) {
    const declared = [];
    for (const surface of contract.presentation.surfaces) {
      for (const property of surface.properties || []) {
        if (property.accessibility?.contrastAgainst) {
          declared.push(`${surface.surfaceKey}.${property.propertyKey}`);
        }
      }
    }
    for (const pair of contract.presentation.responsiveApplicability?.contrastPairs || []) {
      declared.push(`${pair.foreground.surfaceKey}.${pair.foreground.propertyKey}`);
    }
    for (const id of new Set(declared)) {
      const coordinate = choiceSpace.coordinates.find((c) => `${c.surfaceKey}.${c.propertyKey}` === id);
      if (!coordinate || coordinate.readsOn.length === 0) missing.push(`${choiceSpace.recipe} ${id}`);
    }
  }
  assert.deepEqual(missing, []);
});

test("a coordinate that is somebody's bed says so", () => {
  const missing = [];
  for (const { choiceSpace } of SPACES) {
    for (const coordinate of choiceSpace.coordinates) {
      for (const bed of coordinate.readsOn) {
        const target = choiceSpace.coordinates.find((c) =>
          c.surfaceKey === bed.surfaceKey && c.propertyKey === bed.propertyKey);
        const named = target?.bedFor.some((entry) =>
          entry.surfaceKey === coordinate.surfaceKey && entry.propertyKey === coordinate.propertyKey);
        if (!named) missing.push(`${bed.surfaceKey}.${bed.propertyKey} does not name ${coordinate.propertyKey}`);
      }
    }
  }
  assert.deepEqual(missing, []);
});

test("the serialized prompt states every contrast constraint and promises no gradient", () => {
  for (const { choiceSpace } of SPACES) {
    const text = serializeChoiceSpaceForPrompt(choiceSpace);
    for (const coordinate of choiceSpace.coordinates) {
      if (coordinate.readsOn.length === 0 && coordinate.bedFor.length === 0) continue;
      const line = text.split("\n").findIndex((entry) =>
        entry.includes(`  ${coordinate.surfaceKey}.${coordinate.propertyKey} —`));
      assert.ok(line >= 0, `${coordinate.propertyKey} is not in the prompt`);
      assert.ok(text.split("\n")[line + 1]?.includes("CONTRAST:"),
        `${coordinate.surfaceKey}.${coordinate.propertyKey} carries a contrast constraint the prompt does not state`);
    }
    // The plan validator refuses a gradient from a generated plan and the
    // structure schema cannot express one. The prompt must not invite it.
    assert.ok(!text.includes("linear_gradient"),
      "the prompt advertises a gradient the plan validator refuses");
    assert.ok(text.length < 6000, `prompt block is ${text.length} chars — too heavy`);
  }
});

// ────────────────── D — the model can see what it is choosing ───────────────

test("the chosen preset is spelled out with every value it sets and inherits", () => {
  for (const { choiceSpace } of SPACES) {
    for (const chosen of choiceSpace.presets) {
      const text = serializePresetForPrompt(choiceSpace, chosen.presetKey);
      // Every coordinate is accounted for: set with its value, or named as left
      // at the recipe base. Silence about a coordinate is what made "something
      // the preset does not already give" unanswerable.
      for (const coordinate of choiceSpace.coordinates) {
        const id = `${coordinate.surfaceKey}.${coordinate.propertyKey}`;
        assert.ok(text.includes(id), `${chosen.presetKey} says nothing about ${id}`);
      }
      for (const entry of chosen.entries) {
        assert.ok(text.includes(JSON.stringify(entry.value)),
          `${chosen.presetKey} does not show the value it sets for ${entry.propertyKey}`);
      }
    }
  }
});

test("splitting the call is cheaper than serializing every preset", () => {
  for (const { choiceSpace } of SPACES) {
    const shape = serializeChoiceSpaceForPrompt(choiceSpace).length;
    const coordinates = serializeCoordinatesForPrompt(choiceSpace).length;
    const worstPreset = Math.max(...choiceSpace.presets.map((chosen) =>
      serializePresetForPrompt(choiceSpace, chosen.presetKey).length));
    assert.ok(shape < 6000, `shape call is ${shape} chars`);
    assert.ok(coordinates + worstPreset < 6000, `override call is ${coordinates + worstPreset} chars`);
    // The option that was measured and rejected: every preset, in one call.
    const allPresets = choiceSpace.presets.reduce((total, chosen) =>
      total + serializePresetForPrompt(choiceSpace, chosen.presetKey).length, 0);
    assert.ok(shape + allPresets > 6000,
      "serializing every preset now fits the budget — re-measure option (a) before keeping the split");
  }
});

// ─────────────────────── F — the noise floor, offline ───────────────────────

test("the noise floor rejects nothing in the genuine or stress corpus", () => {
  const HAS_MEANING = /[\p{L}\p{N}]/u;
  const rejected = SUFFICIENCY_CORPUS
    .filter((entry) => entry.set === "sufficient" || entry.set === "stress")
    .filter((entry) => {
      const brief = entry.text.trim();
      return brief.length < DESCRIPTION_NOISE_FLOOR || !HAS_MEANING.test(brief);
    })
    .map((entry) => entry.key);
  assert.deepEqual(rejected, [],
    "a length rule fires before anything reads the description; it must reject nothing real");
});

test("the noise floor DOES catch the genuinely empty submissions", () => {
  const HAS_MEANING = /[\p{L}\p{N}]/u;
  const caught = SUFFICIENCY_CORPUS
    .filter((entry) => entry.set === "empty")
    .filter((entry) => {
      const brief = entry.text.trim();
      return brief.length < DESCRIPTION_NOISE_FLOOR || !HAS_MEANING.test(brief);
    })
    .map((entry) => entry.key);
  // "asdfgh" is deliberately NOT caught by length — it is above the floor and
  // has letters. Judging it is the model's job, not the field validator's.
  assert.deepEqual(caught.sort(), ["emp-01", "emp-02", "emp-03", "emp-04"]);
});

test("the corpus is weighted toward the failure mode F exists to prevent", () => {
  const counts = {};
  for (const entry of SUFFICIENCY_CORPUS) counts[entry.set] = (counts[entry.set] || 0) + 1;
  assert.ok(counts.stress >= 20, `the recognisability stress set is only ${counts.stress}`);
  assert.ok(counts.incidental >= 10, `the incidental-words set is only ${counts.incidental}`);
  assert.ok(counts.stress > counts.out_of_scope,
    "out-of-scope cases must never outnumber the stress set; a miss there is cheap and a "
    + "false rejection here is not");
  assert.ok(counts.empty <= 6, "refusal is unambiguously right only for the empty set; keep it small");
  // Every stress and sufficient case permits generation. A corpus that allowed a
  // refusal here could not catch the defect it exists for.
  for (const entry of SUFFICIENCY_CORPUS) {
    if (entry.set === "sufficient") assert.deepEqual(entry.expect, ["generate"], entry.key);
    if (entry.set === "stress") assert.ok(!entry.expect.includes("out_of_scope"), entry.key);
    // A brief that merely mentions money, rotas or listings must generate.
    if (entry.set === "incidental") assert.deepEqual(entry.expect, ["generate"], entry.key);
  }
});

test("a refusal is never malformed, however the model answers", () => {
  // The model is asked for a short phrase and is not trusted to give one. These
  // are real answers it returned: a full paragraph of advice, and a clean noun
  // phrase. The first must be discarded, the second used.
  const paragraph = "Rora makes spaces for sharing writing, work, or conversation — not for "
    + "selling products. If you want to showcase candles as craft, that would work here. But if "
    + "the point is transactions and inventory, you'd need an e-commerce platform instead.";
  assert.equal(usableFragment(paragraph, MISSING_FRAGMENT_MAX), "",
    "a paragraph must be discarded, not spliced into a sentence");
  assert.equal(usableFragment("a booking system for a village hall.", 60),
    "a booking system for a village hall");
  assert.equal(usableFragment("   an   online shop  ", 60), "an online shop");
  assert.equal(usableFragment("", 60), "");
  // Never truncated mid-thought: over the bound is discarded, not clipped.
  assert.equal(usableFragment("x".repeat(61), 60), "");
});

// ───────────────────────── the harness is planner-only ──────────────────────

test("the live runner and its probe import nothing that can write", () => {
  // Comments are stripped first. `translationCoreIsolation` records why: a scan
  // over whole files means you cannot EXPLAIN a boundary in a comment without
  // tripping the check that guards it, and this file's own header names the
  // very authorities it forbids. What matters is what the harness DOES.
  const stripComments = (source) => source
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .split("\n")
    .map((line) => {
      const index = line.indexOf("//");
      return index === -1 ? line : line.slice(0, index);
    })
    .join("\n");
  const forbidden = [
    "resolver.mjs", "resolvePlan", "verseService", "createVerseInstance",
    "verseLifecycleService", "requestBridge", "configCoreService", "designStudioService",
    "applyMutation", "designStudioModel",
  ];
  for (const file of ["./runVariantReachabilityAudit.mjs", "./support/variantAuditProbe.mjs"]) {
    const source = stripComments(readFileSync(new URL(file, import.meta.url), "utf8"));
    const offenders = forbidden.filter((token) => source.includes(token));
    assert.deepEqual(offenders, [],
      `${file} must be provably write-free; it references ${offenders.join(", ")}`);
  }
});

// ────────────────────────────── 3. plan-validator range ─────────────────────

function planWithOverride(choiceSpace, override) {
  return {
    planVersion: 1,
    contractBinding: { recipe: choiceSpace.recipe, contractHash: choiceSpace.contract.contractHash },
    structure: { layoutId: choiceSpace.canonicalLayoutId, tone: "archival", heroPalette: "mono" },
    presentation: { presetKey: choiceSpace.presets[0].presetKey, overrides: override ? [override] : [] },
    content: {
      tagline: "A place",
      description: "A description of the space.",
      identity: { displayName: "Keeper", bio: "What this space collects and why it exists." },
      scaffold: [],
    },
  };
}

test("every declared coordinate value inside its bounds is accepted by the plan validator", () => {
  const refused = [];
  for (const { choiceSpace, contract } of SPACES) {
    for (const coordinate of choiceSpace.coordinates) {
      const property = getPresentationProperty(contract, coordinate.surfaceKey, coordinate.propertyKey);
      let samples;
      if (coordinate.kind === "color") {
        samples = ["#000000", "#FFFFFF", "#808080", "#B3261E", "#1B5E20", "#123456"];
      } else if (coordinate.kind === "fontFamily") {
        samples = [...coordinate.values];
      } else if (coordinate.kind === "number" || coordinate.kind === "length") {
        const steps = Math.round((coordinate.max - coordinate.min) / coordinate.step);
        samples = Array.from({ length: steps + 1 }, (_, index) =>
          Number((coordinate.min + (index * coordinate.step)).toFixed(6)));
      } else if (coordinate.kind === "paint") {
        samples = [{ mode: "solid", color: "#000000" }, { mode: "solid", color: "#FFFFFF" }];
      } else {
        samples = [];
      }
      for (const value of samples) {
        // A value this suite offers must be legal by the CONTRACT first, or the
        // assertion below would be testing the sample rather than the validator.
        parseValueForSchema(value, property.valueSchema, "$");
        const result = validatePlan(planWithOverride(choiceSpace, {
          surfaceKey: coordinate.surfaceKey,
          propertyKey: coordinate.propertyKey,
          value,
        }), choiceSpace);
        if (!result.ok) {
          refused.push(`${choiceSpace.recipe} ${coordinate.surfaceKey}.${coordinate.propertyKey}=${JSON.stringify(value)}: ${result.errors.map((e) => e.code).join(",")}`);
        }
      }
    }
  }
  assert.deepEqual(refused, []);
});

test("a value the plan validator accepts is re-accepted by the contract unchanged", () => {
  const drift = [];
  for (const { choiceSpace, contract } of SPACES) {
    for (const coordinate of choiceSpace.coordinates) {
      if (coordinate.kind !== "number" && coordinate.kind !== "length") continue;
      const property = getPresentationProperty(contract, coordinate.surfaceKey, coordinate.propertyKey);
      const steps = Math.round((coordinate.max - coordinate.min) / coordinate.step);
      for (let index = 0; index <= steps; index += 1) {
        // Deliberately off-step: the validator snaps, and the snapped value has
        // to satisfy the contract's own step check or generation dies at apply.
        const raw = coordinate.min + (index * coordinate.step) + (coordinate.step / 3);
        if (raw > coordinate.max) continue;
        const result = validatePlan(planWithOverride(choiceSpace, {
          surfaceKey: coordinate.surfaceKey,
          propertyKey: coordinate.propertyKey,
          value: raw,
        }), choiceSpace);
        if (!result.ok) { drift.push(`${coordinate.propertyKey}=${raw} refused by plan validator`); continue; }
        const emitted = result.plan.presentation.overrides[0].value;
        try {
          parseValueForSchema(emitted, property.valueSchema, "$");
        } catch (error) {
          drift.push(`${coordinate.propertyKey}: plan emitted ${emitted} from ${raw}, contract refused it (${error.code})`);
        }
      }
    }
  }
  assert.deepEqual(drift, []);
});

console.log(`\nvariantReachabilityCorpus: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 1 && 0 : 1);
