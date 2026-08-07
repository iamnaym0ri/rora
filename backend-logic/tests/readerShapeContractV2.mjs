#!/usr/bin/env node

// Reader modifier successor contract proof. The predecessor is asserted first:
// this file must fail if the frozen v1 bytes drift while v2 evolves.

import assert from "node:assert/strict";
import fs from "node:fs";

import {
  parseShapeContract,
  sealShapeContract,
} from "../verseArch/shapeContracts/shapeContractSchema.js";
import {
  PRODUCTION_SHAPE_CONTRACT_REGISTRY,
} from "../verseArch/designStudio/productionContractRegistry.js";
import {
  READER_AUTHORITIES,
  READER_CONTRACT_HASH,
  rawReaderContract,
} from "../verseArch/designStudio/core/recipes/reader/readerShapeContract.mjs";
import {
  READER_V2_CONTRACT_HASH,
  READER_V2_SURFACE_ORDER,
  rawReaderV2Contract,
  readerV2ContractInput,
} from "../verseArch/designStudio/core/recipes/reader/readerShapeContractV2.mjs";
import {
  READER_CANONICAL_BASE_V2,
  READER_PRESETS_V2,
  READER_THEME_COORDINATES_V2,
  resolveReaderPresentationV2,
} from "../verseArch/designStudio/core/recipes/reader/readerPresetCatalogV2.mjs";
import {
  projectReaderTokensV2,
} from "../verseArch/designStudio/core/recipes/reader/readerTokenProjectionV2.mjs";

let passed = 0;
const tests = [];
function test(name, fn) {
  tests.push([name, fn]);
}

function binding(hash) {
  return {
    archetypeKey: "editorial_journal",
    recipeKey: "reader",
    recipeVersion: "1",
    contractSchemaVersion: "1.3.0",
    presentationCapabilityVersion: "1.1.0",
    contractHash: hash,
  };
}

function instance(hash) {
  return {
    status: "active",
    archetype_key: "editorial_journal",
    recipe_key: "reader",
    recipe_version: "1",
    runtime_flags: {
      designStudio: {
        schemaVersion: 1,
        shapeContractBinding: { ...binding(hash), recipeVersion: 1 },
        bindingLifecycle: {
          schemaVersion: 1,
          state: "testing",
          sealedAt: null,
          sealedBy: null,
          certificationRef: null,
          releaseRef: null,
          suspendedAt: null,
          suspendedBy: null,
          suspensionReasonCategory: null,
        },
      },
    },
  };
}

test("the frozen predecessor still seals to its recorded hash", () => {
  assert.equal(
    sealShapeContract(rawReaderContract(), READER_AUTHORITIES).identity.contractHash,
    READER_CONTRACT_HASH,
  );
});

test("backend and browser successor artifacts are byte-identical", () => {
  for (const file of [
    "readerPresetCatalogV2.mjs",
    "readerShapeContractV2.mjs",
    "readerTokenProjectionV2.mjs",
  ]) {
    assert.equal(
      fs.readFileSync(new URL(`../verseArch/designStudio/core/recipes/reader/${file}`, import.meta.url), "utf8"),
      fs.readFileSync(new URL(`../../rora-frontend/src/designStudio/core/recipes/reader/${file}`, import.meta.url), "utf8"),
      file,
    );
  }
});

test("the successor seals deterministically to a distinct recorded hash", () => {
  const sealed = sealShapeContract(rawReaderV2Contract(), READER_AUTHORITIES);
  assert.equal(sealed.identity.contractHash, READER_V2_CONTRACT_HASH);
  assert.notEqual(READER_V2_CONTRACT_HASH, READER_CONTRACT_HASH);
  assert.equal(
    sealShapeContract(rawReaderV2Contract(), READER_AUTHORITIES).identity.contractHash,
    READER_V2_CONTRACT_HASH,
  );
});

test("the successor parses as the same recipe identity", () => {
  const contract = parseShapeContract(readerV2ContractInput(), READER_AUTHORITIES);
  assert.equal(contract.identity.archetypeKey, "editorial_journal");
  assert.equal(contract.identity.recipeKey, "reader");
  assert.equal(contract.identity.recipeVersion, "1");
  assert.equal(contract.identity.status, "frozen");
  assert.equal(contract.metadata.testOnly, false);
});

test("v2 adds exactly one surface and one coordinate", () => {
  const before = rawReaderContract();
  const after = rawReaderV2Contract();
  const properties = (contract) => contract.presentation.surfaces.flatMap((surface) =>
    surface.properties.map((property) =>
      `${surface.surfaceKey}.${property.propertyKey}`)).sort();
  const beforeCoordinates = properties(before);
  const afterCoordinates = properties(after);
  assert.equal(before.presentation.surfaces.length, 7);
  assert.equal(after.presentation.surfaces.length, 8);
  assert.equal(beforeCoordinates.length, 11);
  assert.equal(afterCoordinates.length, 12);
  assert.deepEqual(
    afterCoordinates.filter((coordinate) => !beforeCoordinates.includes(coordinate)),
    ["discussion.discussionBackground"],
  );
  assert.deepEqual(after.presentation.surfaceOrder, READER_V2_SURFACE_ORDER);
});

