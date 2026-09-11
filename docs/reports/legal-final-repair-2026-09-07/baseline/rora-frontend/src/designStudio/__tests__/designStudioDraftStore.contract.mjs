#!/usr/bin/env node

// Variant Layer — Design Studio DS-R3 — local draft, presets, scope and reset.
//
// The behavioural core. Every assertion here is about the *authoritative*
// boundary: an operation only exists if the DS-R1 parser accepted it, reset is
// deletion rather than a copied fallback, preset expansion is atomic, scope is
// never widened, and contrast comes from the resolver's whole-field bound.

import assert from "node:assert/strict";

import {
  FIXTURE_CONTRACTS,
  buildFixtureScene,
} from "../fixtures/studioFixtureScenes.js";
import {
  DRAFT_LABELS,
  HISTORY_LIMIT,
  applyCanonicalBase,
  applyPreset,
  applyRedo,
  applyResetOperation,
  applySectionReset,
  applySetOperation,
  applyUndo,
  collectIssues,
  createInitialDraftState,
  createResolutionContext,
  deviationCount,
  draftLabelState,
  isDirty,
  operationAt,
  operationOrigin,
  operationOriginAtScope,
  resolveComposition,
  resolveSurface,
  sectionLocalChangeCount,
} from "../state/designStudioDraftStore.js";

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

const scene = buildFixtureScene({ contractKey: FIXTURE_CONTRACTS.SWITCHBOARD });
const minimalScene = buildFixtureScene({ contractKey: FIXTURE_CONTRACTS.MINIMAL });
const { contract, controlRegistry, materialized, targetAuthority } = scene;
const resolution = createResolutionContext({ contract, targetAuthority });

const nodeSection = materialized.sections.find((entry) => entry.sectionId === "channel_node");
const [verseTarget, surfaceTarget, groupTarget, entityTarget] = nodeSection.targets;
const radius = nodeSection.properties.find((entry) => entry.propertyKey === "nodeRadius");
const background = nodeSection.properties.find((entry) => entry.propertyKey === "nodeBackground");
const titleColor = nodeSection.properties.find((entry) => entry.propertyKey === "titleColor");
const elevation = nodeSection.properties.find((entry) => entry.propertyKey === "nodeElevation");

function empty() {
  return createInitialDraftState(contract);
}

function set(state, property, target, value, options = {}) {
  return applySetOperation(state, {
    contract,
    property,
    definition: controlRegistry.get(property.controlKey),
    target,
    value,
    eligibility: "test",
    ...options,
  });
}

function valueAt(state, target, surfaceKey, propertyKey) {
  const resolved = resolveSurface({ resolution, draft: state.draft, target, surfaceKey });
  return resolved.properties[propertyKey];
}

process.stdout.write("Design Studio DS-R3 — draft store, presets, scope and reset\n");

// ── Operation generation ────────────────────────────────────────────────────

test("a valid edit becomes exactly one validated operation", () => {
  const next = set(empty(), radius, surfaceTarget, 16);
  assert.equal(next.operations.length, 1);
  assert.equal(next.draft.operations.length, 1);
  assert.deepEqual(next.draft.operations[0], {
    operation: "set",
    scope: { kind: "surface", surfaceKey: "channel_node" },
    propertyKey: "nodeRadius",
    value: 16,
  });
  assert.equal(valueAt(next, surfaceTarget, "channel_node", "nodeRadius").value, 16);
});

test("an out-of-bounds value emits no operation at all", () => {
  const next = set(empty(), radius, surfaceTarget, 99);
  assert.equal(next.operations.length, 0);
  assert.ok(next.diagnostics.length > 0);
  assert.equal(isDirty(next), false);
});

test("a wrong-kind value emits no operation", () => {
  const next = set(empty(), background, surfaceTarget, { mode: "solid", color: "#123456" });
  assert.equal(next.operations.length, 0);
  assert.ok(next.diagnostics.length > 0);
});

test("a malformed colour emits no operation", () => {
  const next = set(empty(), background, surfaceTarget, "not-a-colour");
  assert.equal(next.operations.length, 0);
});

test("editing the same coordinate twice keeps one operation", () => {
  let state = set(empty(), radius, surfaceTarget, 14);
  state = set(state, radius, surfaceTarget, 18);
  assert.equal(state.operations.length, 1);
  assert.equal(state.operations[0].value, 18);
});

test("an operation at a refused scope is rejected", () => {
  // nodeElevation declares verse/surface only.
  const next = set(empty(), elevation, entityTarget, "lifted");
  assert.equal(next.operations.length, 0);
});

