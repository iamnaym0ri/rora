// =====================================================================
// Variant Layer — Config Core — Authority fallback OPERATOR service (D-032, §17)
// =====================================================================
//
// The operator tool that performs a controlled authority-lane transition
// (D-032). It is NOT a public route — it is invoked by the operator/certification
// tooling authenticated as the operator (like the projection-repair tooling). It
// exposes the five required operations:
//
//   plan()            — read-only: classify + derive + evaluate; refuse per §17;
//   dryRun()          — plan + assert the derived projection compiles; WRITE NOTHING;
//   apply({confirm})  — EXPLICIT confirmation required; atomic canonical->legacy flip
//                       through the SECURITY DEFINER wrapper; refuses without confirm;
//   verify()          — post-transition: exactly one authority, valid projection,
//                       revision history preserved, audit event present;
//   returnToCanonical({confirm}) — the tested reverse transition (legacy->canonical).
//
// Production execution is limited to the isolated private test Verse during Phase 3
// certification (Gate P). Live canonical Verses receive plan()/dryRun() ONLY — the
// caller enforces that; apply()/returnToCanonical() still require explicit confirm.
//
// The decision logic lives in the PURE core (configAuthorityFallback.js); this
// service only wires the model + the shared VALIDATED projection boundary (D-026).

import {
  evaluateFallbackPlan,
  evaluateReturnPlan,
  AUTHORITY,
  FALLBACK_REFUSAL,
} from "./configAuthorityFallback.js";
import {
  canonicalToCompilerInput,
  translateLegacyToCanonical,
} from "./legacyTranslator.js";
import { compilePersistedProjection, classifyStoredProjection } from "./runtimeProjection.js";
import { configHash } from "./canonicalJson.js";
import { semanticDiffPaths } from "./shadowParity.js";

export class AuthorityFallbackError extends Error {
  constructor(code, message, detail) {
    super(message || code);
    this.name = "AuthorityFallbackError";
    this.code = code;
    this.detail = detail || null;
  }
}

