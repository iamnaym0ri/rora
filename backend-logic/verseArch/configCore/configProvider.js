// =====================================================================
// Variant Layer — Config Core — Authority-aware config provider (Phase 3)
// =====================================================================
//
// The single logical configuration path (brief §11). Given a Verse's authority
// state, it decides ONE lane and produces the compiler input + resolved
// effective config WITHOUT merging sources:
//
//   canonical   -> read canonical config ONLY; resolve; compile from it
//   translated  -> (eligible legacy, mid-rollout) translate builder_config to
//                  canonical shape in-memory; resolve; compile — never writes
//   pinned       -> explicit pinned-legacy compatibility lane (builder_config)
//   predefined   -> preserve predefined behavior, OUTSIDE Config Core
//
// Rules enforced here (brief §11):
//   - no consumer merges builder_config INTO canonical config;
//   - canonical rows never fall through to builder_config for config decisions;
//   - translated legacy is an input ADAPTER, not a second authority;
//   - compiled_payload remains derived; the provider never writes.
//
// The pure decision core (`decideConfigLane`) is unit-tested offline. The
// DB-backed `getVerseConfigView` wires the Config Core model + verse reads.

import { resolveEffectiveConfig } from "./resolverV1.js";
import { translateLegacyToCanonical, canonicalToCompilerInput } from "./legacyTranslator.js";
import {
  compilePersistedProjection,
  classifyStoredProjection,
} from "./runtimeProjection.js";

export const CONFIG_LANES = Object.freeze({
  CANONICAL: "canonical",
  TRANSLATED_LEGACY: "translated_legacy",
  PINNED_LEGACY: "pinned_legacy",
  PREDEFINED: "predefined",
});

export class ConfigProviderError extends Error {
  constructor(code, message, detail) {
    super(message || code);
    this.name = "ConfigProviderError";
    this.code = code;
    this.detail = detail || null;
  }
}

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

/**
 * Decide the configuration lane and produce compiler input + effective config.
 * PURE — all inputs are supplied by the caller (no DB here).
 *
 * @param {object} params
 * @param {("canonical"|"legacy")} params.authority   config_authority (absent => legacy)
 * @param {boolean} params.isPredefined
 * @param {boolean} [params.pinnedLegacy]  eligible-legacy vs pinned-legacy distinction
 * @param {object}  [params.canonicalConfig] verse_configs.config (required when canonical)
 * @param {object}  [params.builderConfig]   verses.builder_config (legacy lanes)
 * @param {object}  [params.recipeInstance]  active recipe instance (for translation)
 * @param {object}  [params.manifest]        compiled_payload.manifest (tertiary)
 * @param {Array}   [params.platformConstraints]
 * @returns {{ lane:string, compilerInput:(object|null), canonicalConfig:(object|null),
 *             effective:(object|null), effectiveHash:(string|null), authorityAware:true }}
 */
export function decideConfigLane({
  authority,
  isPredefined,
  pinnedLegacy = false,
  canonicalConfig,
  builderConfig,
  recipeInstance,
  manifest,
  platformConstraints,
} = {}) {
  // 1) Predefined Verses are isolated from Config Core entirely (D-017).
  if (isPredefined === true) {
    return {
      lane: CONFIG_LANES.PREDEFINED,
      compilerInput: isPlainObject(builderConfig) ? { ...builderConfig } : builderConfig ?? null,
      canonicalConfig: null,
      effective: null,
      effectiveHash: null,
      authorityAware: true,
    };
  }

  // 2) Canonical authority: read canonical ONLY. Never fall through to builder_config.
  if (authority === "canonical") {
    if (!isPlainObject(canonicalConfig)) {
      throw new ConfigProviderError(
        "canonical_config_missing",
        "canonical-authority Verse has no readable canonical config"
      );
    }
    const resolved = resolveEffectiveConfig({ config: canonicalConfig, platformConstraints });
    return {
      lane: CONFIG_LANES.CANONICAL,
      compilerInput: canonicalToCompilerInput(canonicalConfig),
      canonicalConfig,
      effective: resolved.effective,
      effectiveHash: resolved.effectiveHash,
      authorityAware: true,
    };
  }

  // 3) Pinned-legacy: explicit legacy compatibility lane (no translation, no init).
  if (pinnedLegacy === true) {
    return {
      lane: CONFIG_LANES.PINNED_LEGACY,
      compilerInput: isPlainObject(builderConfig) ? { ...builderConfig } : builderConfig ?? null,
      canonicalConfig: null,
      effective: null,
      effectiveHash: null,
      authorityAware: true,
    };
  }

  // 4) Eligible legacy during rollout: translate in-memory, resolve, compile.
  //    This is an input ADAPTER — no write, no second authority.
  const { config: translated } = translateLegacyToCanonical({
    builderConfig,
    recipeInstance,
    manifest,
  });
  const resolved = resolveEffectiveConfig({ config: translated, platformConstraints });
  return {
    lane: CONFIG_LANES.TRANSLATED_LEGACY,
    // Byte-identical to builder_config (builderSurface is verbatim), so the
    // projection is unchanged from the legacy lane.
    compilerInput: canonicalToCompilerInput(translated),
    canonicalConfig: translated,
    effective: resolved.effective,
    effectiveHash: resolved.effectiveHash,
    authorityAware: true,
  };
}

