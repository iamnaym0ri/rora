// Variant Layer — Design Studio DS-R3 — local draft owner.
//
// One fixture-only state owner. It holds the user's local operations, the
// preset lineage they came from, and the undo/redo history — and nothing else.
// It owns no recipe definition, no registry metadata, no value validation, no
// contrast maths, no target authority, no persistence and no network state:
// every one of those is delegated to the authoritative modules injected below.
//
// The invariant that matters: an operation only enters this store after the
// DS-R1 local-draft parser has accepted it, and the store's whole operation
// list is re-parsed on every transition. There is no second schema here.

import {
  generateControlOperation,
} from "../core/controlOperations.mjs";
import {
  expandNamedPreset,
} from "../core/presetExpansion.mjs";
import {
  parseLocalPresentationDraft,
  createEmptyPresentationOverrides,
} from "../core/logic/presentationOverridesSchema.mjs";
import {
  resolvePresentation,
} from "../core/logic/presentationResolver.mjs";
import {
  concreteScopeKey,
} from "../core/logic/scopeSchema.mjs";
import {
  shapeContractBinding,
} from "../core/logic/compatibility.mjs";
import {
  canonicalizeShapeValue,
} from "../core/logic/shapeContractCanonicalize.mjs";
import {
  buildDesignIssues,
} from "../core/logic/designIssues.mjs";
import { targetToConcreteScope, targetToResolverContext } from "./designStudioMaterializer.js";

export const HISTORY_LIMIT = 50;

export const DRAFT_LABELS = Object.freeze({
  CLEAN: "clean",
  CUSTOM: "custom",
  PRESET: "preset",
  PRESET_MODIFIED: "presetModified",
});

function coordinate(operation) {
  return `${concreteScopeKey(operation.scope)}::${operation.propertyKey}`;
}

function canonical(value) {
  return canonicalizeShapeValue(value === undefined ? null : value);
}

function parse(operations, contract) {
  return parseLocalPresentationDraft({ schemaVersion: 1, operations }, contract);
}

export function createInitialDraftState(contract) {
  return Object.freeze({
    operations: [],
    draft: parse([], contract),
    presetKey: null,
    presetVersion: null,
    presetOperations: [],
    history: [],
    future: [],
    lastGestureKey: null,
    diagnostics: [],
  });
}

function withOperations(state, operations, contract, extra = {}) {
  return {
    ...state,
    ...extra,
    operations,
    draft: parse(operations, contract),
    diagnostics: [],
  };
}

function snapshot(state) {
  return {
    operations: state.operations,
    presetKey: state.presetKey,
    presetVersion: state.presetVersion,
    presetOperations: state.presetOperations,
  };
}

function pushHistory(previous, next, { coalesceKey = null } = {}) {
  // A slider scrub is one gesture, not one entry per pixel: while the same
  // gesture key repeats, the top of the stack is reused instead of grown.
  if (coalesceKey && coalesceKey === previous.lastGestureKey && previous.history.length > 0) {
    return { ...next, history: previous.history, future: [], lastGestureKey: coalesceKey };
  }
  const history = [...previous.history, snapshot(previous)].slice(-HISTORY_LIMIT);
  return { ...next, history, future: [], lastGestureKey: coalesceKey };
}

function restore(state, entry) {
  return {
    ...state,
    operations: entry.operations,
    presetKey: entry.presetKey,
    presetVersion: entry.presetVersion,
    presetOperations: entry.presetOperations,
  };
}

// ── Transitions ─────────────────────────────────────────────────────────────

export function applySetOperation(state, {
  contract,
  property,
  definition,
  target,
  value,
  eligibility = "test",
  availableAuthorityHooks = [],
  gestureKey = null,
}) {
  const scope = targetToConcreteScope(target);
  const generated = generateControlOperation({
    contract,
    property,
    definition,
    scope,
    action: "set",
    value,
    parseLocalDraft: parseLocalPresentationDraft,
    eligibility,
    availableAuthorityHooks,
  });
  if (!generated.ok) {
    // Invalid input never becomes an operation. The row keeps showing the
    // rejected text locally and the draft is untouched.
    return { ...state, diagnostics: generated.diagnostics };
  }
  const key = coordinate(generated.operation);
  const operations = [
    ...state.operations.filter((entry) => coordinate(entry) !== key),
    generated.operation,
  ];
  const next = withOperations(state, operations, contract);
  return pushHistory(state, next, { coalesceKey: gestureKey ? `${key}:${gestureKey}` : null });
}

