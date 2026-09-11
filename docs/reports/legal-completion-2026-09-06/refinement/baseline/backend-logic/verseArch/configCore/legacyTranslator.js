// =====================================================================
// Variant Layer — Config Core — Pure legacy translation bridge (Phase 3)
// =====================================================================
//
// ONE versioned, PURE function (brief §10):
//     builder_config + recipe-instance/manifest truth  ->  canonical config
//
// It NEVER writes. It NEVER reads the DB. It is deterministic and versioned so
// the cutover baseline, drift job, and shadow-parity harness all agree.
//
// Rules (brief §10.1):
//   - identity: Phase-1 precedence — the recipe INSTANCE is strongest; conflicts
//     with builder_config are REJECTED, never silently reconciled.
//   - relationshipContractKey: ALWAYS legacy_open (D-002; permit-all superset).
//   - participationPolicy: permit-all compatibility representation (never infer
//     a restrictive policy).
//   - recipeModeKey: preserve the current Mode verbatim.
//   - layoutProfile: the recipe's reserved `<recipeKey>.canonical` id (compat
//     metadata only until Phase 6).
//   - designProfile: preserve backed design tokens; compiler defaults fill gaps
//     downstream (the translator never invents tokens).
//   - origin: explicit LEGACY provenance (`legacy:<recipeKey>[:<variant>]`). No
//     modern preset is ever invented (Phase 10 owns the preset registry).
//   - overrides: normalize backed behaviorOverrides; reject unsupported identity
//     mutation.
//   - provenance (translatorVersion, resolverVersion, source classification,
//     legacy source hash, parity contract version, identity source, origin
//     result) is returned SEPARATELY and stored in the revision impact — it is
//     NEVER placed inside the hashed canonical config.
//
// FAITHFUL RECOMPILATION: the compiler (`compileVersePayload`) reads a large,
// flat builder_config. To keep the compiled projection BYTE-identical after
// canonicalization, the exact owner-mutable compiler input is preserved
// verbatim under `builderSurface`. The authority-aware provider recompiles
// straight from `builderSurface` (§11), so the projection cannot drift at
// cutover. The structured canonical fields (identity, relationshipContractKey,
// participationPolicy, recipeModeKey, layoutProfile, designProfile, origin,
// overrides) are the resolver-facing DERIVED VIEW of the same single intent —
// NOT a second source and NOT a merge of two configs. Owner mutations flow
// through Config Core, which keeps the two views coherent.

import { createHash } from "node:crypto";
import { canonicalize, CanonicalJsonError } from "./canonicalJson.js";

export const TRANSLATOR_VERSION = "translator_v1.0.0";
export const PARITY_CONTRACT_VERSION = "parity_v1";
export const CANONICAL_SCHEMA_VERSION = 1;
export const LEGACY_OPEN = "legacy_open";

// Structured canonical fields that also have a resolver-facing derived view.
// Documentation only — builder_config is preserved verbatim (not split).
const STRUCTURED_KEYS = Object.freeze([
  "archetype",
  "recipe",
  "mode",
  "designProfile",
  "behaviorOverrides",
]);

export class TranslationError extends Error {
  constructor(code, message, detail) {
    super(message || code);
    this.name = "TranslationError";
    this.code = code;
    this.detail = detail || null;
  }
}

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function nonEmptyString(v) {
  return typeof v === "string" && v.trim().length > 0 ? v.trim() : null;
}

// Order-independent stable stringify tolerant of ANY JSON (floats included) —
// used for the legacy SOURCE hash (provenance/drift baseline), which is NOT the
// config_hash and therefore is not restricted to the integer-only domain.
function stableStringify(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map(stableStringify).join(",") + "]";
  const keys = Object.keys(value).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + stableStringify(value[k])).join(",") + "}";
}

export function legacySourceHash(builderConfig) {
  return createHash("sha256").update(stableStringify(builderConfig ?? {}), "utf8").digest("hex");
}

