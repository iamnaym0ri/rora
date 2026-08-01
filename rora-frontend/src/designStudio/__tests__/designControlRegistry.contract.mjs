#!/usr/bin/env node

import assert from "node:assert/strict";

import {
  DESIGN_STUDIO_REGISTRY_CATALOG,
  createRegistryCatalogProjection,
} from "../../../../shared/designStudio/registryCatalog.mjs";
import {
  generateControlOperation,
} from "../../../../shared/designStudio/controlOperations.mjs";
import {
  generateAtomicOperationBatch,
} from "../../../../shared/designStudio/compoundOperations.mjs";
import {
  createControlViewModel,
} from "../../../../shared/designStudio/controlViewModel.mjs";
import {
  applyPresentationOverrideOperations,
  createEmptyPresentationOverrides,
  parseLocalPresentationDraft,
} from "../../../../backend-logic/verseArch/configCore/presentationOverridesSchema.js";
import {
  resolvePresentation,
} from "../../../../backend-logic/verseArch/configCore/presentationResolver.js";
import {
  makeSyntheticChannelContract,
} from "../../../../backend-logic/tests/fixtures/designStudioShapeContracts.mjs";
import {
  createDesignControlRegistry,
} from "../registries/controlRegistry.js";
import {
  createStaticControlLoaderMap,
} from "../registries/staticControlLoaders.js";

let passed = 0;
let failed = 0;
const failures = [];

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failed += 1;
    failures.push(name);
    process.stderr.write(`  ✗ ${name}\n      ${error?.stack || error}\n`);
  }
}

const contract = makeSyntheticChannelContract();
const node = contract.presentation.surfaces.find((surface) => surface.surfaceKey === "channel_node");
const background = node.properties.find((property) => property.propertyKey === "background");
const radius = node.properties.find((property) => property.propertyKey === "radius");
const resource = node.properties.find((property) => property.propertyKey === "backgroundImage");
const scope = Object.freeze({
  kind: "surface",
  surfaceKey: "channel_node",
});
const target = Object.freeze({
  authorityValidated: true,
  recipeKey: contract.identity.recipeKey,
  surfaceKey: "channel_node",
  entity: {
    kind: "channel",
    id: "synthetic-channel-control",
    active: true,
  },
  groups: [{
    kind: "room",
    id: "synthetic-room-control",
    active: true,
  }],
  invalidTargets: [],
});
const loaders = createStaticControlLoaderMap({ includeTestProbes: true });
const registry = createDesignControlRegistry({
  catalogProjection: createRegistryCatalogProjection(),
  loaderMap: loaders,
  eligibility: "test",
});

function definition(key) {
  return registry.get(key);
}

process.stdout.write("Design Studio DS-R2 — control registry and operations\n");

await test("factory is frozen, exact-versioned, deterministic, and production dormant", () => {
  assert.equal(Object.isFrozen(registry), true);
  assert.equal(registry.version, "1");
  assert.deepEqual(
    registry.list().map((entry) => entry.key),
    DESIGN_STUDIO_REGISTRY_CATALOG.controlDefinitions.map((entry) => entry.key),
  );
  assert.throws(
    () => createDesignControlRegistry({
      catalogProjection: createRegistryCatalogProjection(),
      registryVersion: "2",
    }),
    (error) => error?.code === "unknown_registry_version",
  );
});

await test("every initial family accepts its exact kind and rejects an incompatible kind", () => {
  const cases = [
    ["enum.segmented.v1", { kind: "enum", values: ["a", "b"] }],
    ["enum.select.v1", { kind: "enum", values: ["a", "b"] }],
    ["color.solid.v1", { kind: "color", formats: ["hex6"] }],
    ["color.palette.v1", { kind: "color", formats: ["hex6"] }],
    ["typography.family.v1", { kind: "fontFamily", values: ["spaceGrotesk"] }],
    ["typography.weight.v1", { kind: "fontWeight", values: [600] }],
    ["number.range.v1", { kind: "number", min: 0, max: 10, step: 1, unit: "unitless" }],
    ["length.range.v1", { kind: "length", min: 0, max: 10, step: 1, unit: "rem" }],
    ["radius.range.v1", { kind: "length", min: 0, max: 10, step: 1, unit: "px" }],
    ["spacing.range.v1", { kind: "length", min: 0, max: 10, step: 1, unit: "rem" }],
    ["shadow.preset.v1", { kind: "shadow", values: ["flat"] }],
    ["resource.image.v1", { kind: "resourceImage", allowedCrops: ["cover"], altRequired: true }],
    ["inherit.reset.v1", { kind: "boolean", justificationKey: "synthetic.visual" }],
  ];
  for (const [key, valueSchema] of cases) {
    const property = {
      propertyKey: `synthetic.${key}`,
      labelKey: "synthetic.label",
      controlKey: key,
      valueSchema,
      allowedScopes: [{ kind: "surface" }],
      inheritance: { reset: "delete_delta" },
    };
    const accepted = registry.supports(property, { contract, selectedScope: scope });
    assert.equal(accepted.supported, true, key);
    assert.deepEqual(accepted.valueConstraints, valueSchema, key);
    const incompatible = registry.supports({
      ...property,
      valueSchema: { kind: key === "inherit.reset.v1" ? "unknown" : "boolean" },
    }, { contract, selectedScope: scope });
    assert.equal(incompatible.supported, false, key);
    assert.ok(incompatible.diagnostics.some((entry) => entry.code === "incompatible_value_kind"));
  }
});

