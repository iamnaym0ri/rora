// Variant Layer — Design Studio DS-R3 — contract materialization.
//
// The Studio shell renders what a validated Shape Contract declares and nothing
// else. This module is the single place that turns
//
//     validated contract + control registry + preview registry
//
// into the navigation map, property groups, target vocabulary and preset list
// the components consume. It is pure, React-free and recipe-agnostic: no recipe
// key, surface name, property key or preset name is branched on anywhere below.
// Every label is a contract-supplied `labelKey` resolved by an injected copy
// adapter, so a new recipe needs no shell change at all.

import {
  resolveControlCompatibility,
} from "../../../../shared/designStudio/controlCompatibility.mjs";
import {
  describeNamedPreset,
} from "../../../../shared/designStudio/presetExpansion.mjs";
import {
  presentationClassForFrame,
  propertyAppliesInClass,
  responsiveApplicabilityOf,
} from "../../../../shared/designStudio/logic/responsiveApplicabilitySchema.mjs";

export const STUDIO_CONTRACT_STATES = Object.freeze({
  LOADING: "loading",
  VALID: "valid",
  INVALID: "invalid",
  INCOMPATIBLE: "incompatible",
  EMPTY: "empty",
});

export const PRESETS_SECTION_ID = "__presets__";

// Concern groups, in render order. Membership is derived from the *declared*
// value schema, control family and accessibility relationship — never from a
// property name — so the same rules group a twenty-nine-property chat contract
// and a four-property note contract without either being special-cased.
export const PROPERTY_GROUPS = Object.freeze([
  "surface",
  "typography",
  "signals",
  "rhythm",
  "edges",
]);

const TYPOGRAPHY_CONTROLS = new Set([
  "typography.family.v1",
  "typography.weight.v1",
  "length.range.v1",
]);
const EDGE_CONTROLS = new Set(["radius.range.v1", "shadow.preset.v1"]);
const RHYTHM_CONTROLS = new Set(["spacing.range.v1", "number.range.v1"]);
const SIGNAL_CONTROLS = new Set([
  "boolean.toggle.v1",
  "enum.segmented.v1",
  "enum.select.v1",
]);

export function derivePropertyGroup(property, surfaceKey) {
  const controlKey = property.controlKey;
  if (TYPOGRAPHY_CONTROLS.has(controlKey)) return "typography";
  if (EDGE_CONTROLS.has(controlKey)) return "edges";
  if (RHYTHM_CONTROLS.has(controlKey)) return "rhythm";
  if (SIGNAL_CONTROLS.has(controlKey)) return "signals";
  const contrastAgainst = property.accessibility?.contrastAgainst;
  if (contrastAgainst) {
    // A value the contract says is read *on another surface* is a signal that
    // renders somewhere else; a value read on its own surface is text.
    const foreignSurface = typeof contrastAgainst.surfaceKey === "string"
      && contrastAgainst.surfaceKey !== surfaceKey;
    return foreignSurface ? "signals" : "typography";
  }
  return "surface";
}

function scopeId(scope) {
  if (scope.kind === "group") return `group:${scope.entityKind}`;
  if (scope.kind === "entity") return `entity:${scope.entityKind}`;
  return scope.kind;
}

// Targets are always offered broadest-first. The contract canonicalizes its
// declared scopes alphabetically, which is the wrong order to *read*: the
// difference between "everywhere" and "only this one" is the most consequential
// thing on the screen, so it is ordered by reach, not by name.
const SCOPE_REACH = Object.freeze({ verse: 0, surface: 1, group: 2, entity: 3 });

// The concrete targets a section offers. Scope *kinds* come from the contract's
// declared `targetScopes`; concrete group/entity coordinates come only from the
// injected target authority, so the client never invents an ID or a hierarchy.
export function materializeTargets({ surface, targetAuthority }) {
  const declared = surface.targetScopes.map(scopeId);
  const offered = [];
  const byReach = [...surface.targetScopes]
    .sort((left, right) => SCOPE_REACH[left.kind] - SCOPE_REACH[right.kind]);
  for (const scope of byReach) {
    const kind = scope.kind;
    if (kind === "verse" || kind === "surface") {
      offered.push({
        id: `${kind}:${surface.surfaceKey}`,
        scopeKind: kind,
        surfaceKey: surface.surfaceKey,
        entityKind: null,
        entityId: null,
        groupKind: null,
        groupId: null,
      });
      continue;
    }
    const candidates = targetAuthority?.listTargets?.({
      surfaceKey: surface.surfaceKey,
      scopeKind: kind,
      entityKind: scope.entityKind,
    }) || [];
    for (const candidate of candidates) {
      offered.push({
        id: `${kind}:${surface.surfaceKey}:${scope.entityKind}:${candidate.id}`,
        scopeKind: kind,
        surfaceKey: surface.surfaceKey,
        entityKind: kind === "entity" ? scope.entityKind : null,
        entityId: kind === "entity" ? candidate.id : null,
        groupKind: kind === "group" ? scope.entityKind : null,
        groupId: kind === "group" ? candidate.id : null,
        labelText: candidate.labelText,
      });
    }
  }
  return { declaredScopeIds: declared, targets: offered };
}

