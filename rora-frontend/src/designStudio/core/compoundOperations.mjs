import { canonicalRegistryJson, deepFreezeRegistryValue } from "./registryCatalog.mjs";
import { createRegistryDiagnostic } from "./registryDiagnostics.mjs";

function operationCoordinate(operation) {
  const scope = operation.scope || {};
  const target = scope.kind === "group"
    ? `${scope.groupKind}:${scope.groupId}`
    : scope.kind === "entity"
      ? `${scope.entityKind}:${scope.entityId}`
      : "";
  return `${scope.kind}:${scope.surfaceKey}:${target}:${operation.propertyKey}`;
}

function scopeCoordinate(operation) {
  return operationCoordinate({ ...operation, propertyKey: "" });
}

function failed(code, batchKey, reasonKey = null) {
  return deepFreezeRegistryValue({
    ok: false,
    atomic: true,
    persisted: false,
    batchKey: typeof batchKey === "string" ? batchKey : null,
    operations: [],
    affectedProperties: [],
    diagnostics: [createRegistryDiagnostic(code, { reasonKey })],
  });
}

export function generateAtomicOperationBatch({
  batchKey,
  operations,
  contract,
  parseLocalDraft,
  duplicateRule = "last_input_wins",
  allowMixedScopes = false,
  presetDescriptor = null,
  presetOrigin = null,
} = {}) {
  // A caller-supplied ad-hoc descriptor is still refused: the global registry
  // may never invent recipe-specific preset values. Since DS-RP, named presets
  // reach this function only through `presetOrigin`, which the preset expander
  // reads back out of a validated recipe Shape Contract.
  if (presetDescriptor !== null) {
    return failed("preset_schema_unavailable", batchKey, "preset.shapeContractDescriptorRequired");
  }
  if (
    presetOrigin !== null
    && (typeof presetOrigin?.presetKey !== "string"
      || typeof presetOrigin?.presetVersion !== "string"
      || Object.keys(presetOrigin).length !== 2)
  ) {
    return failed("invalid_operation_batch", batchKey, "batch.invalidPresetOrigin");
  }
  if (
    typeof batchKey !== "string"
    || !/^[A-Za-z][A-Za-z0-9._:-]{0,119}$/.test(batchKey)
    || !Array.isArray(operations)
    || operations.length < 1
    || typeof parseLocalDraft !== "function"
    || duplicateRule !== "last_input_wins"
  ) {
    return failed("invalid_operation_batch", batchKey);
  }

  const collapsed = new Map();
  for (const operation of operations) {
    if (!operation || typeof operation !== "object") {
      return failed("invalid_operation_batch", batchKey);
    }
    collapsed.set(operationCoordinate(operation), operation);
  }
  const selected = [...collapsed.values()];
  if (!allowMixedScopes && new Set(selected.map(scopeCoordinate)).size > 1) {
    return failed("invalid_operation_batch", batchKey, "batch.mixedScopesUnsupported");
  }
  try {
    const parsed = parseLocalDraft({
      schemaVersion: 1,
      operations: selected,
    }, contract);
    const normalized = {
      ok: true,
      atomic: true,
      persisted: false,
      batchKey,
      duplicateRule,
      ...(presetOrigin === null ? {} : { presetOrigin: { ...presetOrigin } }),
      operations: parsed.operations.map((operation) => ({ ...operation })),
      affectedProperties: [...new Set(parsed.operations.map((operation) =>
        `${operation.scope.surfaceKey}:${operation.propertyKey}`))].sort(),
      diagnostics: [],
    };
    canonicalRegistryJson(normalized);
    return deepFreezeRegistryValue(normalized);
  } catch {
    return failed("invalid_operation_batch", batchKey);
  }
}