/**
 * DB-backed view. Reads authority + canonical config (canonical lane) or
 * builder_config + recipe instance (legacy lanes) through an injectable model,
 * then routes through `decideConfigLane`. Reads only ONE source per lane.
 *
 * The model must provide:
 *   readVerseOwnership(verseId)  -> { exists, isPredefined, ownerUserId, status }
 *   readVerseConfigFull(verseId) -> { config_authority, config, config_revision } | null
 *   readVerseBuilderState(verseId) -> { builderConfig, recipeInstance, manifest, pinnedLegacy }
 */
// Where a served runtime projection came from (observability; never a secret).
export const PROJECTION_SOURCE = Object.freeze({
  STORED: "stored",           // the persisted verses.compiled_payload, validated
  RECOMPUTED: "recomputed",   // recomputed in-memory from canonical config (D-026)
  LEGACY_STORED: "legacy_stored", // legacy/pinned/predefined stored payload, unchanged
});

export function makeConfigProvider(model, { compileProjection = compilePersistedProjection, onAlert } = {}) {
  const raiseAlert = typeof onAlert === "function" ? onAlert : () => {};

  /**
   * Gate I (§14) — the authority-aware RUNTIME PROJECTION reader. Returns the
   * validated runtime projection a reader should serve for `verseId`, deciding
   * ONE lane and NEVER falling through to builder_config for a canonical row:
   *
   *   canonical + provider ON:
   *     - stored compiled_payload valid AND revision-matched -> serve it (STORED);
   *       this IS the last-known-good.
   *     - otherwise recompute in-memory from canonical config (RECOMPUTED),
   *       raise an operational alert, and serve that. The read NEVER mutates
   *       production and NEVER reads builder_config.
   *     - if the recompute itself fails, throw a typed canonical_runtime_error
   *       (there is no valid revision-matched last-known-good in that case).
   *   canonical + provider OFF:
   *     - serve the stored compiled_payload as-is (unchanged legacy read). The
   *       flag ONLY toggles recompute-on-read; it never reactivates
   *       builder_config authority (a canonical row is served from its own
   *       stored projection, not builder_config).
   *   legacy / pinned / predefined:
   *     - serve the stored compiled_payload unchanged (permitted lanes).
   *
   * @returns {{ lane, source, projection, revision, providerActive, alerted }}
   */
  async function getVerseRuntimeProjection(verseId, { flags } = {}) {
    const providerEnabled = flags?.canonicalProviderEnabled === true;
    const ownership = await model.readVerseOwnership(verseId);
    if (!ownership || !ownership.exists) {
      throw new ConfigProviderError("not_found", "verse not found");
    }

    // Predefined — isolated from Config Core; serve its stored payload unchanged.
    if (ownership.isPredefined) {
      const legacy = await model.readVerseBuilderState(verseId);
      return {
        lane: CONFIG_LANES.PREDEFINED, source: PROJECTION_SOURCE.LEGACY_STORED,
        projection: legacy?.storedCompiledPayload ?? null, revision: null,
        providerActive: providerEnabled, alerted: false,
      };
    }

    const cfg = await model.readVerseConfigFull(verseId);
    const isCanonical = cfg && cfg.config_authority === "canonical";

    if (!isCanonical) {
      // Legacy authority (no canonical row / authority=legacy) or pinned-legacy —
      // serve the stored projection unchanged. Never recomputed.
      const legacy = await model.readVerseBuilderState(verseId);
      return {
        lane: legacy?.pinnedLegacy === true ? CONFIG_LANES.PINNED_LEGACY : CONFIG_LANES.TRANSLATED_LEGACY,
        source: PROJECTION_SOURCE.LEGACY_STORED,
        projection: legacy?.storedCompiledPayload ?? null, revision: null,
        providerActive: providerEnabled, alerted: false,
      };
    }

    // ── Canonical row ──────────────────────────────────────────────────
    // Read the stored projection + template key ONLY (NOT builder_config as an
    // authority — it is never consulted for a canonical config/projection decision).
    const legacy = await model.readVerseBuilderState(verseId);
    const stored = legacy?.storedCompiledPayload ?? null;
    const templateKey = legacy?.templateKey || null;
    const revisionMatched =
      cfg.compiled_config_revision != null &&
      Number(cfg.compiled_config_revision) === Number(cfg.config_revision);
    const cls = classifyStoredProjection(stored, verseId);
    const storedIsLastKnownGood = cls.valid && revisionMatched;

    // Provider OFF: a canonical row is served from its OWN stored projection, but
    // ONLY when that projection is a VALID, revision-matched last-known-good
    // (persisted-payload validation + numeric id + previewMode=false + a current
    // revision stamp). The flag ONLY gates recompute-on-read; it never authorizes
    // serving an invalid/stale/wrapper projection, and it NEVER reactivates
    // builder_config authority for a canonical row. With recompute disabled an
    // invalid/stale canonical projection has NO safe source, so we fail closed
    // with a typed canonical_runtime_error rather than serve the malformed
    // projection or silently fall through to builder_config (D-026 / carried
    // invariant #1). This applies whether the flag is OFF here or the caller
    // hits a provider error — a canonical stored projection is only ever used as
    // the served value when it passes validation.
    if (!providerEnabled) {
      if (!storedIsLastKnownGood) {
        throw new ConfigProviderError(
          "canonical_runtime_error",
          "canonical stored projection is invalid or stale and recompute-on-read is disabled",
          {
            verseId,
            providerActive: false,
            reason: cls.present ? (cls.valid ? "stale_projection" : "invalid_projection") : "missing_projection",
          }
        );
      }
      return {
        lane: CONFIG_LANES.CANONICAL, source: PROJECTION_SOURCE.STORED,
        projection: stored, revision: cfg.config_revision,
        providerActive: false, alerted: false,
      };
    }

    // Provider ON + a valid, revision-matched stored projection is the
    // authoritative last-known-good — serve it directly.
    if (storedIsLastKnownGood) {
      return {
        lane: CONFIG_LANES.CANONICAL, source: PROJECTION_SOURCE.STORED,
        projection: stored, revision: cfg.config_revision,
        providerActive: true, alerted: false,
      };
    }

    // Invalid or stale stored projection on a canonical row — recompute in-memory
    // from canonical config (NEVER builder_config, NEVER a write) + alert.
    try {
      const compilerInput = canonicalToCompilerInput(cfg.config);
      const projection = compileProjection({ templateKey, compilerInput, verseId });
      raiseAlert({
        verseId,
        reason: cls.present ? (cls.valid ? "stale_projection" : "invalid_projection") : "missing_projection",
        storedShape: cls.shape,
        configRevision: cfg.config_revision,
        compiledConfigRevision: cfg.compiled_config_revision ?? null,
      });
      return {
        lane: CONFIG_LANES.CANONICAL, source: PROJECTION_SOURCE.RECOMPUTED,
        projection, revision: cfg.config_revision,
        providerActive: true, alerted: true,
      };
    } catch (recomputeErr) {
      // No valid revision-matched last-known-good (we'd have served it above) and
      // recompute failed — refuse unsafe fallback with a typed runtime error.
      throw new ConfigProviderError(
        "canonical_runtime_error",
        "canonical runtime projection could not be produced",
        { verseId, cause: recomputeErr && recomputeErr.code }
      );
    }
  }

  async function getVerseConfigView(verseId, { platformConstraints } = {}) {
    const ownership = await model.readVerseOwnership(verseId);
    if (!ownership || !ownership.exists) {
      throw new ConfigProviderError("not_found", "verse not found");
    }
    if (ownership.isPredefined) {
      const legacy = await model.readVerseBuilderState(verseId);
      return decideConfigLane({
        isPredefined: true,
        builderConfig: legacy?.builderConfig,
      });
    }

    const cfg = await model.readVerseConfigFull(verseId);
    if (cfg && cfg.config_authority === "canonical") {
      return {
        ...decideConfigLane({
          authority: "canonical",
          isPredefined: false,
          canonicalConfig: cfg.config,
          platformConstraints,
        }),
        configRevision: cfg.config_revision,
      };
    }

    // Legacy authority (no canonical row, or authority=legacy).
    const legacy = await model.readVerseBuilderState(verseId);
    return decideConfigLane({
      authority: "legacy",
      isPredefined: false,
      pinnedLegacy: legacy?.pinnedLegacy === true,
      builderConfig: legacy?.builderConfig,
      recipeInstance: legacy?.recipeInstance,
      manifest: legacy?.manifest,
      platformConstraints,
    });
  }

  return { getVerseConfigView, getVerseRuntimeProjection };
}

