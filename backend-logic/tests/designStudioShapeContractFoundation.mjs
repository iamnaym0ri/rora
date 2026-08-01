#!/usr/bin/env node

import assert from "node:assert/strict";

import {
  ensureCompatiblePresentationOverrides,
  shapeContractBinding,
} from "../verseArch/shapeContracts/compatibility.js";
import {
  createCompatibilityUpgradeRegistry,
  NO_COMPATIBILITY_UPGRADES,
} from "../verseArch/shapeContracts/compatibilityUpgrades.js";
import { canonicalizeShapeValue } from "../verseArch/shapeContracts/shapeContractCanonicalize.js";
import { computeShapeContractHash } from "../verseArch/shapeContracts/shapeContractHash.js";
import {
  assertShapeContractEligibility,
  loadShapeContract,
} from "../verseArch/shapeContracts/shapeContractLoader.js";
import {
  parseShapeContract,
  sealShapeContract,
} from "../verseArch/shapeContracts/shapeContractSchema.js";
import {
  createShapeContractRegistry,
} from "../verseArch/shapeContracts/shapeContractRegistry.js";
import {
  PresentationFoundationError,
} from "../verseArch/shapeContracts/shapeContractErrors.js";
import {
  createEmptyPresentationOverrides,
  parsePresentationOverrides,
} from "../verseArch/configCore/presentationOverridesSchema.js";
import {
  SYNTHETIC_AUTHORITIES,
  makeSyntheticChannelContract,
  makeSyntheticMinimalContract,
  rawSyntheticChannelContract,
  rawSyntheticMinimalContract,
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

function expectCode(fn, code) {
  assert.throws(fn, (error) => error?.code === code, `expected typed code ${code}`);
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function reverseInsertionOrder(value) {
  if (Array.isArray(value)) return [...value].reverse().map(reverseInsertionOrder);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value)
      .reverse()
      .map(([key, child]) => [key, reverseInsertionOrder(child)]),
  );
}

const channel = makeSyntheticChannelContract();
const minimal = makeSyntheticMinimalContract();

process.stdout.write("Design Studio DS-R1 — Shape Contract foundation\n");

test("synthetic channel-like draft contract parses and remains test-only", () => {
  assert.equal(channel.identity.archetypeKey, "test_chat");
  assert.equal(channel.identity.recipeKey, "synthetic_channel_recipe");
  assert.equal(channel.identity.status, "draft");
  assert.equal(channel.metadata.testOnly, true);
  assert.equal(channel.metadata.freezeState.canonicalEligible, false);
  assert.equal(channel.metadata.freezeState.newInstanceEligible, false);
  assert.ok(channel.presentation.surfaces.some((surface) => surface.surfaceKey === "channel_node"));
  assert.equal(Object.isFrozen(channel), true);
});

test("minimal non-channel contract proves recipe-agnostic structure", () => {
  assert.equal(minimal.structure.entityKinds.length, 0);
  assert.equal(minimal.structure.relationships.length, 0);
  assert.equal(minimal.presentation.profileSurface, null);
  assert.deepEqual(minimal.presentation.surfaces[0].targetScopes.map((scope) => scope.kind), [
    "surface",
    "verse",
  ]);
});

test("deterministic hash is insertion-order and semantic-set-order independent", () => {
  const reordered = sealShapeContract(
    reverseInsertionOrder(rawSyntheticChannelContract()),
    SYNTHETIC_AUTHORITIES,
  );
  assert.equal(reordered.identity.contractHash, channel.identity.contractHash);
  assert.equal(computeShapeContractHash(reordered), channel.identity.contractHash);
  assert.equal(canonicalizeShapeValue(reordered), canonicalizeShapeValue(channel));
});

test("stored hash excludes only itself and every normative edit changes it", () => {
  const edited = rawSyntheticChannelContract();
  edited.presentation.surfaces
    .find((surface) => surface.surfaceKey === "channel_node")
    .baseValues.radius = 13;
  const sealed = sealShapeContract(edited, SYNTHETIC_AUTHORITIES);
  assert.notEqual(sealed.identity.contractHash, channel.identity.contractHash);
});

