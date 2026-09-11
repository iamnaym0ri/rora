// =====================================================================
// Variant Layer — Config Core — Shadow / three-way parity (Phase 3, §14, D-025)
// =====================================================================
//
// PURE, read-only parity for one Verse. Proves that cutting a Verse to canonical
// authority is BEHAVIOR-NEUTRAL by compiling the runtime projection two ways and
// comparing, AND classifies the served-state transition three ways (D-025):
//
//   A = the currently STORED compiled_payload (what users are actually served)
//   B = a fresh VALIDATED projection from the legacy builder_config
//   C = a fresh VALIDATED projection from the canonical config
//
// CRITICAL (Phase 3 recovery): B and C are compiled through the shared
// `compilePersistedProjection` boundary with the REAL numeric verse_id and
// previewMode:false, and are the validated compiler `.payload` — NEVER the
// `{valid,payload,warnings}` wrapper and NEVER preview-shaped. The original
// cutover compiled in preview mode with an opaque string id and stored the
// wrapper; that is exactly what this module no longer does.
//
// Classification:
//   B != C                      -> STOP: canonical translation is not neutral.
//   B or C invalid              -> STOP: fresh compile is not a valid projection.
//   A = B = C                   -> NEUTRAL.
//   A valid, B=C, A != B        -> SERVED_WILL_CHANGE (coherent, served refresh).
//   A invalid/malformed, B=C    -> SERVED_INVALID_REFRESH (the incident shape).
//
// Results are AGGREGATE-SAFE: only hashes, booleans, counts, and structural
// field PATHS (never values) are returned. No private config/content leaves.

import { validateConfigL0 } from "./configCoreSchema.js";
import { configHash } from "./canonicalJson.js";
import { resolveEffectiveConfig, ResolverError } from "./resolverV1.js";
import {
  translateLegacyToCanonical,
  canonicalToCompilerInput,
  legacySourceHash,
  TranslationError,
  PARITY_CONTRACT_VERSION,
  TRANSLATOR_VERSION,
} from "./legacyTranslator.js";
import { compilePersistedProjection, classifyStoredProjection, ProjectionError } from "./runtimeProjection.js";

export const PARITY_STATUS = Object.freeze({
  PASS: "pass",                       // B = C (behavior-neutral, both valid)
  MISMATCH: "mismatch",               // B != C
  NOT_CANONICALIZABLE: "not_canonicalizable",
});

// Three-way served-state classification (D-025).
export const PARITY_CLASS = Object.freeze({
  NEUTRAL: "neutral",
  SERVED_WILL_CHANGE: "served_will_change",
  SERVED_INVALID_REFRESH: "served_invalid_refresh",
  NO_STORED: "no_stored",
  STOP_NOT_NEUTRAL: "stop_not_neutral",
  STOP_FRESH_INVALID: "stop_fresh_invalid",
});

// Keys whose values are legitimately volatile between two compiles / a stored
// payload and a fresh compile. They are excluded from the semantic comparison.
const VOLATILE_KEY = /(^|_)(at|timestamp|generatedAt|compiledAt|updatedAt|createdAt|compiledRecipeHash)$/i;

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

// Deterministic structural diff. Returns an array of differing JSON-pointer-ish
// PATHS (keys only, never values) so the report never leaks private content.
export function semanticDiffPaths(a, b, path = "", out = []) {
  if (a === b) return out;
  const va = a === undefined ? null : a;
  const vb = b === undefined ? null : b;
  if (Array.isArray(va) && Array.isArray(vb)) {
    if (va.length !== vb.length) out.push(`${path}/length`);
    const n = Math.max(va.length, vb.length);
    for (let i = 0; i < n; i += 1) semanticDiffPaths(va[i], vb[i], `${path}/${i}`, out);
    return out;
  }
  if (isPlainObject(va) && isPlainObject(vb)) {
    const keys = new Set([...Object.keys(va), ...Object.keys(vb)]);
    for (const k of keys) {
      if (VOLATILE_KEY.test(k)) continue;
      semanticDiffPaths(va[k], vb[k], `${path}/${k}`, out);
    }
    return out;
  }
  // primitive / type mismatch
  if (JSON.stringify(va) !== JSON.stringify(vb)) out.push(path || "/");
  return out;
}

function classifyThreeWay({ bValid, cValid, bEqualsC, storedPresent, storedValid, aEqualsC }) {
  if (!bValid || !cValid) return PARITY_CLASS.STOP_FRESH_INVALID;
  if (!bEqualsC) return PARITY_CLASS.STOP_NOT_NEUTRAL;
  if (!storedPresent) return PARITY_CLASS.NO_STORED;
  if (storedValid && aEqualsC) return PARITY_CLASS.NEUTRAL;
  if (storedValid && !aEqualsC) return PARITY_CLASS.SERVED_WILL_CHANGE;
  return PARITY_CLASS.SERVED_INVALID_REFRESH;
}

