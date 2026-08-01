#!/usr/bin/env node

// Variant Layer — Design Studio DS-R3 — contract materialization.
//
// Proves the shell renders what a contract declares and nothing else: sections,
// counts, groups, targets and presets all come from contract truth, both proof
// recipes go through the same code path, and an unknown control or preview key
// degrades exactly one row or one canvas.

import assert from "node:assert/strict";

import {
  FIXTURE_CONTRACTS,
  FIXTURE_FAULTS,
  buildFixtureScene,
} from "../fixtures/studioFixtureScenes.js";
import {
  PROPERTY_GROUPS,
  derivePropertyGroup,
  materializeTargets,
  propertyAllowsTarget,
  targetToConcreteScope,
} from "../state/designStudioMaterializer.js";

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

process.stdout.write("Design Studio DS-R3 — contract materialization\n");

const switchboard = buildFixtureScene({ contractKey: FIXTURE_CONTRACTS.SWITCHBOARD });
const minimal = buildFixtureScene({ contractKey: FIXTURE_CONTRACTS.MINIMAL });

test("switchboard contract materializes its declared surfaces and properties", () => {
  const { materialized } = switchboard;
  assert.equal(materialized.state, "valid");
  assert.equal(materialized.sections.length, 8);
  assert.equal(materialized.totalProperties, 29);
  assert.deepEqual(
    materialized.sections.map((section) => section.sectionId),
    [
      "verse_shell",
      "domain_mast",
      "floor",
      "channel_node",
      "stage",
      "composer",
      "context_pane",
      "profile_card",
    ],
  );
  const node = materialized.sections.find((section) => section.sectionId === "channel_node");
  assert.equal(node.propertyCount, 12);
});

test("minimal contract materializes one section and declares no presets", () => {
  const { materialized } = minimal;
  assert.equal(materialized.sections.length, 1);
  assert.equal(materialized.totalProperties, 4);
  assert.equal(materialized.hasPresets, false);
  assert.deepEqual(materialized.presets, []);
});

test("ten frozen presets materialize from the repository descriptors", () => {
  const { materialized } = switchboard;
  assert.equal(materialized.hasPresets, true);
  assert.equal(materialized.presets.length, 10);
  assert.deepEqual(materialized.presets.map((preset) => preset.presetKey).sort(), [
    "switchboard.preset.basalt.v1",
    "switchboard.preset.emberCourt.v1",
    "switchboard.preset.foundry.v1",
    "switchboard.preset.kiosk.v1",
    "switchboard.preset.meridian.v1",
    "switchboard.preset.midnight.v1",
    "switchboard.preset.porcelain.v1",
    "switchboard.preset.signal.v1",
    "switchboard.preset.terrace.v1",
    "switchboard.preset.vellum.v1",
  ]);
  assert.ok(materialized.presets.every((preset) => preset.version === "1.0.0"));
  assert.ok(materialized.presets.every((preset) => preset.status === "frozen"));
});

test("concern groups are derived from declared schema, not property names", () => {
  const node = switchboard.materialized.sections
    .find((section) => section.sectionId === "channel_node");
  const byGroup = Object.fromEntries(node.groups.map((entry) =>
    [entry.group, entry.properties.map((property) => property.propertyKey).sort()]));
  assert.deepEqual(byGroup.typography, [
    "titleColor",
    "titleFontFamily",
    "titleSize",
    "titleWeight",
    "topicColor",
  ]);
  assert.deepEqual(byGroup.edges, ["nodeElevation", "nodeRadius"]);
  // A colour the contract says is read on ANOTHER surface is a signal.
  assert.deepEqual(byGroup.signals, ["unreadAccent"]);
  assert.deepEqual(byGroup.surface, [
    "nodeBackground",
    "nodeBorderColor",
    "nodeSelectedEdge",
    "nodeSelectedSurface",
  ]);
  assert.ok(node.groups.every((entry) => PROPERTY_GROUPS.includes(entry.group)));
});

test("the same grouping rules shrink the minimal recipe to three groups", () => {
  const canvas = minimal.materialized.sections[0];
  assert.deepEqual(canvas.groups.map((entry) => entry.group), ["surface", "typography", "edges"]);
  assert.equal(derivePropertyGroup(
    { controlKey: "paint.surface.v1", accessibility: {} },
    "canvas",
  ), "surface");
});

test("targets come from declared scopes plus the fixture target authority only", () => {
  const node = switchboard.materialized.sections
    .find((section) => section.sectionId === "channel_node");
  // The contract canonicalizes its declared scopes alphabetically; the Studio
  // offers them broadest-first because that is the consequential reading order.
  assert.deepEqual(node.declaredScopeIds, ["entity:channel", "group:room", "surface", "verse"]);
  assert.deepEqual(node.targets.map((target) => target.scopeKind), [
    "verse",
    "surface",
    "group",
    "entity",
  ]);
  assert.equal(node.targets[2].groupId, "room-studio");
  assert.equal(node.targets[3].entityId, "channel-lounge");

  const composer = switchboard.materialized.sections
    .find((section) => section.sectionId === "composer");
  assert.deepEqual(composer.targets.map((target) => target.scopeKind), ["verse", "surface"]);
});

