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
};
