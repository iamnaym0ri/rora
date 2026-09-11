#!/usr/bin/env node
// DS-RP — named preset → DS-R1 local-draft operation expansion.

import assert from "node:assert/strict";

import {
  parseLocalPresentationDraft,
  parsePresentationOverrides,
  applyPresentationOverrideOperations,
  createEmptyPresentationOverrides,
  PRESENTATION_DRAFT_SCHEMA_VERSION,
} from "../verseArch/configCore/presentationOverridesSchema.js";
import { resolvePresentation } from "../verseArch/configCore/presentationResolver.js";
import { shapeContractBinding } from "../verseArch/shapeContracts/compatibility.js";
import {
  isNamedPresetEligible,
} from "../verseArch/shapeContracts/namedPresetSchema.js";
import { sealShapeContract } from "../verseArch/shapeContracts/shapeContractSchema.js";
import {
  expandNamedPreset,
  describeNamedPreset,
} from "../../rora-frontend/src/designStudio/core/presetExpansion.mjs";
import {
  generateAtomicOperationBatch,
} from "../../rora-frontend/src/designStudio/core/compoundOperations.mjs";
import {
  makeSyntheticSwitchboardContract,
  rawSyntheticSwitchboardContract,
  SWITCHBOARD_AUTHORITIES,
} from "./fixtures/designStudioSwitchboardContract.mjs";
import {
  makeSyntheticChannelContract,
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

const contract = makeSyntheticSwitchboardContract();
const MIDNIGHT = "switchboard.preset.midnight.v1";
const KIOSK = "switchboard.preset.kiosk.v1";

function expand(presetKey, target = { scopeKind: "verse", authorityValidated: true }, extra = {}) {
  return expandNamedPreset({
    contract,
    presetKey,
    target,
    parseLocalDraft: parseLocalPresentationDraft,
    eligibility: "test",
    isPresetEligible: isNamedPresetEligible,
    ...extra,
  });
}

function targetContext(surfaceKey, { entity = null, groups = [] } = {}) {
  return {
    authorityValidated: true,
    recipeKey: contract.identity.recipeKey,
    surfaceKey,
    entity,
    groups,
    invalidTargets: [],
  };
}

process.stdout.write("Design Studio DS-RP — preset expansion into DS-R1 operations\n");

test("a preset expands into canonical atomic DS-R1 set operations", () => {
  const result = expand(MIDNIGHT);
  assert.equal(result.ok, true);
  assert.equal(result.atomic, true);
  assert.equal(result.persisted, false);
  assert.equal(result.operations.length, 29);
  assert.equal(result.presetKey, MIDNIGHT);
  assert.equal(result.presetVersion, "1.0.0");
  for (const operation of result.operations) {
    assert.equal(operation.operation, "set");
    assert.equal(operation.scope.kind, "verse");
    assert.ok(typeof operation.scope.surfaceKey === "string");
    assert.equal("value" in operation, true);
  }
  // The generated batch reparses through DS-R1 unchanged.
  const draft = parseLocalPresentationDraft({
    schemaVersion: PRESENTATION_DRAFT_SCHEMA_VERSION,
    operations: result.operations.map((operation) => ({ ...operation })),
  }, contract);
  assert.equal(draft.operations.length, 29);
});

test("expansion is deterministic and byte-identical across runs", () => {
  const first = JSON.stringify(expand(MIDNIGHT).operations);
  const second = JSON.stringify(expand(MIDNIGHT).operations);
  assert.equal(first, second);
  const ordered = expand(MIDNIGHT).operations
    .map((operation) => `${operation.scope.surfaceKey}:${operation.propertyKey}`);
  assert.deepEqual(ordered, [...ordered].sort());
});

test("inherited and excluded coordinates produce no operation at all", () => {
  const result = expand(MIDNIGHT);
  const touched = new Set(result.operations.map((operation) => operation.propertyKey));
  // The owner approved profile styling in the DS-RP closure, so Midnight now
  // sets a coherent dark profile card instead of excluding it.
  assert.equal(touched.has("profileCardSurface"), true);
  assert.equal(touched.has("profileCardRadius"), true);
  assert.deepEqual(result.excludedProperties, []);

  const signal = expand("switchboard.preset.signal.v1");
  assert.deepEqual(signal.inheritedProperties, [
    "channel_node:titleSize",
    "domain_mast:mastIdentityFontFamily",
  ]);
  const signalTouched = signal.operations
    .map((operation) => `${operation.scope.surfaceKey}:${operation.propertyKey}`);
  assert.equal(signalTouched.includes("channel_node:titleSize"), false);
  assert.equal(signalTouched.includes("domain_mast:mastIdentityFontFamily"), false);
});

test("an inherited coordinate still resolves to the recipe base, never a copy", () => {
  const result = expand("switchboard.preset.signal.v1");
  const draft = parseLocalPresentationDraft({
    schemaVersion: PRESENTATION_DRAFT_SCHEMA_VERSION,
    operations: result.operations.map((operation) => ({ ...operation })),
  }, contract);
  const resolved = resolvePresentation({
    contract,
    overrideDocument: createEmptyPresentationOverrides(contract),
    targetContext: targetContext("channel_node", {
      entity: { kind: "channel", id: "synthetic-channel-1", active: true },
      groups: [{ kind: "room", id: "synthetic-room-1", active: true }],
    }),
    localDraft: draft,
  });
  assert.equal(resolved.properties.titleSize.value, 13.5);
  assert.equal(resolved.properties.titleSize.source, "recipe");
  assert.equal(resolved.properties.titleColor.source, "draft");
});

test("one invalid coordinate rejects the entire batch with zero operations", () => {
  // A Verse theme reaching a scope one of its properties refuses cannot be
  // partially applied: the whole batch is void.
  const result = expandNamedPreset({
    contract,
    presetKey: MIDNIGHT,
    target: {
      scopeKind: "entity",
      entityKind: "channel",
      entityId: "synthetic-channel-1",
      authorityValidated: true,
    },
    parseLocalDraft: parseLocalPresentationDraft,
    eligibility: "test",
    isPresetEligible: isNamedPresetEligible,
  });
  assert.equal(result.ok, false);
  assert.deepEqual(result.operations, []);
  assert.deepEqual(result.diagnostics.map((entry) => entry.code), ["incompatible_preset_scope"]);
});

test("a manufactured invalid value voids the whole batch", () => {
  const poisoned = {
    ...contract,
    presentation: {
      ...contract.presentation,
      namedPresets: contract.presentation.namedPresets.map((preset) =>
        preset.presetKey !== MIDNIGHT ? preset : {
          ...preset,
          entries: preset.entries.map((entry, index) =>
            (index === 0 ? { ...entry, value: "#GGGGGG" } : entry)),
        }),
    },
  };
  const result = expandNamedPreset({
    contract: poisoned,
    presetKey: MIDNIGHT,
    target: { scopeKind: "verse", authorityValidated: true },
    parseLocalDraft: parseLocalPresentationDraft,
    eligibility: "test",
    isPresetEligible: isNamedPresetEligible,
  });
  assert.equal(result.ok, false);
  assert.deepEqual(result.operations, []);
  assert.deepEqual(result.diagnostics.map((entry) => entry.code), ["invalid_operation_batch"]);
});

test("granular single-property editing still works after a preset", () => {
  const preset = expand(MIDNIGHT);
  const operations = preset.operations.map((operation) => ({ ...operation }));
  const index = operations.findIndex((operation) =>
    operation.propertyKey === "nodeRadius" && operation.scope.surfaceKey === "channel_node");
  operations[index] = { ...operations[index], value: 4 };
  const draft = parseLocalPresentationDraft({
    schemaVersion: PRESENTATION_DRAFT_SCHEMA_VERSION,
    operations,
  }, contract);
  const resolved = resolvePresentation({
    contract,
    overrideDocument: createEmptyPresentationOverrides(contract),
    targetContext: targetContext("channel_node", {
      entity: { kind: "channel", id: "synthetic-channel-1", active: true },
      groups: [{ kind: "room", id: "synthetic-room-1", active: true }],
    }),
    localDraft: draft,
  });
  assert.equal(resolved.properties.nodeRadius.value, 4);
  assert.equal(resolved.properties.titleColor.value, "#FFFFFF");
});

test("reset after a preset is a delete, and reveals the inherited value", () => {
  const preset = expand(MIDNIGHT);
  const operations = preset.operations
    .filter((operation) => operation.propertyKey !== "titleColor")
    .map((operation) => ({ ...operation }));
  operations.push({
    operation: "delete",
    scope: { kind: "verse", surfaceKey: "channel_node" },
    propertyKey: "titleColor",
  });
  const draft = parseLocalPresentationDraft({
    schemaVersion: PRESENTATION_DRAFT_SCHEMA_VERSION,
    operations,
  }, contract);
  const deletes = draft.operations.filter((operation) => operation.operation === "delete");
  assert.equal(deletes.length, 1);
  assert.equal("value" in deletes[0], false);
  const resolved = resolvePresentation({
    contract,
    overrideDocument: createEmptyPresentationOverrides(contract),
    targetContext: targetContext("channel_node", {
      entity: { kind: "channel", id: "synthetic-channel-1", active: true },
      groups: [{ kind: "room", id: "synthetic-room-1", active: true }],
    }),
    localDraft: draft,
  });
  assert.equal(resolved.properties.titleColor.value, "#EAEDF3");
  assert.equal(resolved.properties.titleColor.source, "recipe");
});

test("removing preset-created draft entries restores the canonical base", () => {
  const preset = expand(MIDNIGHT);
  const removal = preset.operations.map((operation) => ({
    operation: "delete",
    scope: { ...operation.scope },
    propertyKey: operation.propertyKey,
  }));
  const draft = parseLocalPresentationDraft({
    schemaVersion: PRESENTATION_DRAFT_SCHEMA_VERSION,
    operations: removal,
  }, contract);
  assert.equal(draft.operations.every((operation) => operation.operation === "delete"), true);
  const resolved = resolvePresentation({
    contract,
    overrideDocument: createEmptyPresentationOverrides(contract),
    targetContext: targetContext("verse_shell"),
    localDraft: draft,
  });
  assert.deepEqual(resolved.properties.shellBackground.value, { mode: "solid", color: "#0A0B0E" });
  assert.equal(resolved.properties.shellBackground.source, "recipe");
});

test("applying a preset never writes a durable override on its own", () => {
  const preset = expand(MIDNIGHT);
  assert.equal(preset.persisted, false);
  const empty = createEmptyPresentationOverrides(contract);
  assert.deepEqual(empty.deltas, []);
  // Persistence only happens if a caller explicitly applies the operations to
  // a durable document — the expander itself returns data.
  const applied = applyPresentationOverrideOperations(
    empty,
    preset.operations.map((operation) => ({ ...operation })),
    contract,
  );
  assert.ok(applied.deltas.length > 0);
  assert.deepEqual(createEmptyPresentationOverrides(contract).deltas, []);
});

test("switching presets replaces every shared coordinate deterministically", () => {
  const midnight = expand(MIDNIGHT);
  const kiosk = expand(KIOSK);
  const document = applyPresentationOverrideOperations(
    createEmptyPresentationOverrides(contract),
    midnight.operations.map((operation) => ({ ...operation })),
    contract,
  );
  const switched = applyPresentationOverrideOperations(
    document,
    kiosk.operations.map((operation) => ({ ...operation })),
    contract,
  );
  const shell = switched.deltas.find((delta) => delta.scope.surfaceKey === "verse_shell");
  assert.deepEqual(shell.values.shellBackground, { mode: "solid", color: "#0C0C0C" });
  const reparsed = parsePresentationOverrides(JSON.parse(JSON.stringify(switched)), contract);
  assert.equal(
    JSON.stringify(reparsed.deltas),
    JSON.stringify(switched.deltas),
  );
});

test("a Verse-scope preset is inherited by an entity created afterwards", () => {
  const preset = expand(MIDNIGHT);
  const document = applyPresentationOverrideOperations(
    createEmptyPresentationOverrides(contract),
    preset.operations.map((operation) => ({ ...operation })),
    contract,
  );
  const resolved = resolvePresentation({
    contract,
    overrideDocument: document,
    targetContext: targetContext("channel_node", {
      entity: { kind: "channel", id: "synthetic-channel-created-later", active: true },
      groups: [{ kind: "room", id: "synthetic-room-created-later", active: true }],
    }),
  });
  assert.equal(resolved.properties.titleColor.value, "#FFFFFF");
  assert.equal(resolved.properties.titleColor.source, "verse");
});

test("a Verse theme touches only the surfaces it declares", () => {
  const result = expand(MIDNIGHT);
  const surfaces = [...new Set(result.operations.map((operation) => operation.scope.surfaceKey))];
  assert.deepEqual(surfaces.sort(), [
    "channel_node",
    "composer",
    "context_pane",
    "domain_mast",
    "floor",
    "profile_card",
    "stage",
    "verse_shell",
  ]);
});

test("a surface preset touches only its selected compatible surface", () => {
  const raw = rawSyntheticSwitchboardContract();
  raw.presentation.namedPresets = [{
    presetKey: "switchboard.preset.stageOnly.v1",
    version: "1.0.0",
    status: "frozen",
    labelKey: "switchboard.preset.stageOnly.label",
    descriptionKey: "switchboard.preset.stageOnly.description",
    kind: "surface_preset",
    surfaceCompatibility: ["stage"],
    allowedScopes: [{ kind: "surface" }],
    entries: [
      { surfaceKey: "stage", propertyKey: "stageSurface", value: { mode: "solid", color: "#101216" } },
      { surfaceKey: "stage", propertyKey: "messageBodyColor", value: "#BEC5D2" },
    ],
    inheritance: {
      inherited: [
        { surfaceKey: "stage", propertyKey: "messageAuthorColor" },
        { surfaceKey: "stage", propertyKey: "stageMastSurface" },
      ],
      excluded: [],
    },
    compatibility: { introducedIn: "1.1.0" },
  }];
  const surfaceContract = sealShapeContract(raw, SWITCHBOARD_AUTHORITIES);
  const result = expandNamedPreset({
    contract: surfaceContract,
    presetKey: "switchboard.preset.stageOnly.v1",
    target: { scopeKind: "surface", surfaceKey: "stage", authorityValidated: true },
    parseLocalDraft: parseLocalPresentationDraft,
    isPresetEligible: isNamedPresetEligible,
  });
  assert.equal(result.ok, true);
  assert.equal(result.operations.length, 2);
  assert.deepEqual(
    [...new Set(result.operations.map((operation) => operation.scope.surfaceKey))],
    ["stage"],
  );
  const wrongSurface = expandNamedPreset({
    contract: surfaceContract,
    presetKey: "switchboard.preset.stageOnly.v1",
    target: { scopeKind: "surface", surfaceKey: "floor", authorityValidated: true },
    parseLocalDraft: parseLocalPresentationDraft,
    isPresetEligible: isNamedPresetEligible,
  });
  assert.equal(wrongSurface.ok, false);
  assert.deepEqual(
    wrongSurface.diagnostics.map((entry) => entry.code),
    ["incompatible_preset_surface"],
  );
});

test("an unvalidated or missing target is refused", () => {
  for (const target of [
    null,
    "verse",
    { scopeKind: "verse" },
    { scopeKind: "verse", authorityValidated: false },
    { scopeKind: "verse", authorityValidated: "yes" },
  ]) {
    const result = expandNamedPreset({
      contract,
      presetKey: MIDNIGHT,
      target,
      parseLocalDraft: parseLocalPresentationDraft,
      eligibility: "test",
      isPresetEligible: isNamedPresetEligible,
    });
    assert.equal(result.ok, false);
    assert.deepEqual(
      result.diagnostics.map((entry) => entry.code),
      ["preset_target_not_authority_validated"],
    );
  }
});

test("an unknown preset key fails closed", () => {
  const result = expand("switchboard.preset.doesNotExist.v1");
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics.map((entry) => entry.code), ["unknown_preset_key"]);
});

