const DIAGNOSTIC_MESSAGES = Object.freeze({
  unknown_registry_version: "The requested registry version is unavailable.",
  unknown_control_key: "The design control is not registered.",
  unknown_preview_key: "The design preview is not registered.",
  incompatible_value_kind: "The design control does not support this value kind.",
  incompatible_unit: "The design control does not support this unit.",
  incompatible_scope: "The design control does not support this scope.",
  incompatible_contract_version: "The registry entry is incompatible with this Shape Contract.",
  unsupported_control: "The design control is unavailable for this operation.",
  unsupported_preview: "The design preview is unavailable for this surface.",
  loader_unavailable: "The requested dormant module loader is unavailable.",
  loader_key_mismatch: "The loaded module does not match the registered loader key.",
  test_only_entry_in_production_eligibility: "A test-only registry entry is not production eligible.",
  invalid_operation_generation: "The requested semantic operation is invalid.",
  invalid_operation_batch: "The requested semantic operation batch is invalid.",
  preset_schema_unavailable: "Named compound presets require a reviewed recipe contract descriptor.",
  unknown_preset_key: "The named preset is not declared by this Shape Contract.",
  ineligible_preset_status: "The named preset is not eligible for this operation.",
  incompatible_preset_surface: "The named preset is not compatible with this surface.",
  incompatible_preset_scope: "The named preset is not compatible with this scope.",
  preset_target_not_authority_validated: "The preset target was not authority-validated.",
  invalid_preset_expansion: "The named preset could not be expanded into valid operations.",
  invalid_preview_envelope: "The preview envelope is invalid.",
  invalid_fixture: "The synthetic preview fixture is invalid.",
  fixture_privacy_violation: "The preview fixture contains a forbidden private or live-data shape.",
  nondeterministic_fixture: "The preview fixture is not deterministic.",
  transport_side_effect_violation: "The preview foundation cannot use transport or side-effect authority.",
  catalog_parity_mismatch: "The registry catalog projection does not match its authority.",
});

export const REGISTRY_DIAGNOSTIC_CODES = Object.freeze(
  Object.keys(DIAGNOSTIC_MESSAGES),
);

export function isRegistryDiagnosticCode(value) {
  return REGISTRY_DIAGNOSTIC_CODES.includes(value);
}

export function createRegistryDiagnostic(
  code,
  {
    severity = "error",
    entryKey = null,
    propertyKey = null,
    surfaceKey = null,
    reasonKey = null,
  } = {},
) {
  const safeCode = isRegistryDiagnosticCode(code) ? code : "catalog_parity_mismatch";
  return Object.freeze({
    code: safeCode,
    severity: severity === "warning" || severity === "info" ? severity : "error",
    message: DIAGNOSTIC_MESSAGES[safeCode],
    entryKey: typeof entryKey === "string" ? entryKey : null,
    propertyKey: typeof propertyKey === "string" ? propertyKey : null,
    surfaceKey: typeof surfaceKey === "string" ? surfaceKey : null,
    reasonKey: typeof reasonKey === "string" ? reasonKey : null,
  });
}

export class RegistryFoundationError extends Error {
  constructor(code, details = {}) {
    const diagnostic = createRegistryDiagnostic(code, details);
    super(diagnostic.message);
    this.name = "RegistryFoundationError";
    this.code = diagnostic.code;
    this.diagnostics = Object.freeze([diagnostic]);
  }

  toPublic() {
    return {
      code: this.code,
      message: DIAGNOSTIC_MESSAGES[this.code],
      diagnostics: this.diagnostics.map((diagnostic) => ({ ...diagnostic })),
    };
  }
}

export function failRegistry(code, details) {
  throw new RegistryFoundationError(code, details);
}