await test("bounds, enum options, unit, selected scope, and no actor inference are preserved", () => {
  const compatible = registry.supports(radius, { contract, selectedScope: scope });
  assert.deepEqual(compatible.valueConstraints, radius.valueSchema);
  assert.equal(compatible.selectedScopeKind, "surface");
  assert.equal(compatible.actorAuthorityInferred, false);
  assert.equal(compatible.resetCapability, true);

  const wrongScope = registry.supports(radius, {
    contract,
    selectedScope: {
      kind: "group",
      surfaceKey: "channel_node",
      groupKind: "undeclared",
      groupId: "synthetic-group",
    },
  });
  assert.equal(wrongScope.supported, false);
  assert.ok(wrongScope.diagnostics.some((entry) => entry.code === "incompatible_scope"));
});

await test("set operation canonicalizes and revalidates through DS-R1", () => {
  const generated = generateControlOperation({
    contract,
    property: background,
    definition: definition("color.solid.v1"),
    scope,
    action: "set",
    value: "#aabbcc",
    parseLocalDraft: parseLocalPresentationDraft,
  });
  assert.equal(generated.ok, true);
  assert.equal(generated.operation.value, "#AABBCC");
  assert.deepEqual(
    parseLocalPresentationDraft({
      schemaVersion: 1,
      operations: [generated.operation],
    }, contract).operations[0],
    generated.operation,
  );
});

await test("invalid value emits typed diagnostic and no operation", () => {
  const generated = generateControlOperation({
    contract,
    property: radius,
    definition: definition("radius.range.v1"),
    scope,
    action: "set",
    value: 900,
    parseLocalDraft: parseLocalPresentationDraft,
  });
  assert.equal(generated.ok, false);
  assert.equal(generated.operation, null);
  assert.equal(generated.diagnostics[0].code, "invalid_operation_generation");
});

await test("reset emits only DS-R1 delete and reveals inherited value", () => {
  let overrides = createEmptyPresentationOverrides(contract);
  overrides = applyPresentationOverrideOperations(overrides, [{
    operation: "set",
    scope,
    propertyKey: "radius",
    value: 22,
  }], contract);
  const reset = generateControlOperation({
    contract,
    property: radius,
    definition: definition("radius.range.v1"),
    scope,
    action: "delete",
    parseLocalDraft: parseLocalPresentationDraft,
  });
  assert.deepEqual(reset.operation, {
    operation: "delete",
    scope,
    propertyKey: "radius",
  });
  const resetDocument = applyPresentationOverrideOperations(overrides, [reset.operation], contract);
  const resolved = resolvePresentation({
    contract,
    overrideDocument: resetDocument,
    targetContext: target,
  });
  assert.equal(resolved.properties.radius.value, 12);
  assert.equal(resolved.properties.radius.source, "recipe");
});

await test("Resource image remains logically compatible but set authority-inactive until DS-R4", () => {
  const compatibility = registry.supports(resource, { contract, selectedScope: scope });
  assert.equal(compatibility.supported, true);
  assert.equal(compatibility.operationEligible, false);
  assert.deepEqual(compatibility.missingAuthorityHooks, ["resourceCore.descriptorAuthority.v1"]);
  const generated = generateControlOperation({
    contract,
    property: resource,
    definition: definition("resource.image.v1"),
    scope,
    action: "set",
    value: {
      resourceId: "synthetic-resource",
      alt: "Fixture",
      crop: "cover",
      focalPoint: { x: 0.5, y: 0.5 },
    },
    parseLocalDraft: parseLocalPresentationDraft,
  });
  assert.equal(generated.ok, false);
  assert.equal(generated.operation, null);
  assert.equal(generated.diagnostics[0].code, "unsupported_control");
});