test("frozen v1 presets are lifecycle-eligible, but the contract stays production-ineligible", () => {
  // "Official v1" is a preset-identity lifecycle fact, not production
  // activation. The frozen preset passes the status gate...
  const result = expandNamedPreset({
    contract,
    presetKey: MIDNIGHT,
    target: { scopeKind: "verse", authorityValidated: true },
    parseLocalDraft: parseLocalPresentationDraft,
    isPresetEligible: isNamedPresetEligible,
  });
  assert.equal(result.ok, true);
  assert.equal(contract.presentation.namedPresets.every((preset) =>
    preset.status === "frozen"), true);

  // ...while the containing synthetic contract can never reach production or
  // create a Verse: it is draft, test-only, and freeze-ineligible.
  assert.equal(contract.identity.status, "draft");
  assert.equal(contract.metadata.testOnly, true);
  assert.deepEqual(contract.metadata.freezeState, {
    canonicalEligible: false,
    newInstanceEligible: false,
  });
});

test("a draft or deprecated preset is refused under production eligibility", () => {
  const raw = rawSyntheticSwitchboardContract();
  const target = raw.presentation.namedPresets
    .find((preset) => preset.presetKey === MIDNIGHT);
  target.status = "draft";
  const draftContract = sealShapeContract(raw, SWITCHBOARD_AUTHORITIES);
  const refused = expandNamedPreset({
    contract: draftContract,
    presetKey: MIDNIGHT,
    target: { scopeKind: "verse", authorityValidated: true },
    parseLocalDraft: parseLocalPresentationDraft,
    isPresetEligible: isNamedPresetEligible,
  });
  assert.equal(refused.ok, false);
  assert.deepEqual(refused.diagnostics.map((entry) => entry.code), ["ineligible_preset_status"]);
  assert.equal(refused.diagnostics[0].reasonKey, "preset.status.draft");

  const rawDeprecated = rawSyntheticSwitchboardContract();
  const deprecated = rawDeprecated.presentation.namedPresets
    .find((preset) => preset.presetKey === MIDNIGHT);
  deprecated.status = "deprecated";
  deprecated.compatibility.deprecatedIn = "1.2.0";
  const deprecatedContract = sealShapeContract(rawDeprecated, SWITCHBOARD_AUTHORITIES);
  const gone = expandNamedPreset({
    contract: deprecatedContract,
    presetKey: MIDNIGHT,
    target: { scopeKind: "verse", authorityValidated: true },
    parseLocalDraft: parseLocalPresentationDraft,
    eligibility: "test",
    isPresetEligible: isNamedPresetEligible,
  });
  assert.equal(gone.ok, false);
  assert.equal(gone.diagnostics[0].reasonKey, "preset.status.deprecated");
});

