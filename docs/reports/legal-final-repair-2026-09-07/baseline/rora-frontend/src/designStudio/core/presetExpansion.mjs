// Variant Layer — Design Studio DS-RP — named-preset expansion.
//
// This is the exact closure of the DS-R2 YELLOW. DS-R2 could batch several
// independent operations but had no way to prove a *named* group of values was
// recipe-owned, so it returned `preset_schema_unavailable`. Shape Contract
// schema 1.1.0 now carries reviewed `presentation.namedPresets`, and this pure
// expander turns one of them plus one authority-validated target into ordinary
// DS-R1 local-draft operations.
//
// Invariants:
//   - values come only from the validated contract, never from the caller;
//   - the injected DS-R1 parser is the single validator (nothing is duplicated);
//   - the batch is atomic: one bad entry yields zero operations;
//   - order is deterministic (DS-R1 sorts scope, then property);
//   - reset stays `delete`; inherited/excluded coordinates emit nothing at all,
//     so a preset never copies a fallback value into a durable override;
//   - nothing is persisted and no actor authority is inferred.

import { deepFreezeRegistryValue } from "./registryCatalog.mjs";
import { createRegistryDiagnostic } from "./registryDiagnostics.mjs";
import { generateAtomicOperationBatch } from "./compoundOperations.mjs";

const BINDING_KEYS = Object.freeze([
  "archetypeKey",
  "recipeKey",
  "recipeVersion",
  "contractSchemaVersion",
  "presentationCapabilityVersion",
  "contractHash",
]);

function failure(code, presetKey, reasonKey = null) {
  return deepFreezeRegistryValue({
    ok: false,
    atomic: true,
    persisted: false,
    presetKey: typeof presetKey === "string" ? presetKey : null,
    presetVersion: null,
    batchKey: null,
    operations: [],
    affectedProperties: [],
    inheritedProperties: [],
    excludedProperties: [],
    diagnostics: [createRegistryDiagnostic(code, { entryKey: presetKey, reasonKey })],
  });
}

function scopeAllowedKey(scope) {
  return scope.kind === "group" || scope.kind === "entity"
    ? `${scope.kind}:${scope.entityKind}`
    : scope.kind;
}

// Builds the concrete DS-R1 scope for one entry. The preset itself carries no
// ID: group/entity coordinates come from the caller's authority-validated
// target, exactly as the future Studio will supply them.
function concreteScopeFor(entry, target) {
  if (target.scopeKind === "verse" || target.scopeKind === "surface") {
    return { kind: target.scopeKind, surfaceKey: entry.surfaceKey };
  }
  if (target.scopeKind === "group") {
    return {
      kind: "group",
      surfaceKey: entry.surfaceKey,
      groupKind: target.groupKind,
      groupId: target.groupId,
    };
  }
  return {
    kind: "entity",
    surfaceKey: entry.surfaceKey,
    entityKind: target.entityKind,
    entityId: target.entityId,
  };
}

function targetScopeAllowedKey(target) {
  if (target.scopeKind === "group") return `group:${target.groupKind}`;
  if (target.scopeKind === "entity") return `entity:${target.entityKind}`;
  return target.scopeKind;
}