export function targetToConcreteScope(target) {
  if (target.scopeKind === "group") {
    return {
      kind: "group",
      surfaceKey: target.surfaceKey,
      groupKind: target.groupKind,
      groupId: target.groupId,
    };
  }
  if (target.scopeKind === "entity") {
    return {
      kind: "entity",
      surfaceKey: target.surfaceKey,
      entityKind: target.entityKind,
      entityId: target.entityId,
    };
  }
  return { kind: target.scopeKind, surfaceKey: target.surfaceKey };
}

// The resolver's per-surface target context. Groups/entities are included only
// when the selected target actually narrows to them, so resolution at "every
// card" never silently reads a single channel's delta.
export function targetToResolverContext(target, recipeKey) {
  const groups = [];
  let entity = null;
  if (target.scopeKind === "group") {
    groups.push({ kind: target.groupKind, id: target.groupId, active: true });
  }
  if (target.scopeKind === "entity") {
    entity = { kind: target.entityKind, id: target.entityId, active: true };
    // An entity always sits inside its authority-declared parent group, so the
    // group layer stays visible in the inheritance chain.
    const parent = target.parentGroup;
    if (parent) groups.push({ kind: parent.kind, id: parent.id, active: true });
  }
  return {
    authorityValidated: false,
    recipeKey,
    surfaceKey: target.surfaceKey,
    entity,
    groups,
    invalidTargets: [],
  };
}

function propertyScopeIds(property) {
  return property.allowedScopes.map(scopeId);
}

// DS-R4: reading order is reviewed contract truth in schema 1.2.0. The parser
// already rejects duplicates and unknown keys. Omitted surfaces retain their
// deterministic canonical order after the listed keys.
function orderSurfaces(surfaces, surfaceOrder) {
  if (!Array.isArray(surfaceOrder) || surfaceOrder.length === 0) return surfaces;
  const rank = new Map(surfaceOrder.map((key, index) => [key, index]));
  return [...surfaces].sort((left, right) =>
    (rank.has(left.surfaceKey) ? rank.get(left.surfaceKey) : Number.MAX_SAFE_INTEGER)
    - (rank.has(right.surfaceKey) ? rank.get(right.surfaceKey) : Number.MAX_SAFE_INTEGER)
    || left.surfaceKey.localeCompare(right.surfaceKey));
}

