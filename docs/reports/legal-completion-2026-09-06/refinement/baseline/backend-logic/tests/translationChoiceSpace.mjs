#!/usr/bin/env node
// Translation Layer V1 — Phase 1 acceptance.
//
// The choice space is the menu the planner selects from AND the allowlist the
// validator judges against. If it drifts from the live authorities, the planner
// offers options the platform cannot build, or the validator rejects options it
// can. These assertions pin it to the real registries.

import assert from "node:assert/strict";

import {
  buildReaderChoiceSpace,
  defaultReaderContractHash,
  READER_RECIPE_ID,
} from "../verseArch/translation/recipes/reader/index.mjs";
import {
  contractFor,
  findCoordinate,
  findLayout,
  findPreset,
  serializeChoiceSpaceForPrompt,
  SELF_VERSE_TEMPLATE_KEY,
} from "../verseArch/translation/core/choiceSpace.mjs";
import {
  READER_LAYOUT_ARCHETYPE_KEY,
  READER_LAYOUT_RECIPE_KEY,
  READER_LAYOUT_RECIPE_VERSION,
} from "../verseArch/reader/layoutSelection.js";

// The Reader contract, resolved the way the adapter resolves it.
const currentReaderContract = ({ contractHash } = {}) => contractFor({
  archetypeKey: READER_LAYOUT_ARCHETYPE_KEY,
  recipeKey: READER_LAYOUT_RECIPE_KEY,
  recipeVersion: READER_LAYOUT_RECIPE_VERSION,
  contractHash,
});
const READER_TEMPLATE_KEY = SELF_VERSE_TEMPLATE_KEY;
import { PRODUCTION_SHAPE_CONTRACT_REGISTRY } from "../verseArch/designStudio/productionContractRegistry.js";
import { shapeContractBinding } from "../verseArch/shapeContracts/compatibility.js";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { resolve as resolvePath, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { READER_LAYOUT, READER_CANONICAL_LAYOUT } from "../verseArch/reader/layoutSelection.js";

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

const choiceSpace = buildReaderChoiceSpace();

test("recipe identity is the Reader recipe", () => {
  assert.equal(READER_RECIPE_ID, "editorial_journal.reader");
  assert.equal(choiceSpace.recipe, "editorial_journal.reader");
  assert.equal(choiceSpace.templateKey, "aesthetic_club");
  assert.equal(READER_TEMPLATE_KEY, "aesthetic_club");
});

// ---------------------------------------------------------------- layouts ---

test("exactly three layouts, matching the server layout authority", () => {
  assert.equal(choiceSpace.layouts.length, 3);
  assert.deepEqual(
    choiceSpace.layouts.map((layout) => layout.id).sort(),
    [READER_LAYOUT.BROADSHEET, READER_LAYOUT.INK_ARCHIVE, READER_LAYOUT.READING_ROOM].sort(),
  );
});

test("exactly one layout is canonical and it is Ink Archive", () => {
  const canonical = choiceSpace.layouts.filter((layout) => layout.isCanonical);
  assert.equal(canonical.length, 1);
  assert.equal(canonical[0].id, READER_CANONICAL_LAYOUT);
  assert.equal(choiceSpace.canonicalLayoutId, READER_CANONICAL_LAYOUT);
});

test("every layout carries the semantic signal a planner classifies against", () => {
  for (const layout of choiceSpace.layouts) {
    assert.ok(layout.label.length > 0, `${layout.id} has no label`);
    assert.ok(layout.summary.length > 20, `${layout.id} has no usable summary`);
  }
});

test("findLayout resolves registered ids and refuses others", () => {
  assert.equal(findLayout(choiceSpace, READER_LAYOUT.BROADSHEET).label, "Broadsheet");
  assert.equal(findLayout(choiceSpace, "reader.layout.invented.v1"), null);
  assert.equal(findLayout(choiceSpace, "channel_hub.layout.switchboard.v1"), null);
});

// ---------------------------------------------------------------- presets ---

test("exactly six presets, all frozen, all Verse-scoped themes", () => {
  assert.equal(choiceSpace.presets.length, 6);
  assert.deepEqual(choiceSpace.presets.map((preset) => preset.presetKey).sort(), [
    "reader.preset.emberStudy.v1",
    "reader.preset.fieldNotes.v1",
    "reader.preset.highLegibility.v1",
    "reader.preset.independentPress.v1",
    "reader.preset.ivoryDossier.v1",
    "reader.preset.scholarlySlate.v1",
  ]);
});

test("every preset has human copy for the prompt and the result screen", () => {
  for (const preset of choiceSpace.presets) {
    assert.ok(preset.label.length > 0, `${preset.presetKey} has no label`);
    assert.ok(preset.description.length > 0, `${preset.presetKey} has no description`);
  }
});

test("every preset entry names a real coordinate", () => {
  for (const preset of choiceSpace.presets) {
    assert.ok(preset.entries.length > 0, `${preset.presetKey} sets nothing`);
    for (const entry of preset.entries) {
      assert.ok(
        findCoordinate(choiceSpace, entry.surfaceKey, entry.propertyKey),
        `${preset.presetKey} sets unknown coordinate ${entry.surfaceKey}.${entry.propertyKey}`,
      );
    }
  }
});

test("findPreset resolves registered keys and refuses others", () => {
  assert.equal(
    findPreset(choiceSpace, "reader.preset.independentPress.v1").label,
    "Independent Press",
  );
  assert.equal(findPreset(choiceSpace, "reader.preset.invented.v1"), null);
});

// ------------------------------------------------------------ coordinates ---

test("exactly twelve editable coordinates across eight surfaces", () => {
  assert.equal(choiceSpace.coordinates.length, 12);
  const contract = currentReaderContract();
  assert.equal(contract.presentation.surfaces.length, 8);
});

test("the coordinate set is exactly the frozen v2 set", () => {
  assert.deepEqual(
    choiceSpace.coordinates
      .map((coordinate) => `${coordinate.surfaceKey}.${coordinate.propertyKey}`)
      .sort(),
    [
      "archive_identity.displayNameColor",
      "archive_identity.displayNameFontFamily",
      "archive_identity.displayNameScale",
      "curator_card.cardBackground",
      "curator_card.curatorNameFontFamily",
      "discussion.discussionBackground",
      "reader_shell.interfaceFontFamily",
      "reader_shell.readerBackground",
      "top_mast.mastBackground",
      "top_mast.verseTitleColor",
      "topic_rail.railBackground",
      "works.workTitleFontFamily",
    ],
  );
});

test("featured_work is declared but contributes no editable coordinate", () => {
  const contract = currentReaderContract();
  const featured = contract.presentation.surfaces.find((s) => s.surfaceKey === "featured_work");
  assert.ok(featured, "featured_work surface is missing");
  assert.equal((featured.properties || []).length, 0);
  assert.equal(
    choiceSpace.coordinates.filter((c) => c.surfaceKey === "featured_work").length,
    0,
  );
});

test("every coordinate carries bounds usable by the validator", () => {
  for (const coordinate of choiceSpace.coordinates) {
    const id = `${coordinate.surfaceKey}.${coordinate.propertyKey}`;
    assert.ok(coordinate.kind, `${id} has no value kind`);
    if (coordinate.kind === "fontFamily") {
      assert.ok(Array.isArray(coordinate.values) && coordinate.values.length > 0, `${id} has no font list`);
    }
    if (coordinate.kind === "number") {
      assert.equal(typeof coordinate.min, "number", `${id} has no min`);
      assert.equal(typeof coordinate.max, "number", `${id} has no max`);
      assert.equal(typeof coordinate.step, "number", `${id} has no step`);
    }
    if (coordinate.kind === "paint") {
      assert.ok(Array.isArray(coordinate.modes) && coordinate.modes.length > 0, `${id} has no paint modes`);
    }
    assert.notEqual(coordinate.base, undefined, `${id} has no base value`);
  }
});

// This is the trap a single global font list would walk into.
test("font enums are per-coordinate, not one shared list", () => {
  const shell = findCoordinate(choiceSpace, "reader_shell", "interfaceFontFamily");
  const identity = findCoordinate(choiceSpace, "archive_identity", "displayNameFontFamily");
  assert.ok(identity.values.includes("pacifico"), "display font list should carry script faces");
  assert.ok(!shell.values.includes("pacifico"), "interface font list must NOT carry script faces");
  assert.ok(shell.values.includes("jetBrainsMono"), "interface font list should carry mono faces");
  assert.ok(!identity.values.includes("jetBrainsMono"), "display font list must NOT carry mono faces");
});

// ----------------------------------------------------------- builder enums --

test("builder enums match the compiler's declared enums", () => {
  assert.deepEqual(choiceSpace.builderEnums.tone, ["intimate", "expressive", "archival", "electric"]);
  assert.deepEqual(choiceSpace.builderEnums.privacy, ["invite_only", "unlisted", "public"]);
});

test("hero palettes come from the builder catalog and exclude unregistered keys", () => {
  const keys = choiceSpace.builderEnums.heroPalette.map((palette) => palette.key);
  assert.ok(keys.includes("none_black"));
  assert.ok(keys.includes("ember"));
  // `dusk` appears in live production configs only because `hero.value` is an
  // unenforced free string. It is not a registered palette, so the translation
  // layer must never offer it.
  assert.ok(!keys.includes("dusk"), "dusk is not a registered palette key");
  for (const palette of choiceSpace.builderEnums.heroPalette) {
    assert.ok(palette.label.length > 0, `${palette.key} has no label`);
  }
});

// ---------------------------------------------------------------- contract --

test("contract hash matches the production registry and the default binding", () => {
  const expected = defaultReaderContractHash();
  assert.match(expected, /^sha256:[0-9a-f]{64}$/);
  assert.equal(choiceSpace.contract.contractHash, expected);

  const registered = PRODUCTION_SHAPE_CONTRACT_REGISTRY.list().filter((contract) =>
    contract.identity.recipeKey === "reader"
    && contract.identity.contractHash === expected);
  assert.equal(registered.length, 1, "default-binding hash must resolve to exactly one contract");
});

test("the binding is the exact object Design Studio demands back", () => {
  assert.deepEqual(Object.keys(choiceSpace.contract.binding).sort(), [
    "archetypeKey",
    "contractHash",
    "contractSchemaVersion",
    "presentationCapabilityVersion",
    "recipeKey",
    "recipeVersion",
  ]);
  assert.equal(choiceSpace.contract.binding.archetypeKey, "editorial_journal");
  assert.equal(choiceSpace.contract.binding.recipeKey, "reader");
  assert.equal(choiceSpace.contract.binding.recipeVersion, "1");
});

test("an unknown contract hash yields no choice space rather than a wrong one", () => {
  assert.throws(
    () => buildReaderChoiceSpace({ contractHash: `sha256:${"0".repeat(64)}` }),
    /No production Reader contract registered/,
  );
});

// ----------------------------------------------------------- serialization --

test("the prompt rendering names every option exactly as spelled", () => {
  const text = serializeChoiceSpaceForPrompt(choiceSpace);
  for (const layout of choiceSpace.layouts) assert.ok(text.includes(layout.id), layout.id);
  for (const preset of choiceSpace.presets) assert.ok(text.includes(preset.presetKey), preset.presetKey);
  for (const coordinate of choiceSpace.coordinates) {
    assert.ok(
      text.includes(`${coordinate.surfaceKey}.${coordinate.propertyKey}`),
      `${coordinate.surfaceKey}.${coordinate.propertyKey}`,
    );
  }
  assert.ok(text.includes(choiceSpace.contract.contractHash));
  // It travels in every request; keep it honest about its size.
  assert.ok(text.length < 6000, `prompt block is ${text.length} chars — too heavy`);
});

test("the choice space is frozen against mutation by any consumer", () => {
  assert.ok(Object.isFrozen(choiceSpace));
  assert.ok(Object.isFrozen(choiceSpace.layouts));
  assert.ok(Object.isFrozen(choiceSpace.presets));
  assert.ok(Object.isFrozen(choiceSpace.coordinates));
});

// ------------------------------- V2: the binding derivation stays pinned -----
// `choiceSpace` DERIVES the Shape Contract binding from the contract identity
// instead of importing the Design Studio foundation, because only files under
// `verseArch/designStudio/` may reference it (DS-R1 isolation — a contract V1
// broke). A test may import it: the isolation scan excludes `tests/`. So the
// derivation is pinned to the real authority here rather than left to drift.

test("the derived contract binding is byte-identical to the authority's", () => {
  const contract = PRODUCTION_SHAPE_CONTRACT_REGISTRY.list()
    .find((entry) => entry.identity.contractHash === choiceSpace.contract.contractHash);
  assert.ok(contract, "the choice space's contract must be in the production registry");
  assert.deepEqual({ ...choiceSpace.contract.binding }, { ...shapeContractBinding(contract) });
});

test("no production translation module references the Design Studio foundation", () => {
  const root = resolvePath(dirname(fileURLToPath(import.meta.url)), "../verseArch/translation");
  const trip = /(?:verseArch\/shapeContracts|shapeContracts\/|presentationOverridesSchema|presentationResolver|presentationDiagnostics)/;
  const offenders = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir)) {
      const full = resolvePath(dir, entry);
      if (statSync(full).isDirectory()) { walk(full); continue; }
      if (!/\.(mjs|js)$/.test(entry)) continue;
      if (trip.test(readFileSync(full, "utf8"))) offenders.push(entry);
    }
  };
  walk(root);
  assert.deepEqual(offenders, [],
    `DS-R1 isolation: these reference the foundation: ${offenders.join(", ")}`);
});

console.log(`\ntranslationChoiceSpace: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