test("the new coordinate is a Verse-only solid colour", () => {
  const surface = rawReaderV2Contract().presentation.surfaces
    .find((candidate) => candidate.surfaceKey === "discussion");
  assert.deepEqual(surface.targetScopes, [{ kind: "verse" }]);
  assert.equal(surface.properties.length, 1);
  assert.equal(surface.properties[0].propertyKey, "discussionBackground");
  assert.deepEqual(surface.properties[0].allowedScopes, [{ kind: "verse" }]);
  assert.deepEqual(surface.properties[0].valueSchema, {
    kind: "color",
    formats: ["hex6"],
  });
  assert.equal(surface.baseValues.discussionBackground, "#100E0C");
});

test("discussion semantics remain protected, not configurable", () => {
  const raw = rawReaderV2Contract();
  const surface = raw.presentation.surfaces.find((entry) =>
    entry.surfaceKey === "discussion");
  for (const key of [
    "commentContent",
    "commentModeration",
    "discussionAvailability",
    "membershipPermissions",
    "nestingAndPagination",
  ]) {
    assert.ok(surface.protectedSemanticKeys.includes(key), key);
  }
  assert.deepEqual(
    raw.presentation.surfaces.flatMap((entry) =>
      entry.properties.map((property) => property.propertyKey))
      .filter((key) => /comment|moderation|availability|presence|save/i.test(key)),
    [],
  );
});

test("all six presets account for all twelve coordinates exactly once", () => {
  assert.equal(READER_PRESETS_V2.length, 6);
  assert.equal(READER_THEME_COORDINATES_V2.length, 12);
  for (const preset of READER_PRESETS_V2) {
    const accounted = [
      ...preset.entries,
      ...preset.inheritance.inherited,
      ...preset.inheritance.excluded,
    ].map((entry) => `${entry.surfaceKey}.${entry.propertyKey}`).sort();
    assert.deepEqual(accounted, READER_THEME_COORDINATES_V2, preset.presetKey);
    assert.ok(preset.surfaceCompatibility.includes("discussion"));
  }
});

test("preset and base projections emit the twelfth token", () => {
  const baseTokens = projectReaderTokensV2(
    resolveReaderPresentationV2(null),
    READER_CANONICAL_BASE_V2,
  );
  const ownerTokens = Object.keys(baseTokens).filter((key) => [
    "--rdz-bg",
    "--rdz-ui-font",
    "--rdz-mast-bg",
    "--rdz-verse-title",
    "--rdz-archive-name-font",
    "--rdz-archive-name-color",
    "--rdz-archive-name-scale",
    "--rdz-topicrail-bed",
    "--rdz-curator-bed",
    "--rdz-curator-name-font",
    "--rdz-work-title-font",
    "--rdz-discussion-bg",
  ].includes(key));
  assert.equal(ownerTokens.length, 12);
  assert.equal(baseTokens["--rdz-discussion-bg"], "#100E0C");
  const light = projectReaderTokensV2(
    resolveReaderPresentationV2(READER_PRESETS_V2[0]),
    READER_CANONICAL_BASE_V2,
  );
  assert.ok(light["--rdz-discussion-ink"]);
  assert.ok(light["--rdz-discussion-line"]);
});

test("both predecessor and successor resolve exactly", () => {
  const oldContract = PRODUCTION_SHAPE_CONTRACT_REGISTRY.resolveForRecipeInstance(
    instance(READER_CONTRACT_HASH),
  );
  const successor = PRODUCTION_SHAPE_CONTRACT_REGISTRY.resolveForRecipeInstance(
    instance(READER_V2_CONTRACT_HASH),
  );
  assert.equal(oldContract?.identity.contractHash, READER_CONTRACT_HASH);
  assert.equal(successor?.identity.contractHash, READER_V2_CONTRACT_HASH);
  assert.equal(
    PRODUCTION_SHAPE_CONTRACT_REGISTRY.resolveForRecipeInstance({
      ...instance(READER_V2_CONTRACT_HASH),
      runtime_flags: {},
    }),
    null,
  );
  assert.equal(
    PRODUCTION_SHAPE_CONTRACT_REGISTRY.resolveForRecipeInstance(
      instance("sha256:0000000000000000000000000000000000000000000000000000000000000000"),
    ),
    null,
  );
});

process.stdout.write("Variant Layer — Reader successor Shape Contract\n");
for (const [name, fn] of tests) {
  try {
    await fn();
    passed += 1;
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    process.stderr.write(`  ✗ ${name}\n      ${error?.stack || error}\n`);
    process.exitCode = 1;
  }
}
process.stdout.write(`${passed}/${tests.length} passed\n`);