export function materializeContract({
  contract,
  controlRegistry,
  previewRegistry,
  targetAuthority,
  eligibility = "test",
  availableAuthorityHooks = [],
} = {}) {
  if (!contract) {
    return Object.freeze({ state: STUDIO_CONTRACT_STATES.LOADING, sections: [], presets: [] });
  }

  const recipeKey = contract.identity.recipeKey;
  const applicability = responsiveApplicabilityOf(contract);
  const surfaces = orderSurfaces(
    contract.presentation.surfaces,
    contract.presentation.surfaceOrder,
  );
  const sections = surfaces.map((surface) => {
    const previewKey = surface.previewKey;
    const previewSupported = !!previewRegistry?.supports?.(previewKey, {
      recipeKey,
      surfaceKey: surface.surfaceKey,
      contract,
    });
    const { declaredScopeIds, targets } = materializeTargets({ surface, targetAuthority });
    const properties = surface.properties.map((property) => {
      let definition = null;
      try {
        definition = controlRegistry?.get?.(property.controlKey) || null;
      } catch {
        definition = null;
      }
      const compatibility = resolveControlCompatibility({
        definition,
        property,
        contract,
        selectedScope: null,
        eligibility,
        availableAuthorityHooks,
      });
      // Responsive applicability is contract metadata, not a recipe branch:
      // a contract that declares no region yields `null`, and every property is
      // then unconstrained exactly as it was before schema 1.3.0.
      const classKeys = applicability
        ? (applicability.properties.find((entry) =>
          entry.surfaceKey === surface.surfaceKey
          && entry.propertyKey === property.propertyKey)?.classKeys || [])
        : null;
      return Object.freeze({
        propertyKey: property.propertyKey,
        surfaceKey: surface.surfaceKey,
        labelKey: property.labelKey,
        controlKey: property.controlKey,
        applicableClassKeys: classKeys ? Object.freeze([...classKeys]) : null,
        controlAvailable: !!definition && compatibility.supported,
        valueSchema: property.valueSchema,
        allowedScopeIds: propertyScopeIds(property),
        allowedScopes: property.allowedScopes,
        accessibility: property.accessibility,
        resetCapability: compatibility.resetCapability,
        requiredAuthorityHooks: compatibility.requiredAuthorityHooks,
        missingAuthorityHooks: compatibility.missingAuthorityHooks,
        operationEligible: compatibility.operationEligible,
        diagnostics: compatibility.diagnostics,
        group: derivePropertyGroup(property, surface.surfaceKey),
      });
    });
    const groups = PROPERTY_GROUPS
      .map((group) => ({ group, properties: properties.filter((entry) => entry.group === group) }))
      .filter((entry) => entry.properties.length > 0);
    return Object.freeze({
      sectionId: surface.surfaceKey,
      surfaceKey: surface.surfaceKey,
      labelKey: `surface.${surface.surfaceKey}`,
      previewKey,
      previewSupported,
      rendererKey: surface.rendererKey,
      recipeOwnedProfile: contract.presentation.profileSurface?.surfaceKey === surface.surfaceKey,
      propertyCount: properties.length,
      declaredScopeIds,
      targets,
      properties,
      groups,
    });
  });

  const namedPresets = contract.presentation.namedPresets || [];
  const presets = namedPresets
    .map((preset) => describeNamedPreset(contract, preset.presetKey))
    .filter(Boolean)
    .filter((preset) => preset.status === "frozen");

  const totalProperties = sections.reduce((total, section) => total + section.propertyCount, 0);
  const state = totalProperties === 0
    ? STUDIO_CONTRACT_STATES.EMPTY
    : STUDIO_CONTRACT_STATES.VALID;

  return Object.freeze({
    state,
    recipeKey,
    responsiveClasses: applicability
      ? Object.freeze(applicability.classes.map((entry) => Object.freeze({
        classKey: entry.classKey,
        frames: Object.freeze([...entry.frames]),
      })))
      : null,
    recipeLabelKey: `recipe.${recipeKey}`,
    contractSchemaVersion: contract.identity.contractSchemaVersion,
    presentationCapabilityVersion: contract.identity.presentationCapabilityVersion,
    testOnly: contract.metadata.testOnly === true,
    hasPresets: presets.length > 0,
    presets,
    sections,
    totalProperties,
  });
}

// Which targets a property may actually be edited at, given the section target
// the user picked. A property that refuses the selected scope is never edited
// silently at a broader one — it is disabled with a reason instead.
export function propertyAllowsTarget(property, target) {
  if (!target) return false;
  const wanted = target.scopeKind === "group"
    ? `group:${target.groupKind}`
    : target.scopeKind === "entity"
      ? `entity:${target.entityKind}`
      : target.scopeKind;
  return property.allowedScopeIds.includes(wanted);
}

// Whether one materialized property applies in the frame the preview is
// currently showing. A contract with no applicability region constrains
// nothing; an unmapped frame constrains everything, because an unknown frame is
// not a licence to apply values that were never certified for it.
export function propertyAppliesInSelectedFrame(contract, property, frameKey) {
  if (!responsiveApplicabilityOf(contract)) return true;
  const classKey = presentationClassForFrame(contract, frameKey);
  if (classKey === null) return false;
  return propertyAppliesInClass(contract, property.surfaceKey, property.propertyKey, classKey);
}

// The presentation class a frame belongs to, or null when the contract declares
// no responsive constraint at all.
export function selectedPresentationClass(contract, frameKey) {
  return responsiveApplicabilityOf(contract)
    ? presentationClassForFrame(contract, frameKey)
    : null;
}

// The broadest scope a property still accepts, used to explain a refusal.
export function widestAllowedScopeId(property) {
  const order = ["verse", "surface"];
  for (const scopeId of order) {
    if (property.allowedScopeIds.includes(scopeId)) return scopeId;
  }
  return property.allowedScopeIds[0] || "verse";
}