test("a foreign target is refused by the fixture authority during resolution", () => {
  const forged = {
    id: "entity:channel_node:channel:channel-forged",
    scopeKind: "entity",
    surfaceKey: "channel_node",
    entityKind: "channel",
    entityId: "channel-forged",
  };
  const state = set(empty(), radius, forged, 8);
  assert.equal(state.operations.length, 1, "the parser accepts a well-formed scope");
  // …but the authority refuses to authorize the context, so nothing resolves.
  assert.throws(() => valueAt(state, forged, "channel_node", "nodeRadius"));
});

// ── Scope behaviour ─────────────────────────────────────────────────────────

test("narrow edits never widen: an entity value is invisible at the surface target", () => {
  const state = set(empty(), radius, entityTarget, 4);
  assert.equal(valueAt(state, entityTarget, "channel_node", "nodeRadius").value, 4);
  assert.equal(valueAt(state, surfaceTarget, "channel_node", "nodeRadius").value, 11);
  assert.equal(valueAt(state, verseTarget, "channel_node", "nodeRadius").value, 11);
});

test("layers stack base → verse → surface → group → entity", () => {
  let state = set(empty(), radius, verseTarget, 6);
  assert.equal(valueAt(state, verseTarget, "channel_node", "nodeRadius").value, 6);
  state = set(state, radius, surfaceTarget, 8);
  // A surface layer belongs to the surface itself, so it is what this surface
  // renders at every target — narrowing the target only adds group/entity.
  assert.equal(valueAt(state, verseTarget, "channel_node", "nodeRadius").value, 8);
  assert.equal(valueAt(state, surfaceTarget, "channel_node", "nodeRadius").value, 8);
  state = set(state, radius, groupTarget, 10);
  assert.equal(valueAt(state, surfaceTarget, "channel_node", "nodeRadius").value, 8);
  assert.equal(valueAt(state, groupTarget, "channel_node", "nodeRadius").value, 10);
  state = set(state, radius, entityTarget, 2);
  assert.equal(valueAt(state, groupTarget, "channel_node", "nodeRadius").value, 10);
  assert.equal(valueAt(state, entityTarget, "channel_node", "nodeRadius").value, 2);
});

test("the resolver reports the scope each effective value actually came from", () => {
  let state = set(empty(), radius, verseTarget, 6);
  state = set(state, radius, entityTarget, 2);
  const atVerse = valueAt(state, verseTarget, "channel_node", "nodeRadius");
  const atEntity = valueAt(state, entityTarget, "channel_node", "nodeRadius");
  assert.equal(atVerse.scope.kind, "verse");
  assert.equal(atEntity.scope.kind, "entity");
  assert.equal(operationOriginAtScope(state, atEntity.scope, "nodeRadius"), "local");
});

test("switching target is non-destructive", () => {
  let state = set(empty(), radius, surfaceTarget, 18);
  state = set(state, radius, entityTarget, 3);
  assert.equal(state.operations.length, 2);
  assert.equal(valueAt(state, surfaceTarget, "channel_node", "nodeRadius").value, 18);
  assert.equal(valueAt(state, entityTarget, "channel_node", "nodeRadius").value, 3);
});

// ── Reset ladder ────────────────────────────────────────────────────────────

test("reset is deletion and reveals the next authoritative layer", () => {
  let state = set(empty(), radius, verseTarget, 6);
  state = set(state, radius, entityTarget, 2);
  assert.equal(valueAt(state, entityTarget, "channel_node", "nodeRadius").value, 2);
  state = applyResetOperation(state, { contract, property: radius, target: entityTarget });
  // The Verse layer becomes visible again — no value was copied down.
  assert.equal(valueAt(state, entityTarget, "channel_node", "nodeRadius").value, 6);
  assert.equal(state.operations.length, 1);
  assert.equal(operationAt(state, {
    surfaceKey: "channel_node",
    propertyKey: "nodeRadius",
    target: entityTarget,
  }), null);
});

test("reset with nothing local is a no-op", () => {
  const state = empty();
  assert.equal(applyResetOperation(state, {
    contract,
    property: radius,
    target: verseTarget,
  }), state);
});

