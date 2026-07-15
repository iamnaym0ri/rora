// =====================================================================
// Variant Layer — Config Core — Authority fallback decision core (D-032, Gate L §17)
// =====================================================================
//
// D-032: disabling authority-aware writers is NOT an authority fallback. A real
// fallback is a controlled STATE TRANSITION of exactly ONE authority lane, with a
// tested return-to-canonical path. This module is the PURE decision core the
// operator tool consults before it plans / dry-runs / applies a transition. It is
// DB-free, auth-free, and clock-free so every refusal path is unit-testable.
//
// The freeze is dynamic: the DB trigger (VL018) blocks builder_config writes iff a
// canonical verse_configs row exists. So the transition is fundamentally a flip of
// `verse_configs.config_authority` — canonical -> legacy makes builder_config
// writable again and stops canonical being read as authority; legacy -> canonical
// re-freezes builder_config. Because authority is a single column, exactly one
// lane is ever writable — there is never a dual-writable interval. This core still
// REFUSES any proposed transition that is not a clean single-lane move (§17).
//
// Refusals (§17): predefined; PINNED_LEGACY as a canonical target; baseline
// mismatch; unresolved canonical edits; invalid projection; dual-writable
// transition; missing audit/event support.

export const AUTHORITY = Object.freeze({ CANONICAL: "canonical", LEGACY: "legacy" });

export const FALLBACK_DIRECTION = Object.freeze({
  TO_LEGACY: "canonical_to_legacy",     // the fallback
  TO_CANONICAL: "legacy_to_canonical",  // the return
});

export const FALLBACK_REFUSAL = Object.freeze({
  PREDEFINED: "predefined_refused",
  PINNED_LEGACY_TARGET: "pinned_legacy_refused",
  NOT_CANONICAL: "not_canonical",
  NOT_LEGACY: "not_legacy",
  ALREADY_IN_STATE: "already_in_state",
  BASELINE_MISMATCH: "baseline_mismatch",
  UNRESOLVED_CANONICAL_EDITS: "unresolved_canonical_edits",
  INVALID_PROJECTION: "invalid_projection",
  DUAL_WRITABLE: "dual_writable",
  MISSING_AUDIT: "missing_audit_support",
  NOT_FOUND: "not_found",
});

function refuse(reason, detail) {
  return { allowed: false, reason, detail: detail || null };
}

function positiveInt(n) {
  return Number.isInteger(n) && n > 0;
}

/**
 * Evaluate a canonical -> legacy fallback. PURE.
 *
 * @param {object} p
 * @param {object|null} p.classification  { exists, isPredefined, pinnedLegacy,
 *        authority, configRevision, compiledConfigRevision }
 * @param {object} p.legacyRepresentation { representable, matchesBaseline, builderConfig }
 *        - representable: the current canonical config CAN be expressed as a legacy
 *          builder_config (no canonical-only structured edits without a legacy twin);
 *        - matchesBaseline: that representation equals the recoverable cutover
 *          baseline (frozen legacy source) — i.e. B = C (D-025); a mismatch means
 *          the canonical state drifted from its recoverable baseline.
 * @param {boolean} p.projectionValid  the derived legacy runtime projection passed
 *        D-026 validation (real numeric id, previewMode=false, manifest/routes).
 * @param {(number|null)} p.projectionId  the derived projection's numeric id.
 * @param {number} p.verseId
 * @param {boolean} p.auditSupported  the transition can append an audit event.
 * @returns {{allowed:true, plan:object} | {allowed:false, reason:string, detail?:object}}
 */
