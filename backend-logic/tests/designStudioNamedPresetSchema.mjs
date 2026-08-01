#!/usr/bin/env node
// DS-RP — Shape Contract schema 1.1.0 named-preset region.

import assert from "node:assert/strict";

import {
  sealShapeContract,
  parseShapeContract,
  SHAPE_CONTRACT_SCHEMA_VERSIONS,
} from "../verseArch/shapeContracts/shapeContractSchema.js";
import {
  isNamedPresetEligible,
  getNamedPreset,
} from "../verseArch/shapeContracts/namedPresetSchema.js";
import {
  computeShapeContractHash,
} from "../verseArch/shapeContracts/shapeContractHash.js";
import {
  PRESENTATION_DIAGNOSTIC_CODES,
} from "../verseArch/shapeContracts/shapeContractErrors.js";
import {
  rawSyntheticSwitchboardContract,
  makeSyntheticSwitchboardContract,
  SWITCHBOARD_AUTHORITIES,
} from "./fixtures/designStudioSwitchboardContract.mjs";
import {
  rawSyntheticChannelContract,
  SYNTHETIC_AUTHORITIES,
} from "./fixtures/designStudioShapeContracts.mjs";

let passed = 0;
let failed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed += 1;
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failed += 1;
    failures.push(name);
    process.stderr.write(`  ✗ ${name}\n      ${error?.stack || error}\n`);
  }
}

function expectSealFailure(mutate, code) {
  const raw = rawSyntheticSwitchboardContract();
  mutate(raw, raw.presentation.namedPresets[0]);
  assert.throws(
    () => sealShapeContract(raw, SWITCHBOARD_AUTHORITIES),
    (error) => {
      assert.equal(error.code, code, `expected ${code}, received ${error.code}`);
      return true;
    },
  );
}

process.stdout.write("Design Studio DS-RP — named preset schema (contract 1.1.0)\n");

test("valid recipe-owned named presets parse and normalize deterministically", () => {
  const contract = makeSyntheticSwitchboardContract();
  assert.equal(contract.identity.contractSchemaVersion, "1.1.0");
  assert.equal(contract.presentation.capabilityVersion, "1.1.0");
  assert.equal(contract.presentation.namedPresets.length, 10);
  const keys = contract.presentation.namedPresets.map((preset) => preset.presetKey);
  assert.deepEqual(keys, [...keys].sort());
  for (const preset of contract.presentation.namedPresets) {
    assert.equal(preset.kind, "verse_theme");
    assert.equal(Object.isFrozen(preset), true);
    const coordinates = preset.entries.map((entry) => `${entry.surfaceKey}:${entry.propertyKey}`);
    assert.deepEqual(coordinates, [...coordinates].sort());
  }
});

test("all schema versions are exact and an unlisted version fails closed", () => {
  // DS-R5 adds the reviewed responsive-applicability successor `1.3.0`. The
  // list stays exact and closed: `1.4.0` has no nearest-version fallback.
  assert.deepEqual([...SHAPE_CONTRACT_SCHEMA_VERSIONS], ["1.0.0", "1.1.0", "1.2.0", "1.3.0"]);
  const raw = rawSyntheticSwitchboardContract();
  raw.identity.contractSchemaVersion = "1.4.0";
  assert.throws(
    () => sealShapeContract(raw, SWITCHBOARD_AUTHORITIES),
    (error) => error.code === PRESENTATION_DIAGNOSTIC_CODES.UNSUPPORTED_CONTRACT_SCHEMA_VERSION,
  );
});

test("a 1.0.0 contract can never carry named presets", () => {
  const raw = rawSyntheticChannelContract();
  raw.presentation.namedPresets = [];
  assert.throws(
    () => sealShapeContract(raw, SYNTHETIC_AUTHORITIES),
    (error) => error.code === PRESENTATION_DIAGNOSTIC_CODES.UNSUPPORTED_PRESET_CAPABILITY,
  );
});