/**
 * Compute the parity result for one Verse. PURE (no DB, no writes).
 *
 * @param {object} params
 * @param {string} params.templateKey
 * @param {object} params.builderConfig
 * @param {object} [params.recipeInstance]
 * @param {object} [params.manifest]
 * @param {object} [params.storedCompiledPayload]  verses.compiled_payload (A)
 * @param {string|number} params.verseId           REAL numeric verse_id (required for a valid compile)
 * @param {string|number} [params.opaqueId]        aggregate-safe id for the report
 * @returns {object} aggregate-safe parity result (+ internal _canonicalProjection)
 */
export function computeVerseParity({
  templateKey,
  builderConfig,
  recipeInstance,
  manifest,
  storedCompiledPayload,
  verseId,
  opaqueId = null,
}) {
  const base = {
    opaqueId,
    recipeKey: recipeInstance?.recipe_key || builderConfig?.recipe || null,
    parityContractVersion: PARITY_CONTRACT_VERSION,
    translatorVersion: TRANSLATOR_VERSION,
    legacySourceHash: legacySourceHash(builderConfig || {}),
  };

  // 1) Translate (recipe-aware, conflict-rejecting). Failure => not canonicalizable.
  let config;
  let provenance;
  try {
    ({ config, provenance } = translateLegacyToCanonical({ builderConfig, recipeInstance, manifest }));
  } catch (err) {
    if (err instanceof TranslationError) {
      return { ...base, status: PARITY_STATUS.NOT_CANONICALIZABLE, reason: err.code };
    }
    throw err;
  }

  // 2) L0 structural validation.
  try {
    validateConfigL0(config);
  } catch (err) {
    return { ...base, status: PARITY_STATUS.NOT_CANONICALIZABLE, reason: `l0:${err.code || "invalid_config"}` };
  }

  // 3) L1 resolve + effective hash.
  let effectiveHash;
  try {
    ({ effectiveHash } = resolveEffectiveConfig({ config }));
  } catch (err) {
    if (err instanceof ResolverError) {
      return { ...base, status: PARITY_STATUS.NOT_CANONICALIZABLE, reason: `l1:${err.code}` };
    }
    throw err;
  }

  const cfgHash = configHash(config);

  // 4) Compile B (legacy) and C (canonical) as VALIDATED persisted projections
  //    with the REAL numeric verse_id. Any invalid shape is a hard failure.
  let legacyProjection; // B
  let canonicalProjection; // C
  try {
    legacyProjection = compilePersistedProjection({ templateKey, compilerInput: builderConfig, verseId });
    canonicalProjection = compilePersistedProjection({ templateKey, compilerInput: canonicalToCompilerInput(config), verseId });
  } catch (err) {
    if (err instanceof ProjectionError) {
      return {
        ...base,
        status: PARITY_STATUS.NOT_CANONICALIZABLE,
        reason: `projection_invalid:${err.code}`,
        threeWayClass: PARITY_CLASS.STOP_FRESH_INVALID,
      };
    }
    throw err;
  }

  const neutralityDiff = semanticDiffPaths(legacyProjection, canonicalProjection); // B vs C
  const bEqualsC = neutralityDiff.length === 0;

  // 5) Three-way with the STORED projection (A).
  const storedClass = classifyStoredProjection(storedCompiledPayload, verseId);
  const aEqualsB = storedClass.present ? semanticDiffPaths(storedCompiledPayload, legacyProjection).length === 0 : false;
  const aEqualsC = storedClass.present ? semanticDiffPaths(storedCompiledPayload, canonicalProjection).length === 0 : false;
  const threeWayClass = classifyThreeWay({
    bValid: true, cValid: true, bEqualsC,
    storedPresent: storedClass.present, storedValid: storedClass.valid, aEqualsC,
  });

  return {
    ...base,
    status: bEqualsC ? PARITY_STATUS.PASS : PARITY_STATUS.MISMATCH,
    configHash: cfgHash,
    effectiveHash,
    identitySource: provenance.originalRecipeIdentitySource,
    neutralityDiffCount: neutralityDiff.length,
    neutralityDiffPaths: neutralityDiff.slice(0, 25), // bounded, structural only
    // Three-way (D-025) — aggregate-safe booleans + class.
    storedPresent: storedClass.present,
    storedValid: storedClass.valid,
    storedShape: storedClass.shape,
    aEqualsB,
    aEqualsC,
    bEqualsC,
    threeWayClass,
    // Back-compat: "stale" == stored A differs from the correct canonical C.
    storedProjectionStale: storedClass.present ? !aEqualsC : null,
    // The fresh VALIDATED canonical projection, stamped at cutover/repair so the
    // runtime is refreshed coherently (returned to the caller, NOT logged).
    _canonicalProjection: canonicalProjection,
    _legacyProjection: legacyProjection,
    _config: config,
    _configHash: cfgHash,
    _effectiveHash: effectiveHash,
  };
}

// Strip the non-aggregate-safe internal fields for reporting/logging.
export function toAggregateSafe(result) {
  const { _canonicalProjection, _legacyProjection, _config, _configHash, _effectiveHash, ...safe } = result;
  return safe;
}
