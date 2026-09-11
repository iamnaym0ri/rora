// SELF-VERSE REBUILD — Phase 1 Boundary Banner
// Owner: shared-core (façade)
// Policy: Re-exports boundary-agnostic verse governance helpers so callers from either product category can import from the shared home. No behavior change.
// Future-phase repair: Phases 3 and 4 will land additional shared substrate here (feed contract, runtime kernel pieces) under their own gates.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md

export {
  RORA_ASSIST_OFF,
  RORA_ASSIST_ON,
  normalizeRoraAssistValue,
  normalizeVerseGovernance,
  mergeVerseGovernance,
  isVerseModerationAssistEnabled,
} from "../verseGovernance.js";
