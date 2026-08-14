'use strict';

// SELF-VERSE REBUILD — Phase 1 Boundary Banner
// Owner: self-verse-only (authoring engine façade)
// Policy: Public entry for self-verse authoring (compile + validate). Re-exported through `../selfVerse/selfVerseAuthoring.js` for ownership-expressing imports.
// Phase 5 (manifest evolution): adds `validateManifest` to the façade so
//   manifest validation can be invoked independently of the full compiled
//   payload (used by runtime consumers reading manifest from a stored row).
// Phase 6 (behavior contract): re-exports the behavior registry surface
//   (kinds, ids, defaults, per-entry/array validation) so consumers and
//   tests introspect declared behavior through the façade rather than
//   reaching into the compiler module.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md
//      docs/self-verse-rebuild/phase-5/PHASE_5_MANIFEST_CONTRACT_DECISION.md
//      docs/self-verse-rebuild/phase-6/PHASE_6_BEHAVIOR_CONTRACT_DECISION.md

const { compileVersePayload }                       = require('./compiler.cjs');
const { validateCompiledPayload, validateManifest } = require('./validator.cjs');
const {
  BEHAVIOR_KINDS,
  BEHAVIOR_REGISTRY,
  getBehaviorIds,
  getBehaviorPolicyDefaults,
  validateBehaviorEntry,
  validateBehaviorsArray,
} = require('./behaviorContract.cjs');
// Channel Hub v2 variant pass — façade-level builder catalog API. The
// creator flow (/verses/builder/catalog) and the dry-run preview endpoint
// (/verses/builder/compile-preview) both go through these so the recipe-
// first builder UI cannot drift from what the compiler actually emits.
const {
  listArchetypeOptions,
  listRecipeOptions,
  resolveRecipeSelection,
} = require('./diversityCatalog.cjs');
// Verse Creator Production-Grade Backend Pass (2026-05-22):
//   listBuilderCatalog now returns the versioned v2 catalog shape — the
//   compiler-truth tree from diversityCatalog merged with user-facing
//   presentation metadata (menu copy, visual blueprints, design options).
//   The frontend reads this exact shape; no React copy hardcoding needed.
const { listBuilderCatalog, CATALOG_VERSION } = require('./builderCatalog.cjs');
// Verse Creator Production-Grade Backend Pass (2026-05-22):
//   buildProgressBuild turns a compiled+validated payload into the public
//   `progressBuild` contract consumed by `POST /verses/builder/compile-
//   preview`. The frontend uses this to render the accumulated build
//   preview at every step without walking the raw manifest.
const { buildProgressBuild } = require('./builderPreview.cjs');
const {
  RECIPE_CREATION_RETIRED_CODE,
  RECIPE_CREATION_RETIRED_MESSAGE,
  RECIPE_CREATION_RETIREMENT_REASON,
  RETIRED_RECIPE_IDENTITIES,
  RecipeCreationRetiredError,
  evaluateRecipeCreationEligibility,
  assertRecipeCreationEligible,
} = require('./recipeCreationPolicy.cjs');

module.exports = {
  compileVersePayload,
  validateCompiledPayload,
  validateManifest,
  BEHAVIOR_KINDS,
  BEHAVIOR_REGISTRY,
  getBehaviorIds,
  getBehaviorPolicyDefaults,
  validateBehaviorEntry,
  validateBehaviorsArray,
  listArchetypeOptions,
  listRecipeOptions,
  listBuilderCatalog,
  CATALOG_VERSION,
  resolveRecipeSelection,
  buildProgressBuild,
  RECIPE_CREATION_RETIRED_CODE,
  RECIPE_CREATION_RETIRED_MESSAGE,
  RECIPE_CREATION_RETIREMENT_REASON,
  RETIRED_RECIPE_IDENTITIES,
  RecipeCreationRetiredError,
  evaluateRecipeCreationEligibility,
  assertRecipeCreationEligible,
};
