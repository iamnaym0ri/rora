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
import { compilePersistedProjection, ProjectionError } from "./runtimeProjection.js";
import { canonicalToCompilerInput, TranslationError } from "./legacyTranslator.js";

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
  if (err instanceof ProjectionError) {
    // A rollback/mutation whose target intent cannot produce a valid runtime
    // projection under current rules must fail WITHOUT committing (D-024/D-026).
    return new ConfigCoreError("invalid_config", err.message, { detail: err.detail });
  }
  if (err instanceof TranslationError) {
    const code = err.code === "identity_conflict" ? "invalid_recipe_identity" : "invalid_config";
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
  // Injectable so the D-024 rollback orchestration is unit-testable offline
  // without the heavy template compiler; production uses the validated boundary.
  const compileProjection = deps.compileProjection || compilePersistedProjection;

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
      // Gate E relational-twin (W-1): server-derived slug/visibility mirrored onto
      // `verses` atomically with the canonical mutation. Passed by the W-1 handler
      // ONLY when the owner patch changed a relational-twin control (slug/privacy);
      // null otherwise (the columns are left untouched).
      relationalSlug = null,
      relationalVisibility = null,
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
        relationalSlug, relationalVisibility,
      });
      return { revision: Number(row.revision), replayed: row.replayed === true, impact, effectiveHash };
    } catch (err) {
      const mapped = asConfigCoreError(err);
      if (mapped) throw mapped;
      throw err;
    }
  }

  /**
   * D-024 rollback — a NEW forward revision that restores historical configured
   * INTENT, not historical effective OUTPUT. The service loads the target
   * revision's configured state, re-validates it under CURRENT L0, resolves it
   * under CURRENT L1 (fresh effective hash), compiles a fresh validated runtime
   * projection with the real numeric Verse ID, computes fresh config/effective
   * hashes, and commits atomically via the rollback wrapper with `rollback_of`
   * set. The historical effective hash is preserved ONLY as audit metadata in
   * the impact. If the historical intent is invalid under current rules, the
   * rollback fails WITHOUT committing. Invalidation is emitted by the controller
   * after commit.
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

      // (1) authorize owner.
      await requireOwner(verseId, actorUserId);

      // (2) load the target revision's configured INTENT.
      const target = await model.readVerseConfigRevision(verseId, targetRevision);
      if (!target || !target.after_config) {
        throw new ConfigCoreError("invalid_rollback_target");
      }
      const targetConfig = target.after_config;

      // (3) load current revision/authority for CAS.
      const current = await model.readVerseConfigFull(verseId);
      if (!current) throw new ConfigCoreError("not_found");
      if (current.config_authority !== "canonical") throw new ConfigCoreError("authority_violation");
      if (Number(current.config_revision) !== Number(expectedRevision)) {
        throw new ConfigCoreError("stale_revision");
      }

      // (4) re-validate historical intent under CURRENT L0.
      validateConfigL0(targetConfig);
      // (5) resolve under CURRENT L1 — fresh effective hash (never the historical one).
      const effectiveHash = deriveEffectiveHash(targetConfig);
      // (6) compile a fresh validated projection using the REAL numeric Verse ID.
      const builderState = await model.readVerseBuilderState(verseId);
      const templateKey = builderState && builderState.templateKey;
      const compilerInput = canonicalToCompilerInput(targetConfig);
      const compiledPayload = compileProjection({ templateKey, compilerInput, verseId });
      const nextPayloadVersion = ((builderState && builderState.payloadVersion) || 1) + 1;
      // (7) fresh config hash (equals the target's stored hash when intent is unchanged).
      const afterConfigHash = configHash(targetConfig);

      // (8) server-owned impact — historical effective hash is AUDIT-ONLY.
      const impact = {
        ...buildImpactScaffold({ mutationClass: "migration", sideEffectClass, touchedPaths: [""], expectedRevision }),
        rollbackOf: targetRevision,
        historicalEffectiveHash: target.after_effective_hash || null,
        reason: "d024_current_rule_rollback",
      };

      const idempotencyFingerprint = computeIdempotencyFingerprint({
        verseId, actorType: "owner", actorId: actorUserId, mutationClass: "migration",
        patch: { rollbackTo: targetRevision }, afterConfigHash, afterEffectiveHash: effectiveHash,
        touchedPaths: [""], sideEffectClass, rollbackOf: targetRevision, events: normEvents,
      });

      await enforceRateLimits({ verseId, actorUserId, mutationClass: "transactional" });

      // (9) commit via the rollback wrapper (verifies target fidelity, then
      //     delegates to the shared committer with the fresh projection).
      const row = await model.rpcApplyRollback({
        verseId, expectedRevision, actorType: "owner", actorId: actorUserId,
        targetRevision, afterConfig: targetConfig, afterConfigHash, effectiveHash,
        sideEffectClass, idempotencyKey, impact, idempotencyFingerprint,
        events: normEvents, compiledPayload, payloadVersion: nextPayloadVersion,
      });
      return {
        revision: Number(row.revision), replayed: row.replayed === true,
        impact, effectiveHash, configHash: afterConfigHash,
      };
    } catch (err) {
      const mapped = asConfigCoreError(err);
      if (mapped) throw mapped;
      throw err;
    }
  }

  /**
   * Gate H (D-029) — ATOMIC W-3 recipe migration. Commits the canonical
   * migration revision (identity change), the freshly compiled real-ID
   * projection, and the config event, AND archives the previous recipe instance
   * + activates the target recipe instance — all in one SECURITY DEFINER
   * transaction. If ANY step fails, the previous canonical configuration AND the
   * previous active recipe instance remain fully authoritative (nothing commits).
   *
   * The caller (W-3 handler) has already: authorized the owner (also re-checked
   * here), validated the target recipe identity, built the target canonical
   * config via the translator, resolved+compiled the target projection with the
   * real numeric Verse ID (via compilePersistedProjection), and built the target
   * instance's server-owned fields. This method derives the hashes/effective/
   * fingerprint/impact and calls the atomic wrapper. Invalidation is emitted by
   * the handler after commit.
   */
  async function applyRecipeMigration(input) {
    const {
      verseId,
      actorUserId,
      expectedRevision,
      afterConfig,
      patch = {},
      touchedPaths = [""],
      // Recipe migration is an identity change → migration class; the identity
      // move is "compensable" (the old instance is archived, not destroyed).
      sideEffectClass = "compensable",
      idempotencyKey,
      events = [],
      compiledPayload = null,
      payloadVersion = null,
      // Server-owned target recipe-instance fields (archetype/recipe/variant/mode/
      // starter keys + recipe_version/catalog_version/compiled_recipe_hash/
      // created_by/source_builder_config/compiled_recipe_snapshot/design_profile/
      // runtime_flags). Archived+activated atomically with the config commit.
      recipeInstance,
    } = input;

    try {
      validateSideEffectClass(sideEffectClass);
      if (!Number.isInteger(expectedRevision) || expectedRevision < 1) {
        throw new ConfigCoreValidationError("stale_revision", "expectedRevision must be a positive integer");
      }
      validateConfigL0(afterConfig);
      const normTouched = normalizeTouchedPaths(touchedPaths);
      validatePatchTouchedPaths(patch, normTouched);
      const normEvents = validateEventDescriptors(events);
      // Fail closed BEFORE any DB call if the target identity is missing — the
      // wrapper would otherwise trip the recipe_key CHECK and roll back anyway,
      // but a typed 400 is clearer than a generic 500.
      if (!recipeInstance || typeof recipeInstance !== "object" || Array.isArray(recipeInstance)
          || !recipeInstance.recipe_key || !recipeInstance.archetype_key) {
        throw new ConfigCoreError("invalid_recipe_identity", "recipe migration requires a valid target recipe instance");
      }

      await requireOwner(verseId, actorUserId);

      const afterConfigHash = configHash(afterConfig);
      const effectiveHash = deriveEffectiveHash(afterConfig);
      const idempotencyFingerprint = computeIdempotencyFingerprint({
        verseId, actorType: "owner", actorId: actorUserId, mutationClass: "migration",
        patch, afterConfigHash, afterEffectiveHash: effectiveHash, touchedPaths: normTouched,
        sideEffectClass, rollbackOf: null, events: normEvents,
      });
      const impact = buildImpactScaffold({ mutationClass: "migration", sideEffectClass, touchedPaths: normTouched, expectedRevision });

      await enforceRateLimits({ verseId, actorUserId, mutationClass: "migration" });

      const row = await model.rpcApplyRecipeMigration({
        verseId, expectedRevision, actorType: "owner", actorId: actorUserId,
        patch, afterConfig, afterConfigHash, effectiveHash, touchedPaths: normTouched,
        impact, sideEffectClass, idempotencyKey, idempotencyFingerprint,
        events: normEvents, compiledPayload, payloadVersion, recipeInstance,
      });
      return {
        revision: Number(row.revision),
        replayed: row.replayed === true,
        impact,
        effectiveHash,
        recipeInstanceId: row.recipe_instance_id || null,
        archivedInstanceId: row.archived_instance_id || null,
      };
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

  return { applyMutation, applyRollback, applyRecipeMigration, initializeConfig, applySystemProjectionRepair, requireOwner, buildImpactScaffold };
}

// Production singleton (real model + real rate limiter).
export const configCoreService = makeConfigCoreService();
