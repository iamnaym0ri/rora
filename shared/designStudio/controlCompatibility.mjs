import {
  DESIGN_CONTROL_REGISTRY_VERSION,
  deepFreezeRegistryValue,
} from "./registryCatalog.mjs";
import {
  createRegistryDiagnostic,
} from "./registryDiagnostics.mjs";

function scopeKind(scope) {
  return scope && typeof scope.kind === "string" ? scope.kind : null;
}

function allowedScopeCoordinate(scope) {
  if (!scope || typeof scope.kind !== "string") return null;
  if (scope.kind === "group") return `group:${scope.entityKind || scope.groupKind || ""}`;
  if (scope.kind === "entity") return `entity:${scope.entityKind || ""}`;
  return scope.kind;
}

function valueUnit(valueSchema) {
  return valueSchema?.kind === "number" || valueSchema?.kind === "length"
    ? valueSchema.unit
    : null;
}

function copiedValueConstraints(valueSchema) {
  if (!valueSchema || typeof valueSchema !== "object") return null;
  const result = { kind: valueSchema.kind };
  for (const key of [
    "values",
    "formats",
    "min",
    "max",
    "step",
    "unit",
    "allowedCrops",
    "altRequired",
    "justificationKey",
  ]) {
    if (Object.prototype.hasOwnProperty.call(valueSchema, key)) {
      result[key] = Array.isArray(valueSchema[key])
        ? [...valueSchema[key]]
        : valueSchema[key];
    }
  }
  return result;
}

function contractVersionCompatible(definition, contract) {
  const identity = contract?.identity;
  return !!identity
    && contract?.compatibility?.controlRegistryVersion === DESIGN_CONTROL_REGISTRY_VERSION
    && definition.contractCompatibility.shapeContractSchemaVersions
      .includes(identity.contractSchemaVersion)
    && definition.contractCompatibility.presentationCapabilityVersions
      .includes(identity.presentationCapabilityVersion);
}

export function resolveControlCompatibility({
  definition,
  property,
  contract,
  selectedScope = null,
  registryVersion = DESIGN_CONTROL_REGISTRY_VERSION,
  eligibility = "test",
  availableAuthorityHooks = [],
} = {}) {
  const diagnostics = [];
  if (registryVersion !== DESIGN_CONTROL_REGISTRY_VERSION) {
    diagnostics.push(createRegistryDiagnostic("unknown_registry_version"));
  }
  if (!definition || definition.key !== property?.controlKey) {
    diagnostics.push(createRegistryDiagnostic("unknown_control_key", {
      entryKey: property?.controlKey,
      propertyKey: property?.propertyKey,
    }));
  }
  if (
    definition
    && eligibility === "production"
    && (definition.testOnly || definition.status === "testOnly")
  ) {
    diagnostics.push(createRegistryDiagnostic("test_only_entry_in_production_eligibility", {
      entryKey: definition.key,
      propertyKey: property?.propertyKey,
    }));
  }
  if (definition && property && !definition.supportedValueKinds.includes(property.valueSchema?.kind)) {
    diagnostics.push(createRegistryDiagnostic("incompatible_value_kind", {
      entryKey: definition.key,
      propertyKey: property.propertyKey,
    }));
  }
  const unit = valueUnit(property?.valueSchema);
  if (definition && unit && !definition.supportedUnits.includes(unit)) {
    diagnostics.push(createRegistryDiagnostic("incompatible_unit", {
      entryKey: definition.key,
      propertyKey: property?.propertyKey,
    }));
  }
  const selectedScopeKind = scopeKind(selectedScope);
  const selectedCoordinate = allowedScopeCoordinate(selectedScope);
  const propertyScopeCoordinates = Array.isArray(property?.allowedScopes)
    ? property.allowedScopes.map(allowedScopeCoordinate)
    : [];
  if (
    definition
    && selectedScopeKind
    && (
      !definition.supportsScopes.includes(selectedScopeKind)
      || !propertyScopeCoordinates.includes(selectedCoordinate)
    )
  ) {
    diagnostics.push(createRegistryDiagnostic("incompatible_scope", {
      entryKey: definition.key,
      propertyKey: property?.propertyKey,
    }));
  }
  if (definition && !contractVersionCompatible(definition, contract)) {
    diagnostics.push(createRegistryDiagnostic("incompatible_contract_version", {
      entryKey: definition.key,
      propertyKey: property?.propertyKey,
    }));
  }
  const missingAuthorityHooks = definition
    ? definition.requiredAuthorityHooks
      .filter((hook) => !availableAuthorityHooks.includes(hook))
    : [];
  const compatible = diagnostics.length === 0;
  const operationEligible = compatible && missingAuthorityHooks.length === 0;
  return deepFreezeRegistryValue({
    supported: compatible,
    operationEligible,
    controlKey: definition?.key || property?.controlKey || null,
    controlVersion: definition?.version || null,
    expectedValueKind: property?.valueSchema?.kind || null,
    valueConstraints: copiedValueConstraints(property?.valueSchema),
    selectedScopeKind,
    allowedScopes: Array.isArray(property?.allowedScopes)
      ? property.allowedScopes.map((scope) => ({ ...scope }))
      : [],
    resetCapability: property?.inheritance?.reset === "delete_delta"
      && definition?.operationContract?.supportsDelete === true,
    compoundOperationBatching: definition?.mode === "compound_capable",
    requiredAuthorityHooks: definition ? [...definition.requiredAuthorityHooks] : [],
    missingAuthorityHooks,
    actorAuthorityInferred: false,
    diagnostics,
  });
}