test("incorrect supplied hash fails closed", () => {
  const bad = clone(channel);
  bad.identity.contractHash = `sha256:${"0".repeat(64)}`;
  expectCode(() => parseShapeContract(bad, SYNTHETIC_AUTHORITIES), "invalid_contract_hash");
});

test("unsupported contract schema version fails with stable type", () => {
  const bad = rawSyntheticChannelContract();
  bad.identity.contractSchemaVersion = "9.0.0";
  expectCode(() => sealShapeContract(bad, SYNTHETIC_AUTHORITIES), "unsupported_contract_schema_version");
});

test("unknown root region and nested property fail strict parsing", () => {
  const root = rawSyntheticChannelContract();
  root.javascript = "alert(1)";
  expectCode(() => sealShapeContract(root, SYNTHETIC_AUTHORITIES), "invalid_contract");

  const nested = rawSyntheticChannelContract();
  nested.presentation.surfaces[0].rawCss = "body{display:none}";
  expectCode(() => sealShapeContract(nested, SYNTHETIC_AUTHORITIES), "invalid_contract");
});

test("declarative boundary rejects HTML/JS/CSS/module/remote URL content", () => {
  for (const hostile of [
    "<script>alert(1)</script>",
    "javascript:alert(1)",
    "body { display:none }",
    "https://evil.invalid/module.js",
    "../renderer.jsx",
  ]) {
    const bad = rawSyntheticChannelContract();
    bad.presentation.profileSurface.optionalFields[0] = {
      fieldKey: "bio",
      absence: { mode: "safe_literal", fallback: hostile },
    };
    expectCode(() => sealShapeContract(bad, SYNTHETIC_AUTHORITIES), "invalid_contract");
  }
});

test("functions and cyclic values cannot enter a contract", () => {
  const withFunction = rawSyntheticChannelContract();
  withFunction.metadata.callback = () => true;
  expectCode(() => sealShapeContract(withFunction, SYNTHETIC_AUTHORITIES), "invalid_contract");

  const cyclic = rawSyntheticChannelContract();
  cyclic.self = cyclic;
  expectCode(() => sealShapeContract(cyclic, SYNTHETIC_AUTHORITIES), "invalid_contract");
});

test("unknown renderer, control, and preview authority keys fail closed", () => {
  const renderer = rawSyntheticChannelContract();
  renderer.presentation.surfaces[0].rendererKey = "synthetic.unknown.renderer";
  expectCode(() => sealShapeContract(renderer, SYNTHETIC_AUTHORITIES), "unknown_renderer_key");

  const control = rawSyntheticChannelContract();
  control.presentation.surfaces[0].properties[0].controlKey = "unknown.control.v1";
  expectCode(() => sealShapeContract(control, SYNTHETIC_AUTHORITIES), "unknown_control_key");

  const preview = rawSyntheticChannelContract();
  preview.presentation.surfaces[0].previewKey = "unknown.preview.v1";
  expectCode(() => sealShapeContract(preview, SYNTHETIC_AUTHORITIES), "unknown_preview_key");
});

test("duplicate surfaces and duplicate properties are rejected", () => {
  const duplicateSurface = rawSyntheticChannelContract();
  duplicateSurface.presentation.surfaces.push(clone(duplicateSurface.presentation.surfaces[0]));
  expectCode(() => sealShapeContract(duplicateSurface, SYNTHETIC_AUTHORITIES), "invalid_contract");

  const duplicateProperty = rawSyntheticChannelContract();
  const surface = duplicateProperty.presentation.surfaces.find((entry) => entry.surfaceKey === "channel_node");
  surface.properties.push(clone(surface.properties[0]));
  expectCode(() => sealShapeContract(duplicateProperty, SYNTHETIC_AUTHORITIES), "invalid_contract");
});