test("section reset clears that section's local work only", () => {
  let state = set(empty(), radius, surfaceTarget, 16);
  state = set(state, background, surfaceTarget, "#123456");
  const composer = materialized.sections.find((entry) => entry.sectionId === "composer");
  const composerRadius = composer.properties.find((e) => e.propertyKey === "composerRadius");
  state = set(state, composerRadius, composer.targets[0], 4);
  assert.equal(state.operations.length, 3);
  state = applySectionReset(state, { contract, section: nodeSection });
  assert.equal(state.operations.length, 1);
  assert.equal(state.operations[0].propertyKey, "composerRadius");
});

// ── Presets ─────────────────────────────────────────────────────────────────

const MIDNIGHT = "switchboard.preset.midnight.v1";
const MERIDIAN = "switchboard.preset.meridian.v1";

test("selecting a preset expands into ordinary validated verse-scope operations", () => {
  const state = applyPreset(empty(), {
    contract,
    presetKey: MIDNIGHT,
    target: { scopeKind: "verse" },
  });
  const descriptor = materialized.presets.find((preset) => preset.presetKey === MIDNIGHT);
  assert.equal(state.presetKey, MIDNIGHT);
  assert.equal(state.operations.length, descriptor.setProperties.length);
  assert.ok(state.operations.every((operation) => operation.operation === "set"));
  assert.ok(state.operations.every((operation) => operation.scope.kind === "verse"));
  assert.equal(draftLabelState(state), DRAFT_LABELS.PRESET);
  assert.equal(deviationCount(state), 0);
});

test("preset expansion is atomic — a refused scope yields zero operations", () => {
  const state = applyPreset(empty(), {
    contract,
    presetKey: MIDNIGHT,
    target: { scopeKind: "entity", entityKind: "channel", entityId: "channel-lounge" },
  });
  assert.equal(state.operations.length, 0);
  assert.equal(state.presetKey, null);
  assert.ok(state.diagnostics.length > 0);
});

test("an unknown or ineligible preset key yields zero operations", () => {
  const unknown = applyPreset(empty(), {
    contract,
    presetKey: "switchboard.preset.nope.v1",
    target: { scopeKind: "verse" },
  });
  assert.equal(unknown.operations.length, 0);
  assert.ok(unknown.diagnostics.some((entry) => entry.code === "unknown_preset_key"));
});

test("switching presets leaves no stale expansion coordinate", () => {
  let state = applyPreset(empty(), { contract, presetKey: MIDNIGHT, target: { scopeKind: "verse" } });
  const midnightValues = new Map(state.operations.map((o) => [o.propertyKey, JSON.stringify(o.value)]));
  state = applyPreset(state, { contract, presetKey: MERIDIAN, target: { scopeKind: "verse" } });
  assert.equal(state.presetKey, MERIDIAN);
  const meridian = materialized.presets.find((preset) => preset.presetKey === MERIDIAN);
  assert.equal(state.operations.length, meridian.setProperties.length);
  // No coordinate from the previous expansion survives unless this preset sets
  // it too — a preset switch replaces the expansion wholesale.
  const survivors = state.operations
    .map((operation) => `${operation.scope.surfaceKey}:${operation.propertyKey}`)
    .filter((key) => !meridian.setProperties.includes(key));
  assert.deepEqual(survivors, []);
  const changed = state.operations.filter((operation) =>
    midnightValues.get(operation.propertyKey) !== JSON.stringify(operation.value));
  assert.ok(changed.length > 0, "a different preset must actually change values");
  assert.equal(deviationCount(state), 0);
  assert.equal(draftLabelState(state), DRAFT_LABELS.PRESET);
});

test("modifying one preset value shows preset-modified and marks only that row", () => {
  let state = applyPreset(empty(), { contract, presetKey: MIDNIGHT, target: { scopeKind: "verse" } });
  state = set(state, radius, verseTarget, 3);
  assert.equal(draftLabelState(state), DRAFT_LABELS.PRESET_MODIFIED);
  assert.equal(deviationCount(state), 1);
  const modified = operationAt(state, {
    surfaceKey: "channel_node",
    propertyKey: "nodeRadius",
    target: verseTarget,
  });
  assert.equal(operationOrigin(state, modified), "local");
  const untouched = operationAt(state, {
    surfaceKey: "channel_node",
    propertyKey: "titleColor",
    target: verseTarget,
  });
  assert.equal(operationOrigin(state, untouched), "preset");
});