// Reset is deletion, never a copied fallback. When the coordinate came from a
// preset expansion, deleting the user's deviation restores the preset layer;
// otherwise the local operation is removed entirely and the next authoritative
// layer becomes visible again.
export function applyResetOperation(state, { contract, property, target }) {
  const scope = targetToConcreteScope(target);
  const key = `${concreteScopeKey(scope)}::${property.propertyKey}`;
  const presetOperation = state.presetOperations.find((entry) => coordinate(entry) === key) || null;
  const remaining = state.operations.filter((entry) => coordinate(entry) !== key);
  const operations = presetOperation ? [...remaining, presetOperation] : remaining;
  if (operations.length === state.operations.length && !presetOperation) return state;
  const next = withOperations(state, operations, contract);
  return pushHistory(state, next);
}

export function applySectionReset(state, { contract, section }) {
  const propertyKeys = new Set(section.properties.map((entry) => entry.propertyKey));
  const inSection = (operation) =>
    operation.scope.surfaceKey === section.surfaceKey
    && propertyKeys.has(operation.propertyKey);
  const kept = state.operations.filter((operation) => !inSection(operation));
  const restored = state.presetOperations.filter(inSection);
  const operations = [...kept, ...restored];
  if (canonical(operations) === canonical(state.operations)) return state;
  const next = withOperations(state, operations, contract);
  return pushHistory(state, next);
}

export function applyPreset(state, { contract, presetKey, target, eligibility = "test" }) {
  const expansion = expandNamedPreset({
    contract,
    presetKey,
    target: { ...target, authorityValidated: true },
    parseLocalDraft: parseLocalPresentationDraft,
    eligibility,
    expectedBinding: shapeContractBinding(contract),
  });
  if (!expansion.ok) {
    // Atomic: one bad coordinate yields zero operations and no lineage change.
    return { ...state, diagnostics: expansion.diagnostics };
  }
  // Selecting a preset replaces the previous expansion wholesale — no stale
  // coordinate from an earlier preset can survive the switch.
  const operations = [...expansion.operations];
  const next = withOperations(state, operations, contract, {
    presetKey: expansion.presetKey,
    presetVersion: expansion.presetVersion,
    presetOperations: [...expansion.operations],
  });
  return pushHistory(state, next);
}

export function applyCanonicalBase(state, { contract }) {
  if (state.operations.length === 0 && state.presetKey === null) return state;
  const next = withOperations(state, [], contract, {
    presetKey: null,
    presetVersion: null,
    presetOperations: [],
  });
  return pushHistory(state, next);
}

export function applyDiscard(state, { contract }) {
  return applyCanonicalBase(state, { contract });
}

export function applyUndo(state, { contract }) {
  if (state.history.length === 0) return state;
  const entry = state.history[state.history.length - 1];
  const restored = restore(state, entry);
  return {
    ...withOperations(restored, entry.operations, contract),
    history: state.history.slice(0, -1),
    future: [snapshot(state), ...state.future].slice(0, HISTORY_LIMIT),
    lastGestureKey: null,
  };
}

export function applyRedo(state, { contract }) {
  if (state.future.length === 0) return state;
  const entry = state.future[0];
  const restored = restore(state, entry);
  return {
    ...withOperations(restored, entry.operations, contract),
    history: [...state.history, snapshot(state)].slice(-HISTORY_LIMIT),
    future: state.future.slice(1),
    lastGestureKey: null,
  };
}

// ── Derived truth ───────────────────────────────────────────────────────────

export function draftLabelState(state) {
  if (state.operations.length === 0) return DRAFT_LABELS.CLEAN;
  if (!state.presetKey) return DRAFT_LABELS.CUSTOM;
  return deviationCount(state) > 0 ? DRAFT_LABELS.PRESET_MODIFIED : DRAFT_LABELS.PRESET;
}

// A deviation is a local operation that differs from the preset expansion, or
// exists where the expansion set nothing.
export function deviationCount(state) {
  const presetByCoordinate = new Map(
    state.presetOperations.map((operation) => [coordinate(operation), canonical(operation)]),
  );
  let count = 0;
  for (const operation of state.operations) {
    const key = coordinate(operation);
    if (!presetByCoordinate.has(key) || presetByCoordinate.get(key) !== canonical(operation)) {
      count += 1;
    }
  }
  // A preset coordinate the user removed is also a deviation.
  const current = new Set(state.operations.map(coordinate));
  for (const key of presetByCoordinate.keys()) {
    if (!current.has(key)) count += 1;
  }
  return count;
}

export function isDirty(state) {
  return state.operations.length > 0;
}

export function operationAt(state, { surfaceKey, propertyKey, target }) {
  const scope = targetToConcreteScope(target);
  const key = `${concreteScopeKey(scope)}::${propertyKey}`;
  return state.operations.find((operation) =>
    operation.scope.surfaceKey === surfaceKey && coordinate(operation) === key) || null;
}

// The origin of whatever operation actually produced the value the resolver
// returned, which is not always the operation at the scope being edited.
export function operationOriginAtScope(state, scope, propertyKey) {
  if (!scope) return null;
  const key = `${concreteScopeKey(scope)}::${propertyKey}`;
  const operation = state.operations.find((entry) => coordinate(entry) === key);
  return operationOrigin(state, operation);
}