// Resolve the recipe identity with Phase-1 precedence and conflict rejection.
// The recipe INSTANCE row (durable identity) is strongest; builder_config may
// only agree or be absent. Manifest is a tertiary fallback when no instance.
function resolveIdentity({ builderConfig, recipeInstance, manifest }) {
  const bc = isPlainObject(builderConfig) ? builderConfig : {};
  const ri = isPlainObject(recipeInstance) ? recipeInstance : null;
  const mr = isPlainObject(manifest?.recipe) ? manifest.recipe : null;
  const runtime = isPlainObject(manifest?.runtime) ? manifest.runtime : {};

  const bcArchetype = nonEmptyString(bc.archetype);
  const bcRecipe = nonEmptyString(bc.recipe);

  let archetypeKey = null;
  let recipeKey = null;
  let variantKey = null;
  let modeKey = null;
  let starterKey = null;
  let recipeVersion = null;
  let source = null;

  if (ri) {
    archetypeKey = nonEmptyString(ri.archetype_key);
    recipeKey = nonEmptyString(ri.recipe_key);
    variantKey = nonEmptyString(ri.variant_key) || nonEmptyString(bc.variant);
    modeKey = nonEmptyString(ri.mode_key) || nonEmptyString(bc.mode);
    starterKey = nonEmptyString(ri.starter_key) || nonEmptyString(bc.recipeStarter);
    recipeVersion = nonEmptyString(ri.recipe_version) || "1";
    source = "recipe_instance";

    // Conflict rejection: builder_config may not disagree with instance identity.
    if (bcArchetype && archetypeKey && bcArchetype !== archetypeKey) {
      throw new TranslationError("identity_conflict", "builder_config.archetype conflicts with recipe instance", {
        builderConfig: bcArchetype,
        recipeInstance: archetypeKey,
        field: "archetypeKey",
      });
    }
    if (bcRecipe && recipeKey && bcRecipe !== recipeKey) {
      throw new TranslationError("identity_conflict", "builder_config.recipe conflicts with recipe instance", {
        builderConfig: bcRecipe,
        recipeInstance: recipeKey,
        field: "recipeKey",
      });
    }
  } else if (bcArchetype && bcRecipe) {
    archetypeKey = bcArchetype;
    recipeKey = bcRecipe;
    variantKey = nonEmptyString(bc.variant) || (mr && nonEmptyString(mr.variant?.key)) || null;
    modeKey = nonEmptyString(bc.mode) || (mr && nonEmptyString(mr.mode?.key)) || null;
    starterKey = nonEmptyString(bc.recipeStarter) || (mr && nonEmptyString(mr.starter)) || null;
    recipeVersion = "1";
    source = "builder_config";
  } else if (mr) {
    archetypeKey = nonEmptyString(runtime.archetype) || null;
    recipeKey = nonEmptyString(mr.key) || null;
    variantKey = nonEmptyString(mr.variant?.key) || null;
    modeKey = nonEmptyString(mr.mode?.key) || null;
    starterKey = nonEmptyString(mr.starter) || null;
    recipeVersion = "1";
    source = "manifest";
  }

  if (!archetypeKey || !recipeKey) {
    // No usable recipe identity => this Verse is PINNED_LEGACY territory; the
    // translator refuses to guess (D-015).
    throw new TranslationError(
      "no_recipe_identity",
      "no recipe identity could be established without guessing (PINNED_LEGACY territory)"
    );
  }

  return { archetypeKey, recipeKey, variantKey, modeKey, starterKey, recipeVersion, source };
}

// Normalize behaviorOverrides into the resolver-facing VIEW (the sorted set of
// overridden behavior ids). The full policy payloads stay verbatim in
// `builderSurface` (the compiler reads them there), so no arbitrary/float policy
// object is embedded in a structured field. Rejects an override that tries to
// mutate identity (a behaviorId may not be an identity key).
function normalizeOverrides(builderConfig) {
  const raw = isPlainObject(builderConfig?.behaviorOverrides) ? builderConfig.behaviorOverrides : null;
  if (!raw) return {};
  const forbidden = new Set(["archetype", "recipe", "archetypeKey", "recipeKey", "identity"]);
  const ids = [];
  for (const key of Object.keys(raw)) {
    if (forbidden.has(key)) {
      throw new TranslationError("unsupported_override", `behavior override '${key}' may not mutate identity`, { key });
    }
    ids.push(key);
  }
  ids.sort();
  return ids.length ? { behaviorIds: ids } : {};
}

// The faithful compiler input, JSON-normalized exactly as JSONB storage would
// (drop `undefined` object members; `undefined` array elements become null).
// Preserving builder_config unchanged is what guarantees a byte-identical
// projection at cutover (the provider recompiles straight from this object).
function extractBuilderSurface(builderConfig) {
  const bc = isPlainObject(builderConfig) ? builderConfig : {};
  return JSON.parse(JSON.stringify(bc));
}

/**
 * Translate legacy builder_config (+ recipe instance / manifest) into a
 * canonical config. PURE. Returns `{ config, provenance }`.
 *
 * @param {object} params
 * @param {object} params.builderConfig   current verses.builder_config
 * @param {object} [params.recipeInstance] active verse_recipe_instances row
 * @param {object} [params.manifest]       compiled_payload.manifest (tertiary)
 * @param {string} [params.sourceClassification] e.g. "MODERN_DIRECT"
 * @returns {{ config: object, provenance: object }}
 * @throws {TranslationError}
 */