/**
 * Entry-path fallback classifier (Phase 3 CP-B, carried item #2).
 *
 * When the runtime-projection provider throws an UNEXPECTED error at verse entry
 * (i.e. NOT the deterministic `canonical_runtime_error`, which already fails
 * closed) — for example a transient DB read failure that fired before the row
 * could even be classified — the entry path must NOT blindly serve the row's
 * already-loaded stored `compiled_payload`. It must decide, from the row's
 * AUTHORITY + REVISION information, whether that stored projection is a safe
 * value to serve:
 *
 *   - predefined            -> serve stored (isolated, deliberate);
 *   - legacy / pinned       -> serve stored (deliberate legacy behavior);
 *   - canonical             -> serve stored ONLY when it is a VALID,
 *                              revision-matched last-known-good (the exact same
 *                              rule the provider enforces on its own read path);
 *                              anything else fails closed;
 *   - unknown authority     -> fail closed (the authority read itself failed, so
 *                              we cannot prove the stored projection is safe).
 *
 * `configRow` semantics (mirrors model.readVerseConfigFull):
 *   - a canonical/legacy config object = the row's authority + revision state;
 *   - null      = NO canonical config row exists (legacy / pinned authority);
 *   - undefined = authority could NOT be determined (the read failed) -> unknown.
 *
 * This NEVER consults builder_config — a canonical row is only ever served from
 * its own `verses.compiled_payload` when that column passes validation. PURE.
 *
 * @returns {{ serveStored: boolean, reason: string }}
 */