test("a contract that declares no presets fails closed", () => {
  const result = expandNamedPreset({
    contract: makeSyntheticChannelContract(),
    presetKey: MIDNIGHT,
    target: { scopeKind: "verse", authorityValidated: true },
    parseLocalDraft: parseLocalPresentationDraft,
    isPresetEligible: isNamedPresetEligible,
  });
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics.map((entry) => entry.code), ["preset_schema_unavailable"]);
});

test("a stale contract binding is refused", () => {
  const stale = { ...shapeContractBinding(contract), contractHash: `sha256:${"0".repeat(64)}` };
  const result = expand(MIDNIGHT, { scopeKind: "verse", authorityValidated: true }, {
    expectedBinding: stale,
  });
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].reasonKey, "preset.staleContractBinding");
  const fresh = expand(MIDNIGHT, { scopeKind: "verse", authorityValidated: true }, {
    expectedBinding: shapeContractBinding(contract),
  });
  assert.equal(fresh.ok, true);
});

test("the DS-R1 validator must be injected — nothing is revalidated locally", () => {
  const result = expandNamedPreset({
    contract,
    presetKey: MIDNIGHT,
    target: { scopeKind: "verse", authorityValidated: true },
    isPresetEligible: isNamedPresetEligible,
  });
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].reasonKey, "preset.dsR1ValidatorRequired");
});