export function evaluateFallbackPlan({
  classification,
  legacyRepresentation,
  projectionValid,
  projectionId,
  verseId,
  auditSupported,
} = {}) {
  if (!classification || classification.exists !== true) return refuse(FALLBACK_REFUSAL.NOT_FOUND);
  // Protected lanes first — never touch them.
  if (classification.isPredefined === true) return refuse(FALLBACK_REFUSAL.PREDEFINED);
  if (classification.pinnedLegacy === true) return refuse(FALLBACK_REFUSAL.PINNED_LEGACY_TARGET);
  // Only a canonical row can fall back to legacy.
  if (classification.authority !== AUTHORITY.CANONICAL) return refuse(FALLBACK_REFUSAL.NOT_CANONICAL);
  // The transition MUST be able to record an audit event (§17: missing audit refused).
  if (auditSupported !== true) return refuse(FALLBACK_REFUSAL.MISSING_AUDIT);
  // The current canonical state must be revision-consistent (projection stamp
  // matches the config) — an inconsistent row is not a recoverable baseline.
  if (classification.compiledConfigRevision != null &&
      Number(classification.compiledConfigRevision) !== Number(classification.configRevision)) {
    return refuse(FALLBACK_REFUSAL.BASELINE_MISMATCH, { reason: "stale_projection_stamp" });
  }
  const rep = legacyRepresentation || {};
  // Canonical edits that cannot be safely represented as legacy builder_config.
  if (rep.representable !== true) return refuse(FALLBACK_REFUSAL.UNRESOLVED_CANONICAL_EDITS);
  // The legacy representation must equal the recoverable baseline (B = C).
  if (rep.matchesBaseline !== true) return refuse(FALLBACK_REFUSAL.BASELINE_MISMATCH);
  // The derived legacy runtime projection must be valid + carry the real numeric id.
  if (projectionValid !== true || Number(projectionId) !== Number(verseId)) {
    return refuse(FALLBACK_REFUSAL.INVALID_PROJECTION);
  }
  // Clean single-lane transition (canonical -> legacy): builder_config becomes the
  // sole writable authority and the canonical row is no longer read as authority.
  return {
    allowed: true,
    plan: {
      direction: FALLBACK_DIRECTION.TO_LEGACY,
      fromAuthority: AUTHORITY.CANONICAL,
      toAuthority: AUTHORITY.LEGACY,
      verseId: Number(verseId),
      targetBuilderConfig: rep.builderConfig,
      projectionValid: true,
      preservesRevisionHistory: true, // append-only revisions are never deleted
      singleWritableLane: true,       // exactly one lane writable after the flip
      auditEvent: "config.authority_fallback",
    },
  };
}

/**
 * Evaluate a legacy -> canonical RETURN (the tested return-to-canonical path). The
 * row must currently be legacy (a prior fallback), have a preserved canonical
 * config + effective hash to restore, and a valid recompiled canonical projection.
 * PURE.
 *
 * @param {object} p
 * @param {object|null} p.classification  { exists, isPredefined, pinnedLegacy,
 *        authority, configRevision, hasEffectiveHash }
 * @param {boolean} p.projectionValid  recompiled canonical projection valid?
 * @param {(number|null)} p.projectionId
 * @param {number} p.verseId
 * @param {boolean} p.auditSupported
 */
export function evaluateReturnPlan({
  classification, projectionValid, projectionId, verseId, auditSupported,
} = {}) {
  if (!classification || classification.exists !== true) return refuse(FALLBACK_REFUSAL.NOT_FOUND);
  if (classification.isPredefined === true) return refuse(FALLBACK_REFUSAL.PREDEFINED);
  if (classification.pinnedLegacy === true) return refuse(FALLBACK_REFUSAL.PINNED_LEGACY_TARGET);
  // Only a legacy row (a prior fallback) may return to canonical.
  if (classification.authority !== AUTHORITY.LEGACY) return refuse(FALLBACK_REFUSAL.NOT_LEGACY);
  if (auditSupported !== true) return refuse(FALLBACK_REFUSAL.MISSING_AUDIT);
  // Re-freezing to canonical requires a preserved effective hash (DB CHECK:
  // config_authority='canonical' => effective_hash NOT NULL) and valid projection.
  if (classification.hasEffectiveHash !== true) return refuse(FALLBACK_REFUSAL.BASELINE_MISMATCH, { reason: "missing_effective_hash" });
  if (projectionValid !== true || Number(projectionId) !== Number(verseId)) {
    return refuse(FALLBACK_REFUSAL.INVALID_PROJECTION);
  }
  if (!positiveInt(Number(classification.configRevision))) return refuse(FALLBACK_REFUSAL.BASELINE_MISMATCH, { reason: "no_canonical_revision" });
  return {
    allowed: true,
    plan: {
      direction: FALLBACK_DIRECTION.TO_CANONICAL,
      fromAuthority: AUTHORITY.LEGACY,
      toAuthority: AUTHORITY.CANONICAL,
      verseId: Number(verseId),
      projectionValid: true,
      preservesRevisionHistory: true,
      singleWritableLane: true,
      auditEvent: "config.authority_return",
    },
  };
}
