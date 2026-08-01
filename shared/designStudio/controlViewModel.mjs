import { deepFreezeRegistryValue } from "./registryCatalog.mjs";
import { resolveControlCompatibility } from "./controlCompatibility.mjs";

function sameScope(left, right) {
  if (!left || !right || left.kind !== right.kind || left.surfaceKey !== right.surfaceKey) return false;
  if (left.kind === "group") {
    return left.groupKind === right.groupKind && left.groupId === right.groupId;
  }
  if (left.kind === "entity") {
    return left.entityKind === right.entityKind && left.entityId === right.entityId;
  }
  return true;
}

export function createControlViewModel({
  contract,
  property,
  definition,
  resolvedProperty = null,
  selectedScope,
  localDraft = null,
  validationDiagnostics = [],
  registryVersion,
  eligibility = "test",
  availableAuthorityHooks = [],
} = {}) {
  const compatibility = resolveControlCompatibility({
    definition,
    property,
    contract,
    selectedScope,
    registryVersion,
    eligibility,
    availableAuthorityHooks,
  });
  const draftOperation = localDraft?.operations?.find((operation) =>
    operation.propertyKey === property?.propertyKey
    && sameScope(operation.scope, selectedScope)) || null;
  return deepFreezeRegistryValue({
    labelKey: property?.labelKey || null,
    propertyKey: property?.propertyKey || null,
    controlKey: compatibility.controlKey,
    controlVersion: compatibility.controlVersion,
    supported: compatibility.supported,
    operationEligible: compatibility.operationEligible,
    currentValue: resolvedProperty?.value ?? null,
    currentSource: resolvedProperty?.source || null,
    inherited: resolvedProperty?.inherited === true,
    selectedScope: selectedScope ? { ...selectedScope } : null,
    draft: draftOperation
      ? {
          operation: draftOperation.operation,
          value: draftOperation.operation === "set" ? draftOperation.value : null,
        }
      : null,
    valueConstraints: compatibility.valueConstraints,
    allowedScopes: compatibility.allowedScopes,
    resetAvailable: compatibility.resetCapability,
    compoundOperationBatching: compatibility.compoundOperationBatching,
    requiredAuthorityHooks: compatibility.requiredAuthorityHooks,
    missingAuthorityHooks: compatibility.missingAuthorityHooks,
    diagnostics: [
      ...compatibility.diagnostics,
      ...(Array.isArray(validationDiagnostics)
        ? validationDiagnostics.map((diagnostic) => ({
            code: typeof diagnostic?.code === "string" ? diagnostic.code : "invalid_operation_generation",
            severity: diagnostic?.severity === "warning" ? "warning" : "error",
            message: typeof diagnostic?.message === "string" ? diagnostic.message : null,
          }))
        : []),
    ],
    operationDescriptors: Object.freeze({
      set: definition?.operationContract?.supportsSet === true,
      delete: definition?.operationContract?.supportsDelete === true,
      persistsDirectly: false,
    }),
  });
}