test("base values, enum defaults, numeric bounds, and Resource descriptors validate", () => {
  const badEnum = rawSyntheticMinimalContract();
  badEnum.presentation.surfaces[0].baseValues.accentPreset = "not_allowed";
  expectCode(() => sealShapeContract(badEnum, SYNTHETIC_AUTHORITIES), "invalid_base_value");

  const badBounds = rawSyntheticChannelContract();
  badBounds.presentation.surfaces
    .find((surface) => surface.surfaceKey === "channel_node")
    .baseValues.radius = 33;
  expectCode(() => sealShapeContract(badBounds, SYNTHETIC_AUTHORITIES), "invalid_base_value");

  const withResourceBase = rawSyntheticChannelContract();
  const node = withResourceBase.presentation.surfaces.find((surface) => surface.surfaceKey === "channel_node");
  node.baseValues.backgroundImage = {
    resourceId: "resource-test-1",
    alt: "Synthetic backdrop",
    crop: "cover",
    focalPoint: { x: 0.5, y: 0.4 },
  };
  const sealed = sealShapeContract(withResourceBase, SYNTHETIC_AUTHORITIES);
  assert.equal(
    sealed.presentation.surfaces
      .find((surface) => surface.surfaceKey === "channel_node")
      .baseValues.backgroundImage.resourceId,
    "resource-test-1",
  );
});

test("invalid Resource descriptor rejects raw/signed URLs and malformed focal points", () => {
  for (const resourceId of [
    "https://cdn.invalid/image.png",
    "signed-url?token=secret",
  ]) {
    const bad = rawSyntheticChannelContract();
    const node = bad.presentation.surfaces.find((surface) => surface.surfaceKey === "channel_node");
    node.baseValues.backgroundImage = {
      resourceId,
      alt: "Backdrop",
      crop: "cover",
      focalPoint: { x: 0.5, y: 0.5 },
    };
    expectCode(() => sealShapeContract(bad, SYNTHETIC_AUTHORITIES), "invalid_base_value");
  }
  const focal = rawSyntheticChannelContract();
  const node = focal.presentation.surfaces.find((surface) => surface.surfaceKey === "channel_node");
  node.baseValues.backgroundImage = {
    resourceId: "resource-ok",
    alt: "Backdrop",
    crop: "cover",
    focalPoint: { x: 4, y: 0.5 },
  };
  expectCode(() => sealShapeContract(focal, SYNTHETIC_AUTHORITIES), "invalid_base_value");
});

test("group kinds, entity bindings, and unsupported scopes fail closed", () => {
  const group = rawSyntheticChannelContract();
  group.presentation.surfaces
    .find((surface) => surface.surfaceKey === "channel_node")
    .targetScopes.push({ kind: "group", entityKind: "undeclared" });
  expectCode(() => sealShapeContract(group, SYNTHETIC_AUTHORITIES), "invalid_scope");

  const wrongEntity = rawSyntheticChannelContract();
  wrongEntity.presentation.surfaces
    .find((surface) => surface.surfaceKey === "channel_node")
    .targetScopes = [{ kind: "entity", entityKind: "room" }];
  expectCode(() => sealShapeContract(wrongEntity, SYNTHETIC_AUTHORITIES), "invalid_scope");

  const arbitrary = rawSyntheticChannelContract();
  arbitrary.presentation.surfaces[0].targetScopes.push({ kind: "selector", value: ".node" });
  expectCode(() => sealShapeContract(arbitrary, SYNTHETIC_AUTHORITIES), "invalid_scope");

  const ambiguousGroups = rawSyntheticChannelContract();
  ambiguousGroups.structure.entityKinds.push({ key: "category" });
  ambiguousGroups.structure.relationships.push({
    parentKind: "category",
    childKind: "channel",
  });
  const ambiguousNode = ambiguousGroups.presentation.surfaces.find(
    (surface) => surface.surfaceKey === "channel_node",
  );
  ambiguousNode.targetScopes.push({ kind: "group", entityKind: "category" });
  ambiguousNode.properties.find((property) => property.propertyKey === "background")
    .allowedScopes.push({ kind: "group", entityKind: "category" });
  expectCode(
    () => sealShapeContract(ambiguousGroups, SYNTHETIC_AUTHORITIES),
    "invalid_scope",
  );
});