await test("atomic batch validates declared properties and orders deterministically", () => {
  const batch = generateAtomicOperationBatch({
    batchKey: "synthetic.batch.one",
    operations: [
      { operation: "set", scope, propertyKey: "radius", value: 18 },
      { operation: "set", scope, propertyKey: "background", value: "#202020" },
    ],
    contract,
    parseLocalDraft: parseLocalPresentationDraft,
  });
  assert.equal(batch.ok, true);
  assert.equal(batch.atomic, true);
  assert.equal(batch.persisted, false);
  assert.deepEqual(batch.operations.map((entry) => entry.propertyKey), ["background", "radius"]);
  assert.deepEqual(batch.affectedProperties, [
    "channel_node:background",
    "channel_node:radius",
  ]);
});

await test("duplicate operations use explicit last-input-wins before DS-R1 validation", () => {
  const batch = generateAtomicOperationBatch({
    batchKey: "synthetic.batch.duplicate",
    operations: [
      { operation: "set", scope, propertyKey: "radius", value: 16 },
      { operation: "set", scope, propertyKey: "radius", value: 20 },
    ],
    contract,
    parseLocalDraft: parseLocalPresentationDraft,
  });
  assert.equal(batch.ok, true);
  assert.equal(batch.duplicateRule, "last_input_wins");
  assert.equal(batch.operations.length, 1);
  assert.equal(batch.operations[0].value, 20);
});

await test("undeclared property, mixed scope, and named preset fail closed", () => {
  const undeclared = generateAtomicOperationBatch({
    batchKey: "synthetic.batch.unknown",
    operations: [{ operation: "set", scope, propertyKey: "arbitraryCss", value: "none" }],
    contract,
    parseLocalDraft: parseLocalPresentationDraft,
  });
  assert.equal(undeclared.ok, false);

  const mixed = generateAtomicOperationBatch({
    batchKey: "synthetic.batch.mixed",
    operations: [
      { operation: "set", scope, propertyKey: "radius", value: 18 },
      {
        operation: "set",
        scope: { kind: "verse", surfaceKey: "channel_node" },
        propertyKey: "background",
        value: "#202020",
      },
    ],
    contract,
    parseLocalDraft: parseLocalPresentationDraft,
  });
  assert.equal(mixed.ok, false);
  assert.equal(mixed.diagnostics[0].reasonKey, "batch.mixedScopesUnsupported");

  const preset = generateAtomicOperationBatch({
    batchKey: "synthetic.preset",
    operations: [{ operation: "set", scope, propertyKey: "radius", value: 18 }],
    contract,
    parseLocalDraft: parseLocalPresentationDraft,
    presetDescriptor: { presetKey: "invented" },
  });
  assert.equal(preset.ok, false);
  assert.equal(preset.diagnostics[0].code, "preset_schema_unavailable");
});

await test("control view model is bounded, declarative, and authority-free", () => {
  const resolved = resolvePresentation({
    contract,
    overrideDocument: createEmptyPresentationOverrides(contract),
    targetContext: target,
  });
  const localDraft = parseLocalPresentationDraft({
    schemaVersion: 1,
    operations: [{
      operation: "set",
      scope,
      propertyKey: "radius",
      value: 18,
    }],
  }, contract);
  const viewModel = createControlViewModel({
    contract,
    property: radius,
    definition: definition("radius.range.v1"),
    resolvedProperty: resolved.properties.radius,
    selectedScope: scope,
    localDraft,
  });
  assert.equal(viewModel.currentValue, 12);
  assert.equal(viewModel.currentSource, "recipe");
  assert.deepEqual(viewModel.draft, { operation: "set", value: 18 });
  assert.equal(viewModel.operationDescriptors.persistsDirectly, false);
  assert.doesNotMatch(JSON.stringify(viewModel), /endpoint|callback|actor|authorityValidated/);
  assert.equal(Object.isFrozen(viewModel), true);
});

await test("literal loader map is lazy, exact, and loads only the requested probe", async () => {
  const noProbes = createStaticControlLoaderMap();
  assert.equal(noProbes.listKeys().length, 0);
  const loaded = await registry.load("color.solid.v1");
  assert.equal(loaded.loaderKey, "loader.color.solid.v1");
  assert.equal(loaded.probeMarker, "DS_R2_CONTROL_PROBE__color_solid");
  assert.throws(
    () => registry.get("unknown.control.v1"),
    (error) => error?.code === "unknown_control_key",
  );
});

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed) {
  process.stderr.write(`Failures: ${failures.join(", ")}\n`);
  process.exitCode = 1;
}