export function translateLegacyToCanonical({
  builderConfig,
  recipeInstance,
  manifest,
  sourceClassification = "MODERN_DIRECT",
} = {}) {
  const bc = isPlainObject(builderConfig) ? builderConfig : {};
  const identity = resolveIdentity({ builderConfig: bc, recipeInstance, manifest });

  const overrides = normalizeOverrides(bc);
  const builderSurface = extractBuilderSurface(bc);

  // designProfile → { key, version } (resolver-facing view). The style profile
  // key is the Variant "design profile" key; the actual design token object
  // stays verbatim in `builderSurface.designProfile` for the compiler, so no
  // arbitrary token payload (which may hold non-integer values) is embedded in
  // the structured field.
  const styleProfileKey = nonEmptyString(bc.styleProfile) || "legacy_default";
  const designProfile = {
    key: styleProfileKey,
    version: "1",
  };

  // origin: explicit legacy provenance; never a modern preset.
  const originVariant = identity.variantKey ? `:${identity.variantKey}` : "";
  const origin = {
    variantPresetKey: `legacy:${identity.recipeKey}${originVariant}`,
    variantPresetVersion: "legacy",
    ...(identity.variantKey ? { legacyVariantKey: identity.variantKey } : {}),
  };

  const config = {
    schemaVersion: CANONICAL_SCHEMA_VERSION,
    identity: {
      archetypeKey: identity.archetypeKey,
      recipeKey: identity.recipeKey,
      recipeVersion: identity.recipeVersion || "1",
    },
    relationshipContractKey: LEGACY_OPEN,
    participationPolicy: { envelope: "permit_all" },
    ...(identity.modeKey ? { recipeModeKey: identity.modeKey } : {}),
    layoutProfile: { key: `${identity.recipeKey}.canonical`, version: "1" },
    designProfile,
    origin,
    overrides,
    builderSurface,
  };

  // Prove the produced config is canonicalize-safe (integer-only domain). A
  // builder_config carrying a non-integer/non-finite number or a NUL cannot be
  // canonicalized; surface it as a typed translation failure so the shadow
  // parity harness keeps that Verse on the legacy lane rather than half-migrate.
  let canonicalLength;
  try {
    canonicalLength = canonicalize(config).length;
  } catch (err) {
    if (err instanceof CanonicalJsonError) {
      throw new TranslationError(
        "unsupported_builder_value",
        `builder_config contains a value unsupported by the canonical domain: ${err.message}`,
        { path: err.path }
      );
    }
    throw err;
  }

  const provenance = {
    translatorVersion: TRANSLATOR_VERSION,
    parityContractVersion: PARITY_CONTRACT_VERSION,
    sourceClassification,
    legacySourceHash: legacySourceHash(bc),
    originalRecipeIdentitySource: identity.source,
    originTranslationResult: "explicit_legacy_provenance",
    variantKey: identity.variantKey || null,
    starterKey: identity.starterKey || null,
    translatedCanonicalLength: canonicalLength,
  };

  return { config, provenance };
}

/**
 * Recover the exact compiler input (builder_config-shaped) from a canonical
 * config. Because `builderSurface` preserves builder_config verbatim, this is
 * the faithful compiler input (brief §11). Structured identity is used only as
 * a DEFENSIVE fallback if the surface ever lacks archetype/recipe.
 *
 * @param {object} config canonical config
 * @returns {object} builder_config-shaped input for compileVersePayload
 */
export function canonicalToCompilerInput(config) {
  if (!isPlainObject(config)) {
    throw new TranslationError("invalid_config", "canonicalToCompilerInput requires a canonical config object");
  }
  const surface = isPlainObject(config.builderSurface) ? config.builderSurface : {};
  const identity = isPlainObject(config.identity) ? config.identity : {};

  const out = { ...surface };
  // D-023: structured recipe identity/mode is AUTHORITATIVE and forcibly
  // OVERLAYS the compatibility surface — structured wins on any disagreement.
  // On coherent data these equal the surface values (the surface is the source
  // the structured view was derived from), so this remains a faithful
  // round-trip; it only bites if the immutable envelope ever diverges from
  // structured identity, where D-023 requires structured to win.
  if (nonEmptyString(identity.archetypeKey)) out.archetype = identity.archetypeKey;
  if (nonEmptyString(identity.recipeKey)) out.recipe = identity.recipeKey;
  if (config.recipeModeKey !== undefined) out.mode = config.recipeModeKey;
  return out;
}

export { STRUCTURED_KEYS };
