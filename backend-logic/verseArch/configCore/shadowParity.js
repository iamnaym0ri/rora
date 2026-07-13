// =====================================================================
// Variant Layer — Config Core — Shadow parity harness (Phase 3, §14)
// =====================================================================
//
// PURE, read-only parity computation for one Verse. Proves that cutting a Verse
// to canonical authority is BEHAVIOR-NEUTRAL by compiling the runtime projection
// two ways and comparing the frozen semantic contract:
//
//   legacyProjection    = compile(templateKey, builder_config)
//   canonicalProjection = compile(templateKey, canonicalToCompilerInput(translate(builder_config)))
//
// Because `builderSurface` preserves builder_config verbatim, the canonical
// compiler input is byte-identical, so a PASS demonstrates the translation +
// resolver round-trip changes nothing the runtime serves. The harness also
// compares the fresh canonical projection to the STORED compiled_payload — a
// difference there is not a cutover risk (it is pre-existing recompile drift the
// cutover will refresh by stamping the fresh projection), but it is reported.
//
// Results are AGGREGATE-SAFE: only hashes, booleans, counts, and structural
// field PATHS (never values) are returned. No private config/content leaves.

import { createRequire } from "node:module";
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

const requireCjs = createRequire(import.meta.url);
const templateCompiler = requireCjs("../templateCompiler/index.cjs");

export const PARITY_STATUS = Object.freeze({
  PASS: "pass",
  MISMATCH: "mismatch",
  NOT_CANONICALIZABLE: "not_canonicalizable",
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

function compile(templateKey, input, verseId) {
  return templateCompiler.compileVersePayload(templateKey, input, {
    previewMode: true,
    verseId: verseId ?? null,
  });
}

/**
 * Compute the parity result for one Verse. PURE (no DB, no writes).
 *
 * @param {object} params
 * @param {string} params.templateKey        verses.template_key (e.g. aesthetic_club)
 * @param {object} params.builderConfig      verses.builder_config
 * @param {object} [params.recipeInstance]   active recipe instance row
 * @param {object} [params.manifest]         compiled_payload.manifest (tertiary)
 * @param {object} [params.storedCompiledPayload] verses.compiled_payload (informational)
 * @param {string|number} [params.opaqueId]  aggregate-safe id for the report (NOT the verse slug/name)
 * @returns {object} aggregate-safe parity result
 */
export function computeVerseParity({
  templateKey,
  builderConfig,
  recipeInstance,
  manifest,
  storedCompiledPayload,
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

  // 4) Compile both lanes and compare (behavior neutrality).
  let legacyProjection;
  let canonicalProjection;
  try {
    legacyProjection = compile(templateKey, builderConfig, opaqueId);
    canonicalProjection = compile(templateKey, canonicalToCompilerInput(config), opaqueId);
  } catch (err) {
    return { ...base, status: PARITY_STATUS.NOT_CANONICALIZABLE, reason: `compile_error:${err.message}` };
  }

  const neutralityDiff = semanticDiffPaths(legacyProjection, canonicalProjection);
  const storedDiff = storedCompiledPayload
    ? semanticDiffPaths(canonicalProjection, storedCompiledPayload)
    : null;

  return {
    ...base,
    status: neutralityDiff.length === 0 ? PARITY_STATUS.PASS : PARITY_STATUS.MISMATCH,
    configHash: cfgHash,
    effectiveHash,
    identitySource: provenance.originalRecipeIdentitySource,
    neutralityDiffCount: neutralityDiff.length,
    neutralityDiffPaths: neutralityDiff.slice(0, 25), // bounded, structural only
    storedProjectionStale: storedDiff ? storedDiff.length > 0 : null,
    storedDiffCount: storedDiff ? storedDiff.length : null,
    // The fresh canonical projection + version, to be stamped at cutover so the
    // runtime is refreshed coherently (returned to the caller, NOT logged).
    _canonicalProjection: canonicalProjection,
    _config: config,
    _configHash: cfgHash,
    _effectiveHash: effectiveHash,
  };
}

// Strip the non-aggregate-safe internal fields for reporting/logging.
export function toAggregateSafe(result) {
  const { _canonicalProjection, _config, _configHash, _effectiveHash, ...safe } = result;
  return safe;
}
