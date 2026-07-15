// =====================================================================
// Variant Layer — Config Core — Node service (Phase 2)
// =====================================================================
//
// The backend orchestration around the Config Core RPCs. Responsibilities
// (blueprint §11): derive actor identity from the AUTHENTICATED server context
// (never the client); resolve owner-only authorization from current repo truth;
// L0-validate; normalize touched paths; canonicalize + compute config_hash;
// compute the idempotency fingerprint; classify mutation/side-effect; apply the
// Node primary rate limit; produce HONEST, bounded impact scaffolding; call the
// RPCs; translate typed DB errors into stable API errors. It NEVER trusts
// client-supplied actor_id / owner status / before_config / hashes / authority,
// and it NEVER writes Config Core tables directly.
//
// The Phase 3 resolver is NOT implemented here. Impact scaffolding is honest:
// it describes touched paths / classes / expected revision / whether a
// confirmation would eventually be required — it does NOT claim to know layout
// movement, contract compatibility, permission preservation, or active clamps
// (those systems do not exist yet).
//
// Deps are injectable so the service's own logic is unit-tested with a fake
// model; the RPC↔SQL end-to-end path is proven separately on ephemeral PG.

import { configHash } from "./canonicalJson.js";
import {
  validateConfigL0,
  validateMutationClass,
  validateSideEffectClass,
  normalizeTouchedPaths,
  validatePatchTouchedPaths,
  validateEventDescriptors,
  ConfigCoreValidationError,
} from "./configCoreSchema.js";
import { computeIdempotencyFingerprint } from "./configCoreFingerprint.js";
import { ConfigCoreError, mapDbErrorToConfigCore } from "./configCoreErrors.js";
import { configCoreModel } from "./configCoreModel.js";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import { resolveEffectiveConfig, ResolverError } from "./resolverV1.js";

// Node primary rate-limit windows (the DB backstop sits behind these).
const RATE = Object.freeze({
  perVerseWindowSec: 60,
  perVerseLimitInstant: 120,
  perVerseLimitDefault: 40,
  perActorWindowSec: 60,
  perActorLimit: 240,
});

function asConfigCoreError(err) {
  if (err instanceof ConfigCoreError) return err;
  if (err instanceof ConfigCoreValidationError) {
    return new ConfigCoreError(err.code, err.message, { detail: err.detail });
  }
  if (err instanceof ResolverError) {
    // L1 / effective resolution failures surface as typed Config Core errors.
    const code =
      err.code === "resolver_unsupported_value"
        ? "effective_hash_invalid"
        : err.code === "missing_relationship_contract" ||
          err.code === "unknown_relationship_contract" ||
          err.code === "relationship_contract_not_active" ||
          err.code === "invalid_relationship_contract"
        ? "invalid_config"
        : "invalid_config";
    return new ConfigCoreError(code, err.message, { detail: err.detail });
  }
  const mapped = mapDbErrorToConfigCore(err);
  if (mapped) return mapped;
  return null; // unrecognized — caller logs + 500s
}

// Resolve the effective config for a candidate canonical config and return its
// effective_hash. Server-derived (never client-supplied); throws ResolverError
// on L1 failure, mapped to a typed Config Core error by asConfigCoreError.
function deriveEffectiveHash(config) {
  return resolveEffectiveConfig({ config }).effectiveHash;
}

/**
 * Honest Phase-2 impact scaffolding. Describes only what is actually known.
 */
export function buildImpactScaffold({ mutationClass, sideEffectClass, touchedPaths, expectedRevision }) {
  return {
    layer: "L0",
    mutationClass,
    sideEffectClass,
    touchedPaths,
    expectedRevision: expectedRevision ?? null,
    confirmationWouldBeRequired: ["transactional", "migration", "approval_required"].includes(mutationClass),
    // Explicitly NOT evaluated in Phase 2 (no resolver / registries yet):
    resolverEvaluated: false,
    note:
      "Phase 2 impact scaffolding is structural only. Layout movement, contract " +
      "compatibility, permission preservation, and active clamps are NOT evaluated " +
      "(the resolver and registries land in Phase 3+).",
  };
}

