// SELF-VERSE REBUILD — Phase 1 Boundary Banner
// Owner: shared core
// Policy: Boundary-agnostic verse governance helpers (assist toggle, ads/index/recommend defaults, spec-upgrade policy). Consumed by both predefined and self-verse paths. Re-exported through `shared/verseSharedCore.js`.
// Future-phase repair: none anticipated; later phases may add new governance fields under their own gates.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md

export const RORA_ASSIST_OFF = "off";
export const RORA_ASSIST_ON = "on";

const DEFAULT_VERSE_GOVERNANCE = {
  ads: "never",
  roraCanIndex: false,
  roraCanRecommend: false,
  specUpgrades: "owner_approval",
  moderation: {
    roraAssist: RORA_ASSIST_OFF,
  },
};

export function normalizeRoraAssistValue(value) {
  return String(value || "").trim().toLowerCase() === RORA_ASSIST_ON
    ? RORA_ASSIST_ON
    : RORA_ASSIST_OFF;
}

export function normalizeVerseGovernance(input = null) {
  const source = input && typeof input === "object" ? input : {};
  const sourceModeration = source.moderation && typeof source.moderation === "object"
    ? source.moderation
    : {};

  return {
    ...DEFAULT_VERSE_GOVERNANCE,
    ...source,
    moderation: {
      ...DEFAULT_VERSE_GOVERNANCE.moderation,
      ...sourceModeration,
      roraAssist: normalizeRoraAssistValue(sourceModeration.roraAssist),
    },
  };
}

export function mergeVerseGovernance(current = null, patch = null) {
  const currentNormalized = normalizeVerseGovernance(current);
  const patchSource = patch && typeof patch === "object" ? patch : {};
  const patchModeration = patchSource.moderation && typeof patchSource.moderation === "object"
    ? patchSource.moderation
    : {};

  return normalizeVerseGovernance({
    ...currentNormalized,
    ...patchSource,
    moderation: {
      ...(currentNormalized.moderation || {}),
      ...patchModeration,
    },
  });
}

export function isVerseModerationAssistEnabled(governance = null) {
  return normalizeVerseGovernance(governance).moderation.roraAssist === RORA_ASSIST_ON;
}
