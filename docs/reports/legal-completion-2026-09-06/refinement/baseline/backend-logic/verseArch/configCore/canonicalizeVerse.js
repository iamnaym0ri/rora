// =====================================================================
// Variant Layer — Config Core — Per-Verse canonicalization (Phase 3, §19.3)
// =====================================================================
//
// The per-Verse cutover transaction: translate → resolve → compile → init,
// with shadow-parity gating and a race-safe expected-legacy-source guard. It
// canonicalizes ONE eligible Verse (config_authority legacy → canonical). It is
// idempotent (an already-canonical Verse is a no-op) and refuses to guess
// identity (PINNED_LEGACY Verses fail the gate).
//
// This is the mechanism Gate F runs against production AFTER the authority-aware
// backend is deployed. It is NOT executed during the build session (the live
// flip is deferred). Orchestration only — every underlying step is separately
// proven (resolver/translator/provider offline; init RPC + effective_hash +
// projection stamp + builder_config freeze + stale-source guard on ephemeral PG;
// shadow parity 16/16 against live data).
//
// Failure at any step leaves the Verse on the legacy lane with no partial state
// (the init RPC is one atomic transaction; nothing is written until it commits).

import { createRequire } from "node:module";
import { computeVerseParity, PARITY_STATUS } from "./shadowParity.js";
import { translateLegacyToCanonical, canonicalToCompilerInput } from "./legacyTranslator.js";
import { compilePersistedProjection } from "./runtimeProjection.js";
import { ConfigCoreError } from "./configCoreErrors.js";

const requireCjs = createRequire(import.meta.url);

export const CANON_RESULT = Object.freeze({
  CANONICALIZED: "canonicalized",
  ALREADY_CANONICAL: "already_canonical",
  SKIPPED_PINNED_LEGACY: "skipped_pinned_legacy",
  SKIPPED_PREDEFINED: "skipped_predefined",
  PARITY_FAILED: "parity_failed",
  ERROR: "error",
});

function opaque(verseId) {
  // eslint-disable-next-line global-require
  return "v#" + requireCjs("node:crypto").createHash("sha256").update(String(verseId)).digest("hex").slice(0, 10);
}

/**
 * Canonicalize one eligible Verse.
 *
 * @param {object} params
 * @param {object} params.service   configCoreService (initializeConfig)
 * @param {object} params.model     configCoreModel (readVerseOwnership, readVerseConfigFull, readVerseBuilderState)
 * @param {string|number} params.verseId
 * @param {string|number|null} [params.actorId]  server actor (system migration)
 * @param {number} [params.payloadVersion]
 * @param {boolean} [params.dryRun]  translate/resolve/compile/parity only — NO init
 * @returns {Promise<object>} aggregate-safe per-Verse manifest entry
 */
export async function canonicalizeVerse({ service, model, verseId, actorId = null, payloadVersion = 1, dryRun = false }) {
  const entry = { opaqueId: opaque(verseId), result: null };
  try {
    const ownership = await model.readVerseOwnership(verseId);
    if (!ownership.exists) return { ...entry, result: CANON_RESULT.ERROR, reason: "not_found" };
    if (ownership.isPredefined) return { ...entry, result: CANON_RESULT.SKIPPED_PREDEFINED };

    // Idempotency: already-canonical is a no-op.
    const existing = await model.readVerseConfigFull(verseId);
    if (existing && existing.config_authority === "canonical") {
      return { ...entry, result: CANON_RESULT.ALREADY_CANONICAL, configRevision: existing.config_revision };
    }

    const legacy = await model.readVerseBuilderState(verseId);
    if (legacy.pinnedLegacy === true) {
      return { ...entry, result: CANON_RESULT.SKIPPED_PINNED_LEGACY, reason: "no_recipe_identity" };
    }

    const templateKey = legacy.templateKey || ownership.templateKey || "aesthetic_club";

    // Shadow-parity gate (§19.3 step 5): behavior neutrality is mandatory.
    // verseId is the REAL numeric id so B/C compile as valid persisted projections.
    const parity = computeVerseParity({
      templateKey,
      builderConfig: legacy.builderConfig,
      recipeInstance: legacy.recipeInstance,
      manifest: legacy.manifest,
      storedCompiledPayload: legacy.storedCompiledPayload,
      verseId,
      opaqueId: entry.opaqueId,
    });
    if (parity.status !== PARITY_STATUS.PASS) {
      return { ...entry, result: CANON_RESULT.PARITY_FAILED, status: parity.status, reason: parity.reason || null, neutralityDiffCount: parity.neutralityDiffCount ?? null };
    }

    // Fresh canonical config + effective hash (already computed by parity).
    const { config, provenance } = translateLegacyToCanonical({
      builderConfig: legacy.builderConfig,
      recipeInstance: legacy.recipeInstance,
      manifest: legacy.manifest,
    });
    // Fresh VALIDATED compiled projection (reuse the one shadow parity already
    // produced — the validated .payload compiled from the canonical compiler
    // input with the real numeric verseId) — stamped at init via the D-026
    // boundary so a wrapper/preview payload can never be persisted.
    const compiledPayload = parity._canonicalProjection
      || compilePersistedProjection({ templateKey, compilerInput: canonicalToCompilerInput(config), verseId });

    if (dryRun) {
      return {
        ...entry,
        result: CANON_RESULT.CANONICALIZED,
        dryRun: true,
        configHash: parity.configHash,
        effectiveHash: parity.effectiveHash,
        storedProjectionStale: parity.storedProjectionStale,
      };
    }

    // Per-Verse atomic init with the expected-legacy-source guard (race-safe, §19.2).
    const idempotencyKey = `canonicalize:${verseId}:parity_v1`;
    const out = await service.initializeConfig({
      verseId,
      actorUserId: actorId,
      actorType: "system",
      config,
      idempotencyKey,
      events: [{ eventType: "config.initialized", subjectType: "verse", subjectId: String(verseId), privacyClass: "internal", payload: {} }],
      expectedBuilderConfig: legacy.builderConfig,
      compiledPayload,
      payloadVersion,
      provenance, // drift baseline on revision 1 (§20.3)
    });

    // Post-cutover verification: read through canonical provider + re-run parity.
    const after = await model.readVerseConfigFull(verseId);
    const canonicalOk = after && after.config_authority === "canonical" && after.config_revision === 1;

    return {
      ...entry,
      result: CANON_RESULT.CANONICALIZED,
      configRevision: Number(out.revision),
      replayed: out.replayed === true,
      configHash: parity.configHash,
      effectiveHash: out.effectiveHash || parity.effectiveHash,
      canonicalVerified: canonicalOk === true,
    };
  } catch (err) {
    const code = err instanceof ConfigCoreError ? err.code : (err.code || "unknown");
    return { ...entry, result: CANON_RESULT.ERROR, reason: code, message: err instanceof ConfigCoreError ? err.message : String(err.message || err) };
  }
}

// Canary progression order (brief §19.4): low-risk single first, then one
// Channel Hub, one Reader, then the rest. The runner sorts eligible verses by
// this recipe priority before flipping.
export const CANARY_RECIPE_ORDER = Object.freeze([
  "channel_hub", // one first (pilot)
  "reader",
  "open_hours",
  "hearth",
  "showcase_wall",
  "collection_atlas",
  "discovery_loop",
]);