export function makeConfigCoreService(deps = {}) {
  const model = deps.model || configCoreModel;
  const rateLimit = deps.rateLimit || rateLimitKeyed;

  // Owner-only authorization from current repository truth. Phase 2 is
  // hard-coded owner-only; no delegation of any kind (D-014 / §7.3).
  async function requireOwner(verseId, actorUserId) {
    const own = await model.readVerseOwnership(verseId);
    if (!own.exists) throw new ConfigCoreError("not_found");
    if (own.isPredefined) throw new ConfigCoreError("predefined_not_allowed");
    if (actorUserId == null || Number(own.ownerUserId) !== Number(actorUserId)) {
      // Non-owner (member/moderator/administrator/anon/unrelated) — denied.
      throw new ConfigCoreError("forbidden", "Only the Verse owner may change configuration.", { httpStatus: 403 });
    }
    return own;
  }

  async function enforceRateLimits({ verseId, actorUserId, mutationClass }) {
    const perVerseLimit = mutationClass === "instant" ? RATE.perVerseLimitInstant : RATE.perVerseLimitDefault;
    const v = await rateLimit({ key: `cfgcore:v:${verseId}`, windowSec: RATE.perVerseWindowSec, limit: perVerseLimit });
    if (!v.allowed) throw new ConfigCoreError("rate_limited");
    const a = await rateLimit({ key: `cfgcore:a:${actorUserId}`, windowSec: RATE.perActorWindowSec, limit: RATE.perActorLimit });
    if (!a.allowed) throw new ConfigCoreError("rate_limited");
  }

  /**
   * Apply a configuration mutation. actorUserId comes from the authenticated
   * server context (req.user.id) — never the request body.
   */
  async function applyMutation(input) {
    const {
      verseId,
      actorUserId,
      expectedRevision,
      mutationClass,
      sideEffectClass = "none",
      patch = {},
      afterConfig,
      touchedPaths = [],
      idempotencyKey,
      rollbackOf = null,
      events = [],
      compiledPayload = null,
      payloadVersion = null,
    } = input;

    try {
      validateMutationClass(mutationClass);
      validateSideEffectClass(sideEffectClass);
      if (!Number.isInteger(expectedRevision) || expectedRevision < 1) {
        throw new ConfigCoreValidationError("stale_revision", "expectedRevision must be a positive integer");
      }
      validateConfigL0(afterConfig);
      const normTouched = normalizeTouchedPaths(touchedPaths);
      validatePatchTouchedPaths(patch, normTouched);
      const normEvents = validateEventDescriptors(events);

      await requireOwner(verseId, actorUserId);

      const afterConfigHash = configHash(afterConfig);
      // Resolver-derived effective hash (server-only; participates in fingerprint).
      const effectiveHash = deriveEffectiveHash(afterConfig);
      const idempotencyFingerprint = computeIdempotencyFingerprint({
        verseId, actorType: "owner", actorId: actorUserId, mutationClass,
        patch, afterConfigHash, afterEffectiveHash: effectiveHash, touchedPaths: normTouched,
        sideEffectClass, rollbackOf, events: normEvents,
      });
      const impact = buildImpactScaffold({ mutationClass, sideEffectClass, touchedPaths: normTouched, expectedRevision });

      await enforceRateLimits({ verseId, actorUserId, mutationClass });

      const row = await model.rpcApplyMutation({
        verseId, expectedRevision, actorType: "owner", actorId: actorUserId,
        mutationClass, patch, afterConfig, afterConfigHash, effectiveHash, touchedPaths: normTouched,
        impact, sideEffectClass, idempotencyKey, idempotencyFingerprint, rollbackOf,
        events: normEvents, compiledPayload, payloadVersion,
      });
      return { revision: Number(row.revision), replayed: row.replayed === true, impact, effectiveHash };
    } catch (err) {
      const mapped = asConfigCoreError(err);
      if (mapped) throw mapped;
      throw err;
    }
  }

  /**
   * Rollback to a target revision — a NEW forward revision. The restored config
   * is server-derived in the DB from the target revision; Node only supplies the
   * target + intent. The fingerprint is deterministic from the request (no DB
   * read needed) so retries replay.
   */
  async function applyRollback(input) {
    const {
      verseId, actorUserId, expectedRevision, targetRevision,
      sideEffectClass = "none", idempotencyKey, events = [],
    } = input;
    try {
      validateSideEffectClass(sideEffectClass);
      if (!Number.isInteger(expectedRevision) || expectedRevision < 1) {
        throw new ConfigCoreValidationError("stale_revision", "expectedRevision must be a positive integer");
      }
      if (!Number.isInteger(targetRevision) || targetRevision < 1) {
        throw new ConfigCoreValidationError("invalid_rollback_target", "targetRevision must be a positive integer");
      }
      const normEvents = validateEventDescriptors(events);

      await requireOwner(verseId, actorUserId);

      const idempotencyFingerprint = computeIdempotencyFingerprint({
        verseId, actorType: "owner", actorId: actorUserId, mutationClass: "transactional",
        patch: { rollbackTo: targetRevision }, afterConfigHash: `rollback:${targetRevision}`,
        afterEffectiveHash: `rollback:${targetRevision}`,
        touchedPaths: [""], sideEffectClass, rollbackOf: targetRevision, events: normEvents,
      });
      const impact = buildImpactScaffold({ mutationClass: "transactional", sideEffectClass, touchedPaths: [""], expectedRevision });

      await enforceRateLimits({ verseId, actorUserId, mutationClass: "transactional" });

      const row = await model.rpcApplyRollback({
        verseId, expectedRevision, actorType: "owner", actorId: actorUserId,
        targetRevision, sideEffectClass, idempotencyKey, impact, idempotencyFingerprint,
        events: normEvents,
      });
      return { revision: Number(row.revision), replayed: row.replayed === true, impact };
    } catch (err) {
      const mapped = asConfigCoreError(err);
      if (mapped) throw mapped;
      throw err;
    }
  }

  /**
   * Atomic revision-1 initialization (dormant Phase 2 primitive — used by
   * fixtures/ID-first plumbing only; not wired to live creation). The verse
   * UUID/identity must already exist; predefined verses are rejected in the DB.
   */
  async function initializeConfig(input) {
    const {
      verseId, actorUserId, actorType = "system", config, idempotencyKey, events = [],
      expectedBuilderConfig = null, compiledPayload = null, payloadVersion = null,
      provenance = null,
    } = input;
    try {
      validateConfigL0(config);
      const normEvents = validateEventDescriptors(events);
      // Owner/predefined resolution is also enforced in the DB; we surface a
      // clean typed error early when actor identity is available. System
      // migration (actorType='system') may init without an owner actor id.
      if (actorType !== "system") {
        await requireOwner(verseId, actorUserId);
      }
      const cfgHash = configHash(config);
      // Resolve the candidate BEFORE commit (brief §7.5): a config that fails L1
      // never reaches the DB. effective_hash is server-derived.
      const effectiveHash = deriveEffectiveHash(config);
      const idempotencyFingerprint = computeIdempotencyFingerprint({
        verseId, actorType, actorId: actorUserId ?? null, mutationClass: "migration",
        patch: config, afterConfigHash: cfgHash, afterEffectiveHash: effectiveHash,
        touchedPaths: [""], sideEffectClass: "none", rollbackOf: null, events: normEvents,
      });
      const impact = buildImpactScaffold({ mutationClass: "migration", sideEffectClass: "none", touchedPaths: [""], expectedRevision: 0 });
      // Provenance is the DRIFT BASELINE (brief §20.3): legacy source hash +
      // translator/parity versions, recorded on revision 1 so the drift job can
      // compare the current legacy source against the frozen cutover baseline.
      if (provenance) impact.provenance = provenance;

      const row = await model.rpcApplyInit({
        verseId, actorType, actorId: actorUserId ?? null, config, configHash: cfgHash,
        effectiveHash, impact, idempotencyKey, idempotencyFingerprint, events: normEvents,
        expectedBuilderConfig, compiledPayload, payloadVersion,
      });
      return { revision: Number(row.revision), replayed: row.replayed === true, impact, effectiveHash };
    } catch (err) {
      const mapped = asConfigCoreError(err);
      if (mapped) throw mapped;
      throw err;
    }
  }

  /**
   * Phase 3 RECOVERY — audited SYSTEM projection repair (D-026). Re-stamps the
   * VALIDATED runtime projection for an already-canonical Verse as a
   * no-intent-change `migration` revision (actor 'system', not owner-gated). The
   * canonical config is passed UNCHANGED so its config_hash is preserved (the DB
   * recomputes + verifies it, VL015); only the compiled projection is corrected
   * and a fresh effective hash is derived, both committed atomically with a new
   * monotonic revision. It NEVER touches builder_config. The compiledPayload MUST
   * already be a validated persisted projection (compilePersistedProjection).
   */
  async function applySystemProjectionRepair(input) {
    const {
      verseId, expectedRevision, config, compiledPayload, payloadVersion = null,
      idempotencyKey, impact: extraImpact = {}, events = [],
    } = input;
    try {
      validateConfigL0(config);
      const normEvents = validateEventDescriptors(events);
      if (!Number.isInteger(expectedRevision) || expectedRevision < 1) {
        throw new ConfigCoreValidationError("stale_revision", "expectedRevision must be a positive integer");
      }
      if (!compiledPayload || typeof compiledPayload !== "object" || Array.isArray(compiledPayload)) {
        throw new ConfigCoreError("invalid_config", "projection repair requires a validated compiled payload");
      }
      const afterConfigHash = configHash(config);
      const effectiveHash = deriveEffectiveHash(config);
      const idempotencyFingerprint = computeIdempotencyFingerprint({
        verseId, actorType: "system", actorId: null, mutationClass: "migration",
        patch: {}, afterConfigHash, afterEffectiveHash: effectiveHash,
        touchedPaths: [""], sideEffectClass: "none", rollbackOf: null, events: normEvents,
      });
      const impact = {
        ...buildImpactScaffold({ mutationClass: "migration", sideEffectClass: "none", touchedPaths: [""], expectedRevision }),
        ...extraImpact,
      };
      const row = await model.rpcApplyMutation({
        verseId, expectedRevision, actorType: "system", actorId: null,
        mutationClass: "migration", patch: {}, afterConfig: config, afterConfigHash, effectiveHash,
        touchedPaths: [""], impact, sideEffectClass: "none",
        idempotencyKey, idempotencyFingerprint, rollbackOf: null,
        events: normEvents, compiledPayload, payloadVersion,
      });
      return { revision: Number(row.revision), replayed: row.replayed === true, effectiveHash, configHash: afterConfigHash };
    } catch (err) {
      const mapped = asConfigCoreError(err);
      if (mapped) throw mapped;
      throw err;
    }
  }

  return { applyMutation, applyRollback, initializeConfig, applySystemProjectionRepair, requireOwner, buildImpactScaffold };
}

// Production singleton (real model + real rate limiter).
export const configCoreService = makeConfigCoreService();
