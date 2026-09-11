// SELF-VERSE REBUILD — Phase 1 Boundary Banner
// Owner: self-verse-only (façade)
// Policy: Re-exports the existing self-verse instance lifecycle handlers from verseService so callers can express intent. No behavior change.
// Future-phase repair: Phase 2 (identity) and Phase 8 (control plane) will reshape the underlying handlers; this façade follows.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md

export {
  createVerseInstance,
  updateVerseAdminConfig,
  getVersePreview,
  getMyVerses,
} from "../verseService.js";