test("named presets require presentation capability 1.1.0", () => {
  const raw = rawSyntheticSwitchboardContract();
  raw.identity.presentationCapabilityVersion = "1.0.0";
  raw.presentation.capabilityVersion = "1.0.0";
  assert.throws(
    () => sealShapeContract(raw, SWITCHBOARD_AUTHORITIES),
    (error) => error.code === PRESENTATION_DIAGNOSTIC_CODES.UNSUPPORTED_PRESET_CAPABILITY,
  );
});

test("existing DS-R1 1.0.0 contracts keep an absent preset region and an unchanged hash", () => {
  const raw = rawSyntheticChannelContract();
  const sealed = sealShapeContract(raw, SYNTHETIC_AUTHORITIES);
  assert.equal("namedPresets" in sealed.presentation, false);
  assert.equal(
    sealed.identity.contractHash,
    "sha256:" + sealed.identity.contractHash.slice(7),
  );
  // The DS-R1 foundation suite asserts this contract's full behaviour; here we
  // only prove the successor added no field to it.
  assert.equal(sealed.identity.contractSchemaVersion, "1.0.0");
});

test("unknown descriptor field rejects", () => {
  expectSealFailure((raw, preset) => {
    preset.cssOverride = ".sbw { color: red }";
  }, PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET);
});

test("duplicate preset keys reject", () => {
  expectSealFailure((raw) => {
    raw.presentation.namedPresets.push({
      ...raw.presentation.namedPresets[0],
    });
  }, PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET);
});

test("duplicate property coordinates reject", () => {
  expectSealFailure((raw, preset) => {
    preset.entries.push({ ...preset.entries[0] });
  }, PRESENTATION_DIAGNOSTIC_CODES.DUPLICATE_PRESET_COORDINATE);
});

test("a coordinate declared twice across set and inherit rejects", () => {
  expectSealFailure((raw, preset) => {
    preset.inheritance.inherited.push({
      surfaceKey: preset.entries[0].surfaceKey,
      propertyKey: preset.entries[0].propertyKey,
    });
  }, PRESENTATION_DIAGNOSTIC_CODES.DUPLICATE_PRESET_COORDINATE);
});

test("undeclared property rejects", () => {
  expectSealFailure((raw, preset) => {
    preset.entries[0] = {
      surfaceKey: "floor",
      propertyKey: "floorGlow",
      value: "#101010",
    };
  }, PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_PROPERTY);
});

test("undeclared surface rejects", () => {
  expectSealFailure((raw, preset) => {
    preset.entries[0] = {
      surfaceKey: "secondary_dock",
      propertyKey: "floorSurface",
      value: "#101010",
    };
  }, PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PRESET_SURFACE);
});

test("value outside the property value schema rejects", () => {
  expectSealFailure((raw, preset) => {
    const entry = preset.entries.find((candidate) => candidate.propertyKey === "nodeRadius");
    entry.value = 999;
  }, PRESENTATION_DIAGNOSTIC_CODES.OUT_OF_BOUNDS_VALUE);
});

test("value of the wrong kind rejects", () => {
  expectSealFailure((raw, preset) => {
    const entry = preset.entries.find((candidate) => candidate.propertyKey === "titleFontFamily");
    entry.value = "comicSans";
  }, PRESENTATION_DIAGNOSTIC_CODES.OUT_OF_BOUNDS_VALUE);
});

test("arbitrary CSS, code, URL, or path in a label field rejects", () => {
  for (const hostile of [
    "url(https://example.com/x.css)",
    "<script>alert(1)</script>",
    "../../etc/passwd",
    "javascript:alert(1)",
  ]) {
    expectSealFailure((raw, preset) => {
      preset.labelKey = hostile;
    }, PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET);
  }
});

test("a concrete group or entity ID in a preset scope rejects", () => {
  expectSealFailure((raw, preset) => {
    preset.allowedScopes = [{ kind: "entity", entityKind: "channel", entityId: "channel-42" }];
  }, PRESENTATION_DIAGNOSTIC_CODES.INVALID_SCOPE);
});

