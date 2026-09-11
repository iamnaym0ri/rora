// SELF-VERSE REBUILD — Phase 1 Boundary Banner
// Owner: predefined-only (façade)
// Policy: Re-exports the existing predefined Aesthetics handlers from verseService so callers can express intent. No behavior change.
// Future-phase repair: Phase 3 (feed/post isolation) will tighten the predefined post-creation defaults that today still leak through `meta.verseId || "aesthetics"`. Phase 7 may move some of these handlers under `roraArch/`. This façade follows.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md

export {
  createAestheticPost,
  updateAestheticPost,
  getAestheticPost,
  getAestheticDiscovery,
  getAestheticTracker,
  refreshAestheticTracker,
  getAestheticExplore,
  setAestheticChatrooms,
  addAestheticChatroom,
  removeAestheticChatroom,
} from "../verseService.js";