export function operationOrigin(state, operation) {
  if (!operation) return null;
  const key = coordinate(operation);
  const preset = state.presetOperations.find((entry) => coordinate(entry) === key);
  if (!preset) return "local";
  return canonical(preset) === canonical(operation) ? "preset" : "local";
}

export function sectionLocalChangeCount(state, section) {
  const propertyKeys = new Set(section.properties.map((entry) => entry.propertyKey));
  const presetByCoordinate = new Map(
    state.presetOperations.map((operation) => [coordinate(operation), canonical(operation)]),
  );
  let count = 0;
  for (const operation of state.operations) {
    if (operation.scope.surfaceKey !== section.surfaceKey) continue;
    if (!propertyKeys.has(operation.propertyKey)) continue;
    const key = coordinate(operation);
    if (presetByCoordinate.get(key) === canonical(operation)) continue;
    count += 1;
  }
  return count;
}

// ── Resolution ──────────────────────────────────────────────────────────────

export function createResolutionContext({ contract, targetAuthority, overrides = null }) {
  const durableOverrides = overrides || createEmptyPresentationOverrides(contract);
  return Object.freeze({ contract, overrides: durableOverrides, targetAuthority });
}

function verseContextFor(contract, surfaceKey) {
  return {
    authorityValidated: false,
    recipeKey: contract.identity.recipeKey,
    surfaceKey,
    entity: null,
    groups: [],
    invalidTargets: [],
  };
}

export function resolveSurface({ resolution, draft, target, surfaceKey }) {
  const { contract, overrides, targetAuthority } = resolution;
  const context = target
    ? targetToResolverContext(target, contract.identity.recipeKey)
    : verseContextFor(contract, surfaceKey);
  // Cross-surface contrast dependencies read the *other* surface's effective
  // value through the same resolver, never a cached or eyeballed colour.
  const effectiveValueProvider = ({ surfaceKey: otherSurface, propertyKey }) => {
    const other = resolvePresentation({
      contract,
      overrideDocument: overrides,
      targetContext: verseContextFor(contract, otherSurface),
      localDraft: draft,
      targetAuthority,
      requireTargetAuthority: true,
    });
    return other.properties[propertyKey]?.value;
  };
  return resolvePresentation({
    contract,
    overrideDocument: overrides,
    targetContext: context,
    localDraft: draft,
    targetAuthority,
    requireTargetAuthority: true,
    effectiveValueProvider,
  });
}

// The whole-composition read model: every surface resolved at its Verse layer,
// which is what a recipe-owned composition preview and a preset thumbnail need.
export function resolveComposition({ resolution, draft }) {
  const { contract } = resolution;
  const output = {};
  for (const surface of contract.presentation.surfaces) {
    const resolved = resolveSurface({
      resolution,
      draft,
      target: null,
      surfaceKey: surface.surfaceKey,
    });
    const values = {};
    for (const [propertyKey, entry] of Object.entries(resolved.properties)) {
      values[propertyKey] = entry.value;
    }
    output[surface.surfaceKey] = values;
  }
  return output;
}

/**
 * The owner-facing issue read model.
 *
 * The resolver's raw diagnostics are still the truth and are returned verbatim
 * as `diagnostics`. What changes here is the COUNT the owner is shown: one
 * colour that fails on two beds is one problem to solve, not two, so the raw
 * diagnostics are grouped by the coordinate the owner would actually edit and
 * every bed stays attached as a named observation. See `designIssues.mjs`.
 */
export function collectIssues({ resolution, draft, sections }) {
  const diagnostics = [];
  const sectionBySurface = new Map();
  for (const section of sections) {
    sectionBySurface.set(section.surfaceKey, section.sectionId);
    const resolved = resolveSurface({
      resolution,
      draft,
      target: null,
      surfaceKey: section.surfaceKey,
    });
    diagnostics.push(...resolved.diagnostics);
  }
  const { issues, counts } = buildDesignIssues(diagnostics, {
    surfaceOrder: sections.map((section) => section.surfaceKey),
  });
  const perSection = {};
  for (const [surfaceKey, count] of Object.entries(counts.perSurface)) {
    const sectionId = sectionBySurface.get(surfaceKey);
    if (sectionId) perSection[sectionId] = count;
  }
  return {
    perSection,
    // An unverifiable composition is not a failure: it is honestly unknown,
    // stays previewable, and still blocks Apply.
    total: counts.total,
    indeterminate: counts.indeterminate,
    readability: counts.readability,
    distinction: counts.distinction,
    contract: counts.contract,
    issues,
    diagnostics,
    sectionIdForSurface: (surfaceKey) => sectionBySurface.get(surfaceKey) || null,
  };
}