export function makeConfigAuthorityFallbackService({
  model,
  compileProjection = compilePersistedProjection,
} = {}) {
  if (!model) throw new Error("makeConfigAuthorityFallbackService requires a model");

  // Read the row's classification (protected-lane + authority + revision).
  async function classify(verseId) {
    const ownership = await model.readVerseOwnership(verseId);
    if (!ownership || ownership.exists !== true) {
      return { exists: false };
    }
    const builder = await model.readVerseBuilderState(verseId);
    const cfg = await model.readVerseConfigFull(verseId);
    return {
      exists: true,
      isPredefined: ownership.isPredefined === true,
      pinnedLegacy: builder?.pinnedLegacy === true,
      authority: cfg ? cfg.config_authority : null,
      configRevision: cfg ? Number(cfg.config_revision) : null,
      compiledConfigRevision: cfg && cfg.compiled_config_revision != null ? Number(cfg.compiled_config_revision) : null,
      hasEffectiveHash: !!(cfg && cfg.effective_hash),
      config: cfg ? cfg.config : null,
      recipeInstance: builder?.recipeInstance || null,
      templateKey: builder?.templateKey || null,
      storedCompiledPayload: builder?.storedCompiledPayload || null,
      payloadVersion: builder?.payloadVersion || 1,
    };
  }

  // Derive the legacy representation of the CURRENT canonical config + compile the
  // legacy runtime projection for a specific verseId. Returns the booleans the pure
  // core needs (representable / matchesBaseline / projectionValid).
  function deriveForVerse(cls, verseId) {
    const compilerInput = canonicalToCompilerInput(cls.config);
    let representable = false;
    try {
      const roundTrip = translateLegacyToCanonical({ builderConfig: compilerInput, recipeInstance: cls.recipeInstance }).config;
      representable = configHash(roundTrip) === configHash(cls.config);
    } catch { representable = false; }
    let projection = null, projectionValid = false, projectionId = null;
    try {
      projection = compileProjection({ templateKey: cls.templateKey, compilerInput, verseId });
      const c = classifyStoredProjection(projection, verseId);
      projectionValid = c.valid;
      projectionId = projection && projection.id != null ? projection.id : null;
    } catch { projectionValid = false; }
    // matchesBaseline: the derived legacy projection equals the CURRENT stored
    // canonical projection (served state does not change across the fallback).
    // Compare with the float-tolerant, volatile-excluding structural diff used by
    // the D-025 three-way parity (semanticDiffPaths) — NOT configHash. Compiled
    // runtime projections legitimately carry non-integer numbers (e.g. manifest
    // policy weights like /manifest/behaviors/*/policy/mediaWeight); configHash is
    // the integer-only CONFIG hash and THROWS on those, which would (via the catch)
    // force a spurious matchesBaseline=false on every real recipe verse.
    let matchesBaseline = false;
    try {
      matchesBaseline = !!cls.storedCompiledPayload && !!projection &&
        semanticDiffPaths(projection, cls.storedCompiledPayload).length === 0;
    } catch { matchesBaseline = false; }
    return { compilerInput, representable, matchesBaseline, projection, projectionValid, projectionId };
  }

  async function plan({ verseId }) {
    const cls = await classify(verseId);
    if (!cls.exists) {
      return { operation: "plan", allowed: false, reason: FALLBACK_REFUSAL.NOT_FOUND };
    }
    // Only derive the legacy representation when the row is a canonical candidate;
    // for a legacy row we still surface a truthful refusal from the core.
    let derived = { representable: false, matchesBaseline: false, projection: null, projectionValid: false, projectionId: null, compilerInput: null };
    if (cls.authority === AUTHORITY.CANONICAL && cls.config) {
      derived = deriveForVerse(cls, verseId);
    }
    const decision = evaluateFallbackPlan({
      classification: cls,
      legacyRepresentation: {
        representable: derived.representable,
        matchesBaseline: derived.matchesBaseline,
        builderConfig: derived.compilerInput,
      },
      projectionValid: derived.projectionValid,
      projectionId: derived.projectionId,
      verseId: Number(verseId),
      auditSupported: true, // the wrapper always appends an audit event
    });
    return {
      operation: "plan",
      ...decision,
      evidence: {
        authority: cls.authority,
        configRevision: cls.configRevision,
        projectionValid: derived.projectionValid,
        representable: derived.representable,
        matchesBaseline: derived.matchesBaseline,
      },
    };
  }

  async function dryRun({ verseId }) {
    const p = await plan({ verseId });
    // A dry-run additionally asserts the derived projection actually compiled
    // (plan already validated it). It writes NOTHING.
    return { ...p, operation: "dryRun", dryRun: true };
  }

  async function apply({ verseId, actorUserId, confirm, idempotencyKey }) {
    if (confirm !== true) {
      throw new AuthorityFallbackError("confirmation_required", "apply requires explicit confirm:true");
    }
    const cls = await classify(verseId);
    if (!cls.exists) throw new AuthorityFallbackError(FALLBACK_REFUSAL.NOT_FOUND);
    const derived = cls.authority === AUTHORITY.CANONICAL && cls.config ? deriveForVerse(cls, verseId) : { representable: false, matchesBaseline: false, projectionValid: false, projectionId: null, compilerInput: null, projection: null };
    const decision = evaluateFallbackPlan({
      classification: cls,
      legacyRepresentation: { representable: derived.representable, matchesBaseline: derived.matchesBaseline, builderConfig: derived.compilerInput },
      projectionValid: derived.projectionValid,
      projectionId: derived.projectionId,
      verseId: Number(verseId),
      auditSupported: true,
    });
    if (!decision.allowed) {
      throw new AuthorityFallbackError(decision.reason, `authority fallback refused: ${decision.reason}`, decision.detail);
    }
    const result = await model.rpcAuthorityFallback({
      verseId: Number(verseId),
      expectedRevision: cls.configRevision,
      actorId: actorUserId ?? null,
      builderConfig: derived.compilerInput,
      compiledPayload: derived.projection,
      payloadVersion: (cls.payloadVersion || 1) + 1,
      idempotencyKey: idempotencyKey ?? null,
      audit: { reason: "phase3_authority_fallback", fromAuthority: AUTHORITY.CANONICAL, toAuthority: AUTHORITY.LEGACY },
    });
    return { operation: "apply", applied: true, direction: decision.plan.direction, result };
  }

  async function returnToCanonical({ verseId, actorUserId, confirm, idempotencyKey }) {
    if (confirm !== true) {
      throw new AuthorityFallbackError("confirmation_required", "returnToCanonical requires explicit confirm:true");
    }
    const cls = await classify(verseId);
    if (!cls.exists) throw new AuthorityFallbackError(FALLBACK_REFUSAL.NOT_FOUND);
    // Recompile the canonical projection to re-stamp on return.
    let projection = null, projectionValid = false, projectionId = null;
    if (cls.authority === AUTHORITY.LEGACY && cls.config) {
      try {
        projection = compileProjection({ templateKey: cls.templateKey, compilerInput: canonicalToCompilerInput(cls.config), verseId });
        const c = classifyStoredProjection(projection, verseId);
        projectionValid = c.valid;
        projectionId = projection && projection.id != null ? projection.id : null;
      } catch { projectionValid = false; }
    }
    const decision = evaluateReturnPlan({
      classification: cls,
      projectionValid,
      projectionId,
      verseId: Number(verseId),
      auditSupported: true,
    });
    if (!decision.allowed) {
      throw new AuthorityFallbackError(decision.reason, `return to canonical refused: ${decision.reason}`, decision.detail);
    }
    const result = await model.rpcReturnToCanonical({
      verseId: Number(verseId),
      expectedRevision: cls.configRevision,
      actorId: actorUserId ?? null,
      compiledPayload: projection,
      payloadVersion: (cls.payloadVersion || 1) + 1,
      idempotencyKey: idempotencyKey ?? null,
      audit: { reason: "phase3_authority_return", fromAuthority: AUTHORITY.LEGACY, toAuthority: AUTHORITY.CANONICAL },
    });
    return { operation: "returnToCanonical", applied: true, direction: decision.plan.direction, result };
  }

  // Post-transition verification (§17): exactly one authority lane, valid stored
  // projection, preserved revision history, and an audit event present.
  async function verify({ verseId, expectedAuthority, minRevisionCount, auditEventType } = {}) {
    const cls = await classify(verseId);
    if (!cls.exists) return { operation: "verify", ok: false, reason: FALLBACK_REFUSAL.NOT_FOUND };
    const revisionCount = await model.countVerseConfigRevisions(verseId);
    const auditEvent = await model.readLatestVerseEvent(verseId, auditEventType || null);
    const storedCls = classifyStoredProjection(cls.storedCompiledPayload, verseId);
    const checks = {
      authorityMatches: expectedAuthority ? cls.authority === expectedAuthority : true,
      singleWritableLane: cls.authority === AUTHORITY.CANONICAL || cls.authority === AUTHORITY.LEGACY,
      projectionValid: storedCls.valid,
      historyPreserved: minRevisionCount == null ? true : revisionCount >= minRevisionCount,
      auditEventPresent: auditEventType ? !!auditEvent : true,
    };
    const ok = Object.values(checks).every(Boolean);
    return { operation: "verify", ok, checks, authority: cls.authority, revisionCount };
  }

  return { plan, dryRun, apply, verify, returnToCanonical, classify };
}