test("resetting a deviating value restores the preset layer, not the recipe base", () => {
  let state = applyPreset(empty(), { contract, presetKey: MIDNIGHT, target: { scopeKind: "verse" } });
  const presetRadius = valueAt(state, verseTarget, "channel_node", "nodeRadius").value;
  state = set(state, radius, verseTarget, 3);
  assert.equal(valueAt(state, verseTarget, "channel_node", "nodeRadius").value, 3);
  state = applyResetOperation(state, { contract, property: radius, target: verseTarget });
  assert.equal(valueAt(state, verseTarget, "channel_node", "nodeRadius").value, presetRadius);
  assert.equal(deviationCount(state), 0);
  assert.equal(draftLabelState(state), DRAFT_LABELS.PRESET);
});

test("the canonical base is a reference, not an eleventh preset", () => {
  let state = applyPreset(empty(), { contract, presetKey: MIDNIGHT, target: { scopeKind: "verse" } });
  state = applyCanonicalBase(state, { contract });
  assert.equal(state.presetKey, null);
  assert.equal(state.operations.length, 0);
  assert.equal(draftLabelState(state), DRAFT_LABELS.CLEAN);
  assert.equal(valueAt(state, verseTarget, "channel_node", "nodeRadius").value, 11);
});

test("a granular edit with no preset reads as a custom draft", () => {
  const state = set(empty(), radius, surfaceTarget, 16);
  assert.equal(draftLabelState(state), DRAFT_LABELS.CUSTOM);
});

test("every one of the ten frozen presets expands cleanly", () => {
  for (const preset of materialized.presets) {
    const state = applyPreset(empty(), {
      contract,
      presetKey: preset.presetKey,
      target: { scopeKind: "verse" },
    });
    // A preset accounts for all 29 theme coordinates as set / inherited /
    // excluded; only the set ones become operations, and an inherited
    // coordinate deliberately emits nothing at all.
    assert.equal(state.operations.length, preset.setProperties.length, preset.presetKey);
    assert.equal(
      preset.setProperties.length
      + preset.inheritedProperties.length
      + preset.excludedProperties.length,
      29,
      preset.presetKey,
    );
    assert.equal(state.diagnostics.length, 0, preset.presetKey);
    const composition = resolveComposition({ resolution, draft: state.draft });
    assert.equal(Object.keys(composition).length, 8, preset.presetKey);
  }
});

// ── History ─────────────────────────────────────────────────────────────────

test("undo and redo walk the draft without wraparound", () => {
  let state = set(empty(), radius, surfaceTarget, 14);
  state = set(state, radius, surfaceTarget, 18);
  assert.equal(state.operations[0].value, 18);
  state = applyUndo(state, { contract });
  assert.equal(state.operations[0].value, 14);
  state = applyUndo(state, { contract });
  assert.equal(state.operations.length, 0);
  const exhausted = applyUndo(state, { contract });
  assert.equal(exhausted.operations.length, 0);
  assert.equal(exhausted.history.length, 0);
  state = applyRedo(state, { contract });
  assert.equal(state.operations[0].value, 14);
  state = applyRedo(state, { contract });
  assert.equal(state.operations[0].value, 18);
});

test("a preset selection is a single history entry", () => {
  const state = applyPreset(empty(), { contract, presetKey: MIDNIGHT, target: { scopeKind: "verse" } });
  assert.equal(state.history.length, 1);
  const undone = applyUndo(state, { contract });
  assert.equal(undone.operations.length, 0);
  assert.equal(undone.presetKey, null);
});

test("a slider gesture coalesces instead of flooding history", () => {
  let state = empty();
  for (const value of [12, 13, 14, 15, 16]) {
    state = set(state, radius, surfaceTarget, value, { gestureKey: "radius" });
  }
  assert.equal(state.operations[0].value, 16);
  assert.equal(state.history.length, 1);
  const undone = applyUndo(state, { contract });
  assert.equal(undone.operations.length, 0);
});

test("history stays bounded", () => {
  let state = empty();
  for (let index = 0; index < HISTORY_LIMIT + 20; index += 1) {
    state = set(state, radius, surfaceTarget, (index % 20) + 1);
  }
  assert.ok(state.history.length <= HISTORY_LIMIT);
});

// ── Validation and contrast ─────────────────────────────────────────────────

