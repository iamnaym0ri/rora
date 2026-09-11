// =====================================================================
// Variant Layer — Config Core — W-1 canonical admin-patch builder (Phase 3)
// =====================================================================
//
// The PURE, testable core of the W-1 (owner admin config PATCH) canonical lane.
// The verseService handler stays thin: it shares all the legacy pre-write work
// (ownership, moderation, slug, impact, compile) and, when the Verse is
// canonical + the authority-aware flag is ON, hands the merged surface here to
// build the exact `applyMutation` inputs. It never writes.
//
// CRITICAL correctness rule (§7.2 single-writer + §16.1): for a canonical Verse
// the merge base is the CURRENT canonical `builderSurface` — NOT
// `verses.builder_config`, which is FROZEN at cutover (DB-guarded, VL018).
// Merging a second edit onto the frozen column would silently revert the first
// canonical edit. The handler therefore builds `mergedSurface` from
// `canonicalToCompilerInput(currentCanonicalConfig)` (or config.builderSurface)
// and passes it here; this module re-translates it into the full canonical
// config so the structured/derived views stay coherent with the single intent.

import { translateLegacyToCanonical } from "./legacyTranslator.js";
import { classifyAdminPatchMutation } from "./writerCutover.js";

/**
 * Build the canonical mutation inputs for a W-1 owner admin PATCH.
 * PURE — no DB, no clock, no randomness.
 *
 * @param {object} params
 * @param {object} params.mergedSurface   the merge of the CURRENT canonical
 *   builderSurface + the owner's incoming builder_config patch (+ folded
 *   behaviorOverrides) — exactly the object the compiler is given.
 * @param {object} [params.recipeInstance] active recipe instance (identity).
 * @param {object} [params.manifest]        compiled_payload.manifest (tertiary).
 * @param {string[]} [params.changedKeys]   top-level builder_config keys the
 *   owner changed (drives mutation classification + the fingerprint patch).
 * @param {boolean} [params.behaviorsProvided] whether behaviorOverrides changed.
 * @returns {{ afterConfig:object, mutationClass:string, sideEffectClass:string,
 *             patch:object, touchedPaths:string[] }}
 * @throws {TranslationError} on identity conflict / unsupported value / no identity.
 */
export function buildCanonicalAdminMutation({
  mergedSurface,
  recipeInstance = null,
  manifest = null,
  changedKeys = [],
  behaviorsProvided = false,
}) {
  // Re-derive the FULL canonical config from the merged verbatim surface. The
  // translator preserves the surface verbatim under `builderSurface` and
  // recomputes the structured/derived views, so the two stay coherent. It also
  // validates the integer-only canonical domain (throws unsupported_builder_value).
  const { config: afterConfig } = translateLegacyToCanonical({
    builderConfig: mergedSurface,
    recipeInstance,
    manifest,
  });

  // Classify the patch through the same taxonomy the routing module uses:
  // backed design change -> instant; behaviorOverrides -> transactional;
  // identity keys -> migration (blocked upstream by the recipe-identity guard,
  // so it should not normally reach here on the W-1 path).
  const classifyInput = {};
  for (const k of changedKeys) classifyInput[k] = true;
  if (behaviorsProvided) classifyInput.behaviorOverrides = {};
  const { mutationClass, sideEffectClass } = classifyAdminPatchMutation(classifyInput);

  // Fingerprint patch descriptor. Canonicalize-safe (arrays of strings + a
  // boolean) regardless of owner input; the real disambiguation is the
  // server-derived afterConfigHash + effectiveHash the service adds. Whole-
  // document touched path avoids pointer resolution (the new state is fully
  // described by afterConfig).
  const patch = {
    changedKeys: [...new Set(changedKeys)].sort(),
    behaviorsChanged: behaviorsProvided === true,
  };

  return { afterConfig, mutationClass, sideEffectClass, patch, touchedPaths: [""] };
}
