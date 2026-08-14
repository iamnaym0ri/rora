// =====================================================================
// Variant Layer — Config Core — Typed errors (Phase 2)
// =====================================================================
//
// One stable set of typed error codes shared by the Node service and the SQL
// RPCs. The RPCs raise these as Postgres exceptions using a reserved SQLSTATE
// so the Node layer can map them back deterministically without string
// sniffing. Public error payloads carry ONLY { code, message } — never SQL
// internals or private configuration (brief §9).

// Custom SQLSTATE class 'VL' + two digits. Postgres allows user-defined
// SQLSTATEs; anything outside the standard classes is safe to reserve.
export const CONFIG_CORE_SQLSTATE = Object.freeze({
  stale_revision: "VL001",
  authority_violation: "VL002",
  idempotency_conflict: "VL003",
  invalid_config: "VL004",
  invalid_patch: "VL005",
  invalid_touched_paths: "VL006",
  invalid_mutation_class: "VL007",
  invalid_side_effect_class: "VL008",
  rate_limited: "VL009",
  not_found: "VL010",
  already_initialized: "VL011",
  predefined_not_allowed: "VL012",
  invalid_recipe_identity: "VL013",
  invalid_rollback_target: "VL014",
  hash_mismatch: "VL015",
  // Phase 3 additions
  effective_hash_invalid: "VL016",
  stale_legacy_source: "VL017",
  builder_config_frozen: "VL018",
  cursor_conflict: "VL019",
  // Gate E — W-1 relational-twin slug collision (verses.slug UNIQUE). Raised by
  // apply_verse_config_mutation when the mirrored slug is already taken; the
  // whole canonical mutation rolls back (no partial commit).
  slug_taken: "VL020",
});

// Reverse map SQLSTATE -> code
const SQLSTATE_TO_CODE = Object.freeze(
  Object.fromEntries(Object.entries(CONFIG_CORE_SQLSTATE).map(([code, state]) => [state, code]))
);

// Stable, non-leaky default messages for each typed code.
export const CONFIG_CORE_MESSAGES = Object.freeze({
  stale_revision: "The configuration was updated by someone else. Refresh and retry.",
  authority_violation: "This Verse is not under canonical configuration authority.",
  idempotency_conflict: "This idempotency key was already used for a different request.",
  invalid_config: "The configuration failed structural validation.",
  invalid_patch: "The configuration patch is invalid.",
  invalid_touched_paths: "The touched paths are invalid.",
  invalid_mutation_class: "The mutation class is not recognized.",
  invalid_side_effect_class: "The side-effect class is not recognized.",
  rate_limited: "Too many configuration changes. Please slow down.",
  not_found: "The Verse configuration was not found.",
  already_initialized: "This Verse already has a canonical configuration.",
  predefined_not_allowed: "Predefined Verses cannot be placed under canonical configuration.",
  invalid_recipe_identity: "A valid recipe identity is required to initialize configuration.",
  invalid_rollback_target: "The rollback target revision is invalid for this Verse.",
  hash_mismatch: "The configuration hash did not verify.",
  effective_hash_invalid: "The resolved effective hash is missing or malformed.",
  stale_legacy_source: "The legacy configuration changed during migration. Retry.",
  builder_config_frozen: "This Verse is under canonical configuration; its legacy config is frozen.",
  cursor_conflict: "The event consumer cursor could not be advanced (conflict or regression).",
  slug_taken: "That address is already taken. Choose a different slug.",
  // Node-level authorization code (owner-only enforcement; not a SQLSTATE).
  forbidden: "You are not permitted to change this Verse's configuration.",
  // Gate H (§13) — a canonical Verse whose authority-aware writers flag is OFF
  // must NOT fall back to a legacy builder_config write (which would trip VL018);
  // it returns this typed temporarily-unavailable response instead (not a SQLSTATE).
  authority_unavailable: "Configuration changes for this Verse are temporarily unavailable. Please try again shortly.",
  // Node-level D-023 owner-patch boundary codes (not SQLSTATEs).
  forbidden_owner_patch_key: "This change is not permitted: configuration authority, identity, projection, or hashes cannot be set directly.",
  unknown_owner_patch_key: "This change contains a control the server does not recognize.",
  // Gate J (§15) — safe Config Core owner routes. The owner routes accept ONLY
  // structured server-recognized operations + expectedRevision + a stable client
  // idempotency UUID + dry-run; a trusted full afterConfig / builderSurface /
  // builder_config / compiled payload / hash / resolver output / mutation-class /
  // impact is refused at the route envelope. (Node-level; not SQLSTATEs.)
  full_document_injection: "This request may not carry configuration documents, compiled projections, hashes, resolver output, or a mutation class. Send structured operations instead.",
  invalid_idempotency_key: "A stable idempotency key (UUID) is required for this operation.",
  invalid_operations: "The request must contain a non-empty list of structured operations.",
  // Gate K (§16 / D-030) — config invalidation is enabled but the server secret
  // is not securely configured, so the owner-only capability path FAILS CLOSED
  // (a public fallback salt is not permitted). Node-level; not a SQLSTATE.
  invalidation_unavailable: "Live configuration updates are temporarily unavailable.",
  recipe_creation_retired: "This recipe is no longer available for new Verses.",
});