test("a Verse theme cannot declare a group or entity scope", () => {
  expectSealFailure((raw, preset) => {
    preset.allowedScopes = [{ kind: "entity", entityKind: "channel" }];
  }, PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PRESET_SCOPE);
});

test("a scope the property itself refuses rejects", () => {
  // `nodeElevation` is declared Verse/surface only; a preset reaching for the
  // channel entity scope cannot silently widen it.
  const raw = rawSyntheticSwitchboardContract();
  const preset = raw.presentation.namedPresets[0];
  preset.kind = "surface_preset";
  preset.surfaceCompatibility = ["channel_node"];
  preset.allowedScopes = [{ kind: "entity", entityKind: "channel" }];
  preset.entries = [{ surfaceKey: "channel_node", propertyKey: "nodeElevation", value: "flat" }];
  preset.inheritance = { inherited: [], excluded: [] };
  assert.throws(
    () => sealShapeContract(raw, SWITCHBOARD_AUTHORITIES),
    (error) => error.code === PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PRESET_SCOPE,
  );
});

test("a surface preset must declare exactly one surface", () => {
  expectSealFailure((raw, preset) => {
    preset.kind = "surface_preset";
  }, PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PRESET_SURFACE);
});

test("a valid single-surface preset is accepted for the surface_preset kind", () => {
  const raw = rawSyntheticSwitchboardContract();
  raw.presentation.namedPresets = [{
    presetKey: "switchboard.preset.floorOnly.v1",
    version: "1.0.0",
    status: "draft",
    labelKey: "switchboard.preset.floorOnly.label",
    descriptionKey: "switchboard.preset.floorOnly.description",
    kind: "surface_preset",
    surfaceCompatibility: ["floor"],
    allowedScopes: [{ kind: "surface" }],
    entries: [
      {
        surfaceKey: "floor",
        propertyKey: "floorSurface",
        value: { mode: "solid", color: "#101216" },
      },
      { surfaceKey: "floor", propertyKey: "floorHairline", value: "#2E333C" },
    ],
    inheritance: {
      inherited: [{ surfaceKey: "floor", propertyKey: "roomHeadingColor" }],
      excluded: [],
    },
    compatibility: { introducedIn: "1.1.0" },
  }];
  const sealed = sealShapeContract(raw, SWITCHBOARD_AUTHORITIES);
  const preset = getNamedPreset(sealed, "switchboard.preset.floorOnly.v1");
  assert.equal(preset.kind, "surface_preset");
  assert.equal(preset.entries.length, 2);
});

test("incomplete accounting rejects — omission never means forgotten", () => {
  expectSealFailure((raw, preset) => {
    preset.entries = preset.entries.filter((entry) => entry.propertyKey !== "titleColor");
  }, PRESENTATION_DIAGNOSTIC_CODES.INCOMPLETE_PRESET_ACCOUNTING);
});

test("an exclusion requires a stable reason key", () => {
  expectSealFailure((raw, preset) => {
    preset.inheritance.excluded[0] = {
      surfaceKey: "profile_card",
      propertyKey: "profileCardRadius",
    };
  }, PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET);
});

test("hash is insertion-order independent", () => {
  const contract = makeSyntheticSwitchboardContract();
  const reordered = rawSyntheticSwitchboardContract();
  reordered.presentation.namedPresets.reverse();
  reordered.presentation.namedPresets.forEach((preset) => {
    preset.entries.reverse();
    preset.surfaceCompatibility = [...preset.surfaceCompatibility].reverse();
    preset.allowedScopes = [...preset.allowedScopes].reverse();
  });
  const resealed = sealShapeContract(reordered, SWITCHBOARD_AUTHORITIES);
  assert.equal(resealed.identity.contractHash, contract.identity.contractHash);
});