test("dependency cycles and non-color contrast references are rejected", () => {
  const cycle = rawSyntheticChannelContract();
  const node = cycle.presentation.surfaces.find((surface) => surface.surfaceKey === "channel_node");
  node.properties.find((property) => property.propertyKey === "background").dependencies = [
    { propertyKey: "titleColor" },
  ];
  expectCode(() => sealShapeContract(cycle, SYNTHETIC_AUTHORITIES), "invalid_dependency");

  const nonColor = rawSyntheticChannelContract();
  const node2 = nonColor.presentation.surfaces.find((surface) => surface.surfaceKey === "channel_node");
  node2.properties.find((property) => property.propertyKey === "titleColor").accessibility.contrastAgainst = {
    propertyKey: "radius",
  };
  expectCode(() => sealShapeContract(nonColor, SYNTHETIC_AUTHORITIES), "invalid_dependency");
});

test("cross-surface dependencies require an exact sanctioned edge", () => {
  const unsanctioned = rawSyntheticChannelContract();
  const node = unsanctioned.presentation.surfaces.find(
    (surface) => surface.surfaceKey === "channel_node",
  );
  node.properties.find((property) => property.propertyKey === "background").dependencies = [{
    surfaceKey: "verse_shell",
    propertyKey: "surfaceColor",
  }];
  expectCode(
    () => sealShapeContract(unsanctioned, SYNTHETIC_AUTHORITIES),
    "invalid_dependency",
  );

  const sanctioned = rawSyntheticChannelContract();
  const node2 = sanctioned.presentation.surfaces.find(
    (surface) => surface.surfaceKey === "channel_node",
  );
  node2.properties.find((property) => property.propertyKey === "background").dependencies = [{
    surfaceKey: "verse_shell",
    propertyKey: "surfaceColor",
  }];
  sanctioned.presentation.crossSurfaceDependencyAllowlist.push({
    fromSurfaceKey: "channel_node",
    fromPropertyKey: "background",
    toSurfaceKey: "verse_shell",
    toPropertyKey: "surfaceColor",
  });
  assert.equal(
    sealShapeContract(sanctioned, SYNTHETIC_AUTHORITIES)
      .presentation.crossSurfaceDependencyAllowlist.length,
    1,
  );
});

test("incoherent numeric descriptors and duplicate semantic values reject", () => {
  const incoherent = rawSyntheticChannelContract();
  const node = incoherent.presentation.surfaces.find(
    (surface) => surface.surfaceKey === "channel_node",
  );
  const radius = node.properties.find((property) => property.propertyKey === "radius");
  radius.valueSchema.min = 20;
  radius.valueSchema.max = 10;
  expectCode(() => sealShapeContract(incoherent, SYNTHETIC_AUTHORITIES), "invalid_value_schema");

  const duplicateEnum = rawSyntheticMinimalContract();
  duplicateEnum.presentation.surfaces[0].properties[0].valueSchema.values.push("calm");
  expectCode(
    () => sealShapeContract(duplicateEnum, SYNTHETIC_AUTHORITIES),
    "invalid_value_schema",
  );
});

test("profile safe vocabulary prevents private required fields on public/member surfaces", () => {
  const bad = rawSyntheticChannelContract();
  bad.presentation.profileSurface.requiredFields.push("private_note");
  expectCode(() => sealShapeContract(bad, SYNTHETIC_AUTHORITIES), "incompatible_profile_payload");
});

test("profile presentation cannot declare privacy/role/badge/status mutability", () => {
  for (const forbidden of ["privacy", "roleColor", "badgeVisibility", "membershipStatus"]) {
    const bad = rawSyntheticChannelContract();
    bad.presentation.profileSurface.mutablePropertyKeys.push(forbidden);
    expectCode(() => sealShapeContract(bad, SYNTHETIC_AUTHORITIES), "incompatible_profile_payload");
  }
});