export class ConfigCoreError extends Error {
  constructor(code, message, { httpStatus, detail } = {}) {
    super(message || CONFIG_CORE_MESSAGES[code] || code);
    this.name = "ConfigCoreError";
    this.code = code;
    this.httpStatus = httpStatus || DEFAULT_HTTP_STATUS[code] || 400;
    this.detail = detail || null;
  }

  // Safe public projection — never leaks SQL/internal detail.
  toPublic() {
    return { code: this.code, message: CONFIG_CORE_MESSAGES[this.code] || this.message };
  }
}

export const DEFAULT_HTTP_STATUS = Object.freeze({
  stale_revision: 409,
  authority_violation: 409,
  idempotency_conflict: 409,
  invalid_config: 400,
  invalid_patch: 400,
  invalid_touched_paths: 400,
  invalid_mutation_class: 400,
  invalid_side_effect_class: 400,
  rate_limited: 429,
  not_found: 404,
  already_initialized: 409,
  predefined_not_allowed: 403,
  invalid_recipe_identity: 400,
  invalid_rollback_target: 400,
  hash_mismatch: 400,
  effective_hash_invalid: 400,
  stale_legacy_source: 409,
  builder_config_frozen: 409,
  cursor_conflict: 409,
  slug_taken: 409,
  forbidden: 403,
  authority_unavailable: 503,
  forbidden_owner_patch_key: 400,
  unknown_owner_patch_key: 400,
  full_document_injection: 400,
  invalid_idempotency_key: 400,
  invalid_operations: 400,
  invalidation_unavailable: 503,
  recipe_creation_retired: 409,
});

/**
 * Map a raw error thrown by supabase.rpc()/pg into a ConfigCoreError.
 * Recognizes our reserved SQLSTATEs; anything else becomes a generic,
 * non-leaky 500-class error (the caller decides logging).
 * @param {*} err raw error (supabase error object OR pg error)
 * @returns {ConfigCoreError|null} typed error, or null if unrecognized.
 */
export function mapDbErrorToConfigCore(err) {
  if (!err) return null;
  // supabase-js surfaces the SQLSTATE in err.code; node-pg uses err.code too.
  const sqlstate = err.code || err.sqlState || (err.details && err.details.code);
  const mapped = sqlstate && SQLSTATE_TO_CODE[sqlstate];
  if (mapped) {
    return new ConfigCoreError(mapped);
  }
  return null;
}

export function isConfigCoreCode(code) {
  return Object.prototype.hasOwnProperty.call(CONFIG_CORE_SQLSTATE, code);
}