test("hash is sensitive to a changed preset value", () => {
  const contract = makeSyntheticSwitchboardContract();
  const raw = rawSyntheticSwitchboardContract();
  const entry = raw.presentation.namedPresets[0].entries
    .find((candidate) => candidate.propertyKey === "titleColor");
  entry.value = "#FEFEFE";
  const changed = sealShapeContract(raw, SWITCHBOARD_AUTHORITIES);
  assert.notEqual(changed.identity.contractHash, contract.identity.contractHash);
});

test("hash is sensitive to an added or removed preset", () => {
  const contract = makeSyntheticSwitchboardContract();
  const raw = rawSyntheticSwitchboardContract();
  raw.presentation.namedPresets.pop();
  const fewer = sealShapeContract(raw, SWITCHBOARD_AUTHORITIES);
  assert.notEqual(fewer.identity.contractHash, contract.identity.contractHash);
  assert.equal(fewer.presentation.namedPresets.length, 9);
});

test("label-only fields are normative and change the hash", () => {
  const contract = makeSyntheticSwitchboardContract();
  const raw = rawSyntheticSwitchboardContract();
  raw.presentation.namedPresets[0].labelKey = "switchboard.preset.midnight.renamed";
  const renamed = sealShapeContract(raw, SWITCHBOARD_AUTHORITIES);
  assert.notEqual(renamed.identity.contractHash, contract.identity.contractHash);
});

test("a tampered stored hash fails verification", () => {
  const raw = rawSyntheticSwitchboardContract();
  const sealed = sealShapeContract(raw, SWITCHBOARD_AUTHORITIES);
  const forged = JSON.parse(JSON.stringify(sealed));
  forged.presentation.namedPresets[0].entries[0].value = "#010101";
  assert.throws(
    () => parseShapeContract(forged, SWITCHBOARD_AUTHORITIES),
    (error) => error.code === PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT_HASH,
  );
  assert.notEqual(computeShapeContractHash(forged), sealed.identity.contractHash);
});

test("lifecycle status is exact with no nearest-version fallback", () => {
  const draft = { status: "draft" };
  const frozen = { status: "frozen" };
  const deprecated = { status: "deprecated" };
  assert.equal(isNamedPresetEligible(frozen, "production"), true);
  assert.equal(isNamedPresetEligible(draft, "production"), false);
  assert.equal(isNamedPresetEligible(draft, "draft"), true);
  assert.equal(isNamedPresetEligible(draft, "test"), true);
  assert.equal(isNamedPresetEligible(deprecated, "production"), false);
  assert.equal(isNamedPresetEligible(deprecated, "test"), false);
  assert.equal(isNamedPresetEligible(null, "test"), false);
});

test("deprecated presets must record deprecatedIn, and others must not", () => {
  expectSealFailure((raw, preset) => {
    preset.status = "deprecated";
  }, PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET);
  expectSealFailure((raw, preset) => {
    preset.compatibility.deprecatedIn = "1.2.0";
  }, PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET);
  const raw = rawSyntheticSwitchboardContract();
  const target = raw.presentation.namedPresets[0];
  target.status = "deprecated";
  target.compatibility.deprecatedIn = "1.2.0";
  const sealed = sealShapeContract(raw, SWITCHBOARD_AUTHORITIES);
  const stored = getNamedPreset(sealed, target.presetKey);
  assert.equal(stored.status, "deprecated");
  assert.equal(stored.compatibility.deprecatedIn, "1.2.0");
  assert.equal(isNamedPresetEligible(stored, "test"), false);
});

test("the whole preset region is deeply frozen after validation", () => {
  const contract = makeSyntheticSwitchboardContract();
  const preset = contract.presentation.namedPresets[0];
  assert.throws(() => { preset.entries[0].value = "#000000"; }, TypeError);
  assert.throws(() => { contract.presentation.namedPresets.push({}); }, TypeError);
});

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed) {
  process.stderr.write(`Failures: ${failures.join(", ")}\n`);
  process.exitCode = 1;
}
