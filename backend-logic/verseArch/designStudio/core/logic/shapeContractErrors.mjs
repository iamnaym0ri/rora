// Variant Layer — Design Studio DS-R1 — stable, non-leaky diagnostics.
//
// These errors are pure contract/resolver errors. They are deliberately
// separate from Config Core's production error map because DS-R1 is dormant
// and must not change the current route/service response contract.

export const PRESENTATION_DIAGNOSTIC_CODES = Object.freeze({
  INVALID_CONTRACT: "invalid_contract",
  UNSUPPORTED_CONTRACT_SCHEMA_VERSION: "unsupported_contract_schema_version",
  INVALID_CONTRACT_HASH: "invalid_contract_hash",
  INELIGIBLE_CONTRACT_STATUS: "ineligible_contract_status",
  UNKNOWN_RENDERER_KEY: "unknown_renderer_key",
  UNKNOWN_SURFACE: "unknown_surface",
  UNKNOWN_PROPERTY: "unknown_property",
  UNKNOWN_CONTROL_KEY: "unknown_control_key",
  UNKNOWN_PREVIEW_KEY: "unknown_preview_key",
  INVALID_VALUE_SCHEMA: "invalid_value_schema",
  INVALID_BASE_VALUE: "invalid_base_value",
  INVALID_SCOPE: "invalid_scope",
  INVALID_DEPENDENCY: "invalid_dependency",
  INVALID_OVERRIDE_BINDING: "invalid_override_binding",
  CONTRACT_OVERRIDE_IDENTITY_MISMATCH: "contract_override_identity_mismatch",
  UNKNOWN_TARGET: "unknown_target",
  TARGET_NOT_AUTHORITY_VALIDATED: "target_not_authority_validated",
  OUT_OF_BOUNDS_VALUE: "out_of_bounds_value",
  CONTRAST_FAILURE: "contrast_failure",
  CONTRAST_INDETERMINATE: "contrast_indeterminate",
  DOCUMENT_CAPACITY_EXCEEDED: "document_capacity_exceeded",
  INCOMPATIBLE_PROFILE_PAYLOAD: "incompatible_profile_payload",
  UNKNOWN_COMPATIBILITY_UPGRADE: "unknown_compatibility_upgrade",
  RESOLVER_UNAVAILABLE: "resolver_unavailable",
  // DS-RP — recipe-owned named presets (Shape Contract schema 1.1.0).
  INVALID_NAMED_PRESET: "invalid_named_preset",
  UNKNOWN_PRESET_KEY: "unknown_preset_key",
  UNSUPPORTED_PRESET_CAPABILITY: "unsupported_preset_capability",
  INCOMPATIBLE_PRESET_SURFACE: "incompatible_preset_surface",
  INCOMPATIBLE_PRESET_SCOPE: "incompatible_preset_scope",
  INELIGIBLE_PRESET_STATUS: "ineligible_preset_status",
  INCOMPLETE_PRESET_ACCOUNTING: "incomplete_preset_accounting",
  DUPLICATE_PRESET_COORDINATE: "duplicate_preset_coordinate",
  // DS-R5 — responsive applicability (Shape Contract schema 1.3.0).
  INVALID_RESPONSIVE_APPLICABILITY: "invalid_responsive_applicability",
  UNSUPPORTED_RESPONSIVE_CAPABILITY: "unsupported_responsive_capability",
  PROPERTY_NOT_APPLICABLE_IN_CLASS: "property_not_applicable_in_class",
});