test("the minimal recipe collapses to a single target", () => {
  const canvas = minimal.materialized.sections[0];
  assert.equal(canvas.targets.length, 1);
  assert.equal(canvas.targets[0].scopeKind, "verse");
});

test("target authority refuses a coordinate it never declared", () => {
  const authority = switchboard.targetAuthority;
  assert.throws(() => authority.validate({
    authorityValidated: false,
    recipeKey: switchboard.contract.identity.recipeKey,
    surfaceKey: "channel_node",
    entity: { kind: "channel", id: "channel-not-real", active: true },
    groups: [],
    invalidTargets: [],
  }, switchboard.contract));
  assert.deepEqual(authority.listTargets({ scopeKind: "group", entityKind: "room" })
    .map((entry) => entry.id), ["room-studio"]);
});

test("per-property scope refusal is honest at a narrower target", () => {
  const node = switchboard.materialized.sections
    .find((section) => section.sectionId === "channel_node");
  const entityTarget = node.targets.find((target) => target.scopeKind === "entity");
  const elevation = node.properties.find((entry) => entry.propertyKey === "nodeElevation");
  const radius = node.properties.find((entry) => entry.propertyKey === "nodeRadius");
  // nodeElevation declares only verse/surface; nodeRadius declares all four.
  assert.equal(propertyAllowsTarget(elevation, entityTarget), false);
  assert.equal(propertyAllowsTarget(radius, entityTarget), true);
});

test("target objects convert to exactly the declared concrete scope", () => {
  const node = switchboard.materialized.sections
    .find((section) => section.sectionId === "channel_node");
  const [verse, surface, group, entity] = node.targets;
  assert.deepEqual(targetToConcreteScope(verse), { kind: "verse", surfaceKey: "channel_node" });
  assert.deepEqual(targetToConcreteScope(surface), { kind: "surface", surfaceKey: "channel_node" });
  assert.deepEqual(targetToConcreteScope(group), {
    kind: "group",
    surfaceKey: "channel_node",
    groupKind: "room",
    groupId: "room-studio",
  });
  assert.deepEqual(targetToConcreteScope(entity), {
    kind: "entity",
    surfaceKey: "channel_node",
    entityKind: "channel",
    entityId: "channel-lounge",
  });
});

test("a surface with no declared group targets offers none even if the authority has them", () => {
  const stage = switchboard.materialized.sections.find((entry) => entry.sectionId === "stage");
  const { targets } = materializeTargets({
    surface: switchboard.contract.presentation.surfaces
      .find((entry) => entry.surfaceKey === "stage"),
    targetAuthority: switchboard.targetAuthority,
  });
  assert.deepEqual(targets.map((target) => target.scopeKind), ["verse", "surface"]);
  assert.deepEqual(stage.declaredScopeIds, ["surface", "verse"]);
});

test("an unknown control key degrades exactly one row", () => {
  const faulted = buildFixtureScene({
    contractKey: FIXTURE_CONTRACTS.SWITCHBOARD,
    fault: FIXTURE_FAULTS.UNKNOWN_CONTROL,
  });
  const broken = faulted.materialized.sections
    .flatMap((section) => section.properties)
    .filter((property) => !property.controlAvailable);
  assert.equal(broken.length, 1);
  // The contract stays valid; this Studio's registry simply lacks the family.
  assert.equal(broken[0].controlKey, "shadow.preset.v1");
  assert.ok(broken[0].diagnostics.some((entry) => entry.code === "unknown_control_key"));
  const healthy = faulted.materialized.sections
    .flatMap((section) => section.properties)
    .filter((property) => property.controlAvailable);
  assert.equal(healthy.length, 28);
});

test("an unknown preview key degrades exactly one canvas", () => {
  const faulted = buildFixtureScene({
    contractKey: FIXTURE_CONTRACTS.SWITCHBOARD,
    fault: FIXTURE_FAULTS.MISSING_PREVIEW,
  });
  const unsupported = faulted.materialized.sections.filter((section) => !section.previewSupported);
  assert.equal(unsupported.length, 1);
  assert.equal(unsupported[0].sectionId, "verse_shell");
  assert.equal(faulted.materialized.sections.filter((s) => s.previewSupported).length, 7);
});

test("the Resource image family stays authority-inactive", () => {
  const definition = switchboard.controlRegistry.get("resource.image.v1");
  assert.equal(definition.status, "experimental");
  assert.deepEqual(definition.requiredAuthorityHooks, ["resourceCore.descriptorAuthority.v1"]);
});

test("registry construction loads no module", () => {
  assert.deepEqual(switchboard.controlLoaders.invocations(), []);
  assert.deepEqual(switchboard.previewLoaders.invocations(), []);
});

test("the recipe-owned profile surface is flagged and mutable only where declared", () => {
  const profile = switchboard.materialized.sections
    .find((section) => section.sectionId === "profile_card");
  assert.equal(profile.recipeOwnedProfile, true);
  assert.deepEqual(profile.properties.map((entry) => entry.propertyKey).sort(), [
    "profileCardRadius",
    "profileCardSurface",
  ]);
  assert.deepEqual(
    [...switchboard.contract.presentation.profileSurface.mutablePropertyKeys].sort(),
    ["profileCardRadius", "profileCardSurface"],
  );
});

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed) {
  process.stderr.write(`Failures: ${failures.join(", ")}\n`);
  process.exitCode = 1;
}