test("general presentation properties cannot claim product-logic or protected semantics", () => {
  const logical = rawSyntheticChannelContract();
  const node = logical.presentation.surfaces.find((surface) => surface.surfaceKey === "channel_node");
  node.properties[0].propertyKey = "deleteEntity";
  node.baseValues.deleteEntity = node.baseValues.background;
  delete node.baseValues.background;
  expectCode(() => sealShapeContract(logical, SYNTHETIC_AUTHORITIES), "invalid_contract");

  const protectedSemantic = rawSyntheticChannelContract();
  const node2 = protectedSemantic.presentation.surfaces.find(
    (surface) => surface.surfaceKey === "channel_node",
  );
  node2.properties[0].propertyKey = "focusRingColor";
  node2.baseValues.focusRingColor = node2.baseValues.background;
  delete node2.baseValues.background;
  expectCode(
    () => sealShapeContract(protectedSemantic, SYNTHETIC_AUTHORITIES),
    "invalid_contract",
  );
});

test("status eligibility permits draft development, only frozen canonical, and no deprecated birth", () => {
  assert.equal(loadShapeContract(channel, { purpose: "development" }), channel);
  expectCode(
    () => assertShapeContractEligibility(channel, { purpose: "canonical_runtime" }),
    "ineligible_contract_status",
  );
  expectCode(
    () => assertShapeContractEligibility(channel, { purpose: "new_instance" }),
    "ineligible_contract_status",
  );

  const frozenRaw = rawSyntheticMinimalContract();
  frozenRaw.identity.status = "frozen";
  frozenRaw.metadata.freezeState = { canonicalEligible: true, newInstanceEligible: true };
  const frozen = sealShapeContract(frozenRaw, SYNTHETIC_AUTHORITIES);
  assert.equal(assertShapeContractEligibility(frozen, { purpose: "canonical_runtime" }), frozen);
  assert.equal(assertShapeContractEligibility(frozen, { purpose: "new_instance" }), frozen);

  const deprecatedRaw = rawSyntheticMinimalContract();
  deprecatedRaw.identity.status = "deprecated";
  deprecatedRaw.metadata.freezeState = { canonicalEligible: false, newInstanceEligible: false };
  const deprecated = sealShapeContract(deprecatedRaw, SYNTHETIC_AUTHORITIES);
  assert.equal(assertShapeContractEligibility(deprecated, { purpose: "history" }), deprecated);
  expectCode(
    () => assertShapeContractEligibility(deprecated, { purpose: "new_instance" }),
    "ineligible_contract_status",
  );
});

test("registry is injected, exact, deterministic, and contains no real recipe", () => {
  const registry = createShapeContractRegistry([minimal, channel], {
    ...SYNTHETIC_AUTHORITIES,
    purpose: "development",
  });
  assert.deepEqual(registry.list().map((entry) => entry.identity.recipeKey), [
    "synthetic_minimal_recipe",
    "synthetic_channel_recipe",
  ]);
  assert.equal(registry.getExact(shapeContractBinding(channel)), channel);
  assert.equal(registry.getExact({ ...shapeContractBinding(channel), contractHash: `sha256:${"f".repeat(64)}` }), null);
});

test("unknown upgrade fails closed and deterministic reviewed upgrade fully revalidates", () => {
  const current = createEmptyPresentationOverrides(channel);
  const oldBinding = {
    ...current.binding,
    presentationCapabilityVersion: "0.9.0",
    contractHash: `sha256:${"a".repeat(64)}`,
  };
  const old = { ...clone(current), binding: oldBinding };
  expectCode(() => ensureCompatiblePresentationOverrides({
    contract: channel,
    document: old,
    parseOverride: parsePresentationOverrides,
    upgradeRegistry: NO_COMPATIBILITY_UPGRADES,
  }), "unknown_compatibility_upgrade");

  const registry = createCompatibilityUpgradeRegistry([{
    upgradeKey: channel.compatibility.upgradeKey,
    from: oldBinding,
    to: current.binding,
    transform(document) {
      return { ...clone(document), binding: { ...current.binding } };
    },
  }]);
  const upgraded = ensureCompatiblePresentationOverrides({
    contract: channel,
    document: old,
    parseOverride: parsePresentationOverrides,
    upgradeRegistry: registry,
  });
  assert.deepEqual(upgraded.binding, current.binding);
});