export function expandNamedPreset({
  contract,
  presetKey,
  target,
  parseLocalDraft,
  eligibility = "production",
  expectedBinding = null,
  isPresetEligible,
} = {}) {
  if (typeof parseLocalDraft !== "function") {
    return failure("invalid_preset_expansion", presetKey, "preset.dsR1ValidatorRequired");
  }
  const presets = contract?.presentation?.namedPresets;
  if (!Array.isArray(presets)) {
    return failure("preset_schema_unavailable", presetKey, "preset.contractDeclaresNoPresets");
  }

  // Exact contract identity. A draft assembled against an older contract hash
  // can never be replayed onto a newer one.
  if (expectedBinding !== null) {
    const identity = contract?.identity || {};
    const matches = BINDING_KEYS.every((key) => identity[key] === expectedBinding[key]);
    if (!matches) {
      return failure("invalid_preset_expansion", presetKey, "preset.staleContractBinding");
    }
  }

  const preset = presets.find((entry) => entry.presetKey === presetKey) || null;
  if (!preset) return failure("unknown_preset_key", presetKey);

  const eligible = typeof isPresetEligible === "function"
    ? isPresetEligible(preset, eligibility) === true
    : preset.status === "frozen";
  if (!eligible) {
    return failure("ineligible_preset_status", presetKey, `preset.status.${preset.status}`);
  }

  if (!target || typeof target !== "object" || target.authorityValidated !== true) {
    return failure("preset_target_not_authority_validated", presetKey);
  }
  const allowedKeys = preset.allowedScopes.map(scopeAllowedKey);
  if (!allowedKeys.includes(targetScopeAllowedKey(target))) {
    return failure("incompatible_preset_scope", presetKey);
  }
  if (
    typeof target.surfaceKey === "string"
    && !preset.surfaceCompatibility.includes(target.surfaceKey)
  ) {
    return failure("incompatible_preset_surface", presetKey);
  }
  // A surface preset is applied to exactly one selected surface; a Verse theme
  // reaches every surface it declares.
  const entries = preset.kind === "surface_preset" && typeof target.surfaceKey === "string"
    ? preset.entries.filter((entry) => entry.surfaceKey === target.surfaceKey)
    : preset.entries;
  if (entries.length < 1) {
    return failure("incompatible_preset_surface", presetKey);
  }

  const batch = generateAtomicOperationBatch({
    batchKey: preset.presetKey,
    operations: entries.map((entry) => ({
      operation: "set",
      scope: concreteScopeFor(entry, target),
      propertyKey: entry.propertyKey,
      value: entry.value,
    })),
    contract,
    parseLocalDraft,
    // A Verse theme legitimately spans several surfaces, so each operation
    // carries its own surface coordinate. Every one of them is still an
    // independently declared, independently validated property.
    allowMixedScopes: true,
    presetOrigin: { presetKey: preset.presetKey, presetVersion: preset.version },
  });

  if (!batch.ok) {
    return deepFreezeRegistryValue({
      ok: false,
      atomic: true,
      persisted: false,
      presetKey: preset.presetKey,
      presetVersion: preset.version,
      batchKey: null,
      operations: [],
      affectedProperties: [],
      inheritedProperties: [],
      excludedProperties: [],
      diagnostics: batch.diagnostics.map((diagnostic) => ({ ...diagnostic })),
    });
  }

  const coordinate = (entry) => `${entry.surfaceKey}:${entry.propertyKey}`;
  return deepFreezeRegistryValue({
    ok: true,
    atomic: true,
    persisted: false,
    presetKey: preset.presetKey,
    presetVersion: preset.version,
    batchKey: batch.batchKey,
    operations: batch.operations.map((operation) => ({ ...operation })),
    affectedProperties: [...batch.affectedProperties],
    // Reported so the Studio can show what a preset deliberately leaves alone.
    // Neither list produces an operation: inheritance stays inheritance.
    inheritedProperties: preset.inheritance.inherited.map(coordinate).sort(),
    excludedProperties: preset.inheritance.excluded.map(coordinate).sort(),
    diagnostics: [],
  });
}

// Pure read model for the future Studio: what a preset would do, without
// generating or applying anything.
export function describeNamedPreset(contract, presetKey) {
  const preset = (contract?.presentation?.namedPresets || [])
    .find((entry) => entry.presetKey === presetKey);
  if (!preset) return null;
  return deepFreezeRegistryValue({
    presetKey: preset.presetKey,
    version: preset.version,
    status: preset.status,
    kind: preset.kind,
    labelKey: preset.labelKey,
    descriptionKey: preset.descriptionKey,
    surfaceCompatibility: [...preset.surfaceCompatibility],
    allowedScopes: preset.allowedScopes.map((scope) => ({ ...scope })),
    setProperties: preset.entries.map((entry) => `${entry.surfaceKey}:${entry.propertyKey}`),
    inheritedProperties: preset.inheritance.inherited
      .map((entry) => `${entry.surfaceKey}:${entry.propertyKey}`),
    excludedProperties: preset.inheritance.excluded
      .map((entry) => `${entry.surfaceKey}:${entry.propertyKey}`),
    exclusionReasons: preset.inheritance.excluded
      .map((entry) => ({
        propertyKey: `${entry.surfaceKey}:${entry.propertyKey}`,
        reasonKey: entry.reasonKey,
      })),
  });
}