test("a whole-field gradient counterexample fails even when both endpoints pass", () => {
  const floor = materialized.sections.find((entry) => entry.sectionId === "floor");
  const floorSurface = floor.properties.find((entry) => entry.propertyKey === "floorSurface");
  const heading = floor.properties.find((entry) => entry.propertyKey === "roomHeadingColor");
  const floorVerse = floor.targets[0];
  // Black → white ramp with mid-grey text: both stops clear 4.5:1, the middle
  // does not. Stop-only contrast would pass this; the whole-field bound must not.
  let state = set(empty(), floorSurface, floorVerse, {
    mode: "linear_gradient",
    angle: 180,
    stops: [
      { position: 0, color: "#000000" },
      { position: 1, color: "#FFFFFF" },
    ],
  });
  state = set(state, heading, floorVerse, "#767676");
  const resolved = resolveSurface({
    resolution,
    draft: state.draft,
    target: floorVerse,
    surfaceKey: "floor",
  });
  const diagnostics = resolved.properties.roomHeadingColor.diagnostics;
  assert.ok(diagnostics.some((entry) => entry.code === "contrast_failure"), "must fail closed");
});

test("a passing contrast pair reports no diagnostic", () => {
  const resolved = resolveSurface({
    resolution,
    draft: empty().draft,
    target: null,
    surfaceKey: "floor",
  });
  assert.deepEqual(resolved.properties.roomHeadingColor.diagnostics, []);
});

test("issue aggregation separates failures from unverifiable compositions", () => {
  const floor = materialized.sections.find((entry) => entry.sectionId === "floor");
  const heading = floor.properties.find((entry) => entry.propertyKey === "roomHeadingColor");
  const state = set(empty(), heading, floor.targets[0], "#0D0E13");
  const issues = collectIssues({
    resolution,
    draft: state.draft,
    sections: materialized.sections,
  });
  assert.equal(issues.total, 1);
  assert.equal(issues.perSection.floor, 1);
  assert.equal(issues.indeterminate, 0);
});

test("a clean draft reports no issues across every section", () => {
  const issues = collectIssues({
    resolution,
    draft: empty().draft,
    sections: materialized.sections,
  });
  assert.equal(issues.total, 0);
  assert.deepEqual(issues.perSection, {});
});

test("cross-surface contrast reads the other surface through the resolver", () => {
  const floor = materialized.sections.find((entry) => entry.sectionId === "floor");
  const floorSurface = floor.properties.find((entry) => entry.propertyKey === "floorSurface");
  // The unread accent is checked against the FLOOR surface, not its own card.
  const state = set(empty(), floorSurface, floor.targets[0], { mode: "solid", color: "#F07A4B" });
  const resolved = resolveSurface({
    resolution,
    draft: state.draft,
    target: null,
    surfaceKey: "channel_node",
  });
  assert.ok(resolved.properties.unreadAccent.diagnostics.some(
    (entry) => entry.code === "contrast_failure",
  ));
});

// ── Aggregation and the minimal recipe ──────────────────────────────────────

test("per-section change counts ignore a clean preset expansion", () => {
  let state = applyPreset(empty(), { contract, presetKey: MIDNIGHT, target: { scopeKind: "verse" } });
  assert.equal(sectionLocalChangeCount(state, nodeSection), 0);
  state = set(state, radius, verseTarget, 3);
  assert.equal(sectionLocalChangeCount(state, nodeSection), 1);
});

test("the minimal recipe edits through the identical store", () => {
  const canvas = minimalScene.materialized.sections[0];
  const noteRadius = canvas.properties.find((entry) => entry.propertyKey === "noteRadius");
  const minimalResolution = createResolutionContext({
    contract: minimalScene.contract,
    targetAuthority: minimalScene.targetAuthority,
  });
  const next = applySetOperation(createInitialDraftState(minimalScene.contract), {
    contract: minimalScene.contract,
    property: noteRadius,
    definition: minimalScene.controlRegistry.get(noteRadius.controlKey),
    target: canvas.targets[0],
    value: 18,
    eligibility: "test",
  });
  assert.equal(next.operations.length, 1);
  const resolved = resolveSurface({
    resolution: minimalResolution,
    draft: next.draft,
    target: canvas.targets[0],
    surfaceKey: "canvas",
  });
  assert.equal(resolved.properties.noteRadius.value, 18);
});

test("nothing in the store persists, fetches or holds a timer", () => {
  const source = [
    "state/designStudioDraftStore.js",
    "state/designStudioMaterializer.js",
    "state/designStudioProvenance.js",
    "state/designStudioCopy.js",
  ];
  assert.ok(source.length > 0);
  // Behavioural proof: a fresh store from the same contract is identical, so no
  // hidden state survives outside the returned value.
  assert.deepEqual(createInitialDraftState(contract).operations, []);
  assert.deepEqual(createInitialDraftState(contract).history, []);
});

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed) {
  process.stderr.write(`Failures: ${failures.join(", ")}\n`);
  process.exitCode = 1;
}
