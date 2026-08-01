import {
  DESIGN_CONTROL_REGISTRY_VERSION,
  deepFreezeRegistryValue,
} from "./registryCatalog.mjs";
import { resolveControlCompatibility } from "./controlCompatibility.mjs";
import { createRegistryDiagnostic } from "./registryDiagnostics.mjs";

function safeFailure(code, property, definition, reasonKey = null) {
  return deepFreezeRegistryValue({
    ok: false,
    operation: null,
    diagnostics: [createRegistryDiagnostic(code, {
      entryKey: definition?.key || property?.controlKey || null,
      propertyKey: property?.propertyKey || null,
      reasonKey,
    })],
  });
}

export function generateControlOperation({
  contract,
  property,
  definition,
  scope,
  action,
  value,
  parseLocalDraft,
  registryVersion = DESIGN_CONTROL_REGISTRY_VERSION,
  eligibility = "test",
  availableAuthorityHooks = [],
} = {}) {
  if (typeof parseLocalDraft !== "function") {
    return safeFailure(
      "invalid_operation_generation",
      property,
      definition,
      "operation.dsR1ValidatorRequired",
    );
  }
  const compatibility = resolveControlCompatibility({
    definition,
    property,
    contract,
    selectedScope: scope,
    registryVersion,
    eligibility,
    availableAuthorityHooks,
  });
  if (!compatibility.supported) {
    return deepFreezeRegistryValue({
      ok: false,
      operation: null,
      diagnostics: [...compatibility.diagnostics],
    });
  }
  if (!compatibility.operationEligible && action === "set") {
    return safeFailure(
      "unsupported_control",
      property,
      definition,
      "operation.requiredAuthorityInactive",
    );
  }
  if (action !== "set" && action !== "delete") {
    return safeFailure("invalid_operation_generation", property, definition);
  }
  if (
    (action === "set" && definition.operationContract.supportsSet !== true)
    || (action === "delete" && definition.operationContract.supportsDelete !== true)
  ) {
    return safeFailure("unsupported_control", property, definition);
  }
  const operation = {
    operation: action,
    scope,
    propertyKey: property.propertyKey,
    ...(action === "set" ? { value } : {}),
  };
  try {
    const parsed = parseLocalDraft({
      schemaVersion: 1,
      operations: [operation],
    }, contract);
    return deepFreezeRegistryValue({
      ok: true,
      operation: { ...parsed.operations[0] },
      diagnostics: [],
    });
  } catch {
    return safeFailure("invalid_operation_generation", property, definition);
  }
}