test("upgrade output must fully revalidate and cannot preserve unknown properties", () => {
  const current = createEmptyPresentationOverrides(channel);
  const oldBinding = {
    ...current.binding,
    presentationCapabilityVersion: "0.8.0",
    contractHash: `sha256:${"b".repeat(64)}`,
  };
  const registry = createCompatibilityUpgradeRegistry([{
    upgradeKey: channel.compatibility.upgradeKey,
    from: oldBinding,
    to: current.binding,
    transform(document) {
      return {
        ...clone(document),
        binding: { ...current.binding },
        deltas: [{
          scope: { kind: "surface", surfaceKey: "channel_node" },
          values: { arbitraryCss: "display:none" },
        }],
      };
    },
  }]);
  expectCode(() => ensureCompatiblePresentationOverrides({
    contract: channel,
    document: { ...clone(current), binding: oldBinding },
    parseOverride: parsePresentationOverrides,
    upgradeRegistry: registry,
  }), "unknown_property");
});

test("reviewed compatibility transform cannot mutate its input document", () => {
  const current = createEmptyPresentationOverrides(channel);
  const oldBinding = {
    ...current.binding,
    presentationCapabilityVersion: "0.7.0",
    contractHash: `sha256:${"c".repeat(64)}`,
  };
  const old = { ...clone(current), binding: oldBinding };
  const before = canonicalizeShapeValue(old);
  const registry = createCompatibilityUpgradeRegistry([{
    upgradeKey: channel.compatibility.upgradeKey,
    from: oldBinding,
    to: current.binding,
    transform(document) {
      document.binding = { ...current.binding };
      return document;
    },
  }]);
  const upgraded = ensureCompatiblePresentationOverrides({
    contract: channel,
    document: old,
    parseOverride: parsePresentationOverrides,
    upgradeRegistry: registry,
  });
  assert.deepEqual(upgraded.binding, current.binding);
  assert.equal(canonicalizeShapeValue(old), before);
});

test("compatibility transform exceptions and executable output become stable typed failures", () => {
  const current = createEmptyPresentationOverrides(channel);
  const oldBinding = {
    ...current.binding,
    presentationCapabilityVersion: "0.6.0",
    contractHash: `sha256:${"d".repeat(64)}`,
  };
  const old = { ...clone(current), binding: oldBinding };
  for (const transform of [
    () => {
      throw new Error("private upgrader failure");
    },
    () => ({ callback: () => true }),
  ]) {
    const registry = createCompatibilityUpgradeRegistry([{
      upgradeKey: channel.compatibility.upgradeKey,
      from: oldBinding,
      to: current.binding,
      transform,
    }]);
    expectCode(() => ensureCompatiblePresentationOverrides({
      contract: channel,
      document: old,
      parseOverride: parsePresentationOverrides,
      upgradeRegistry: registry,
    }), "unknown_compatibility_upgrade");
  }
});

test("public error form excludes stacks, causes, bodies, and concrete target IDs", () => {
  const error = new PresentationFoundationError("unknown_target", {
    path: "$/targetContext",
    cause: new Error("database identity secret"),
    diagnostics: [{
      code: "unknown_target",
      severity: "error",
      message: "private arbitrary message",
      path: "$/targetContext",
      surfaceKey: "channel_node",
      propertyKey: null,
      scope: {
        kind: "entity",
        surfaceKey: "channel_node",
        entityKind: "channel",
        entityId: "private-target-id",
      },
    }],
  });
  const serialized = JSON.stringify(error.toPublic());
  assert.doesNotMatch(serialized, /private-target-id|database identity secret|private arbitrary message|stack/i);
  assert.match(serialized, /unknown_target/);
  assert.match(serialized, /entityKind/);
});

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed) {
  process.stderr.write(`Failures: ${failures.join(", ")}\n`);
  process.exit(1);
}