const SAFE_MESSAGES = Object.freeze({
  invalid_contract: "The Shape Contract is invalid.",
  unsupported_contract_schema_version: "The Shape Contract version is unsupported.",
  invalid_contract_hash: "The Shape Contract hash did not verify.",
  ineligible_contract_status: "The Shape Contract is not eligible for this operation.",
  unknown_renderer_key: "The Shape Contract references an unknown renderer.",
  unknown_surface: "The presentation surface is not declared.",
  unknown_property: "The presentation property is not declared.",
  unknown_control_key: "The Shape Contract references an unknown control.",
  unknown_preview_key: "The Shape Contract references an unknown preview.",
  invalid_value_schema: "The presentation value schema is invalid.",
  invalid_base_value: "A recipe base presentation value is invalid.",
  invalid_scope: "The presentation scope is invalid.",
  invalid_dependency: "A presentation dependency is invalid.",
  invalid_override_binding: "The presentation override binding is invalid.",
  contract_override_identity_mismatch: "The presentation overrides do not match the Shape Contract.",
  unknown_target: "The presentation target is unavailable or invalid.",
  target_not_authority_validated: "The presentation target was not authority-validated.",
  out_of_bounds_value: "The presentation value is outside its allowed bounds.",
  contrast_failure: "The resolved colors do not meet the required contrast.",
  contrast_indeterminate: "Contrast requires a composed background before it can be validated.",
  document_capacity_exceeded: "The presentation document exceeds its allowed capacity.",
  incompatible_profile_payload: "The recipe profile expectation is incompatible with the safe payload.",
  unknown_compatibility_upgrade: "No reviewed compatibility upgrade is registered.",
  resolver_unavailable: "The presentation resolver is unavailable for these inputs.",
  invalid_named_preset: "The recipe-owned named preset is invalid.",
  unknown_preset_key: "The named preset is not declared by this Shape Contract.",
  unsupported_preset_capability: "This Shape Contract version does not support named presets.",
  incompatible_preset_surface: "The named preset is not compatible with this surface.",
  incompatible_preset_scope: "The named preset is not compatible with this scope.",
  ineligible_preset_status: "The named preset is not eligible for this operation.",
  incomplete_preset_accounting: "The named preset does not account for every theme-eligible property.",
  duplicate_preset_coordinate: "The named preset declares a duplicate property coordinate.",
  invalid_responsive_applicability: "The responsive applicability declaration is invalid.",
  unsupported_responsive_capability: "This Shape Contract version does not support responsive applicability.",
  property_not_applicable_in_class: "The presentation property does not apply to this presentation class.",
});

function publicScope(scope) {
  if (!scope || typeof scope !== "object") return null;
  return Object.freeze({
    kind: typeof scope.kind === "string" ? scope.kind : null,
    surfaceKey: typeof scope.surfaceKey === "string" ? scope.surfaceKey : null,
    groupKind: typeof scope.groupKind === "string" ? scope.groupKind : null,
    entityKind: typeof scope.entityKind === "string" ? scope.entityKind : null,
  });
}

export function createPresentationDiagnostic(
  code,
  { severity = "error", path = null, surfaceKey = null, propertyKey = null, scope = null } = {},
) {
  const stableCode = Object.values(PRESENTATION_DIAGNOSTIC_CODES).includes(code)
    ? code
    : PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT;
  return Object.freeze({
    code: stableCode,
    severity: severity === "warning" || severity === "info" ? severity : "error",
    message: SAFE_MESSAGES[stableCode],
    path: typeof path === "string" ? path : null,
    surfaceKey: typeof surfaceKey === "string" ? surfaceKey : null,
    propertyKey: typeof propertyKey === "string" ? propertyKey : null,
    scope: scope && typeof scope === "object" ? scope : null,
  });
}

export class PresentationFoundationError extends Error {
  constructor(code, { path = null, diagnostics = null, cause = null } = {}) {
    const diagnostic = createPresentationDiagnostic(code, { path });
    super(diagnostic.message);
    this.name = "PresentationFoundationError";
    this.code = diagnostic.code;
    this.path = diagnostic.path;
    this.diagnostics = Object.freeze(
      Array.isArray(diagnostics) && diagnostics.length
        ? diagnostics.map((entry) => Object.freeze({ ...entry }))
        : [diagnostic],
    );
    if (cause) this.cause = cause;
  }

  // Safe for a future public boundary: no stack, input body, module path,
  // database identity, or arbitrary internal error text.
  toPublic() {
    return {
      code: this.code,
      message: SAFE_MESSAGES[this.code] || SAFE_MESSAGES.invalid_contract,
      diagnostics: this.diagnostics.map((diagnostic) => ({
        code: diagnostic.code,
        severity: diagnostic.severity,
        message: SAFE_MESSAGES[diagnostic.code] || SAFE_MESSAGES.invalid_contract,
        path: diagnostic.path,
        surfaceKey: diagnostic.surfaceKey,
        propertyKey: diagnostic.propertyKey,
        scope: publicScope(diagnostic.scope),
      })),
    };
  }
}

export function failPresentation(code, options) {
  throw new PresentationFoundationError(code, options);
}