test("the global batcher still refuses a caller-invented preset descriptor", () => {
  const result = generateAtomicOperationBatch({
    batchKey: "fabricated.preset",
    operations: [{
      operation: "set",
      scope: { kind: "verse", surfaceKey: "verse_shell" },
      propertyKey: "shellBackground",
      value: "#000000",
    }],
    contract,
    parseLocalDraft: parseLocalPresentationDraft,
    presetDescriptor: { presetKey: "invented", entries: [] },
  });
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics.map((entry) => entry.code), ["preset_schema_unavailable"]);
});

test("a malformed preset origin is refused by the batcher", () => {
  const result = generateAtomicOperationBatch({
    batchKey: "switchboard.preset.midnight.v1",
    operations: [{
      operation: "set",
      scope: { kind: "verse", surfaceKey: "verse_shell" },
      propertyKey: "shellBackground",
      value: "#000000",
    }],
    contract,
    parseLocalDraft: parseLocalPresentationDraft,
    presetOrigin: { presetKey: "x", presetVersion: "1.0.0", extra: true },
  });
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].reasonKey, "batch.invalidPresetOrigin");
});

test("expansion output carries no actor authority, transport, or mutation handle", () => {
  const result = expand(MIDNIGHT);
  const canonical = JSON.stringify(result);
  assert.doesNotMatch(canonical, /(?:actorId|userId|memberId|session|token|url|http|supabase|axios)/i);
  assert.equal(Object.isFrozen(result), true);
  assert.equal(typeof result.operations[0], "object");
  for (const value of Object.values(result)) {
    assert.notEqual(typeof value, "function");
  }
});

test("the preset read model is bounded, declarative, and mutation-free", () => {
  const described = describeNamedPreset(contract, MIDNIGHT);
  assert.equal(described.presetKey, MIDNIGHT);
  assert.equal(described.kind, "verse_theme");
  assert.equal(described.setProperties.length, 29);
  assert.deepEqual(described.exclusionReasons, []);
  assert.equal(describeNamedPreset(contract, "nope"), null);
});

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed) {
  process.stderr.write(`Failures: ${failures.join(", ")}\n`);
  process.exitCode = 1;
}