export function classifyEntryFallback({ isPredefined, configRow, storedPayload, verseId } = {}) {
  if (isPredefined === true) return { serveStored: true, reason: "predefined" };
  // The authority read itself failed — we cannot prove the stored projection is
  // safe for a possibly-canonical row, so fail closed.
  if (configRow === undefined) return { serveStored: false, reason: "unknown_authority" };
  // No canonical config row (null) or explicit legacy authority -> deliberate
  // legacy/pinned stored behavior is preserved.
  if (configRow === null || configRow.config_authority !== "canonical") {
    return { serveStored: true, reason: "legacy_authority" };
  }
  // Canonical row: only a validated, revision-matched last-known-good may serve.
  const cls = classifyStoredProjection(storedPayload, verseId);
  const revisionMatched =
    configRow.compiled_config_revision != null &&
    Number(configRow.compiled_config_revision) === Number(configRow.config_revision);
  if (cls.valid && revisionMatched) {
    return { serveStored: true, reason: "canonical_last_known_good" };
  }
  return {
    serveStored: false,
    reason: !cls.present
      ? "canonical_missing_projection"
      : (cls.valid ? "canonical_stale_projection" : "canonical_invalid_projection"),
  };
}

// ── Production singleton ────────────────────────────────────────────────
// Real Config Core model + a logger-backed operational alert for the D-026
// recompute-on-read path. The alert is a durable WARN with a stable code so a
// canonical row served from a recomputed (not stored) projection is visible to
// operators without leaking any config/private content.
import { configCoreModel } from "./configCoreModel.js";
import { logger } from "../../shared/logger.js";

export const configProvider = makeConfigProvider(configCoreModel, {
  compileProjection: compilePersistedProjection,
  onAlert: (info) => {
    try {
      logger.warn(
        {
          where: "configProvider.recomputeOnRead",
          code: "variant_canonical_projection_recomputed",
          verseId: info?.verseId ?? null,
          reason: info?.reason ?? null,
          storedShape: info?.storedShape ?? null,
          configRevision: info?.configRevision ?? null,
          compiledConfigRevision: info?.compiledConfigRevision ?? null,
        },
        "canonical runtime projection recomputed in-memory (stored projection invalid/stale) — investigate"
      );
    } catch { /* alerting must never throw into a read path */ }
  },
});
