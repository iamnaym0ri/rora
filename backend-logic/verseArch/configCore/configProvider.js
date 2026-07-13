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
export function makeConfigProvider(model) {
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

  return { getVerseConfigView };
}
