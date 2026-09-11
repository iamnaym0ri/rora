// SELF-VERSE REBUILD — Phase 1 Boundary Banner
// Owner: shared core
// Policy: Boundary-agnostic verse governance helpers (assist toggle, ads/index/recommend defaults, spec-upgrade policy). Consumed by both predefined and self-verse paths. Re-exported through `shared/verseSharedCore.js`.
// Future-phase repair: none anticipated; later phases may add new governance fields under their own gates.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md

// COMMAND PANEL V2 — Phase 6. `governance.roles[]` is the storage coordinate for
// owner-defined custom roles (Phase 1 §F2). Before this phase it was NOT
// normalised here at all — `normalizeVerseGovernance` spread `...source`, so an
// arbitrary value written into `governance.roles` survived unexamined. Every
// read now goes through the shared authority's total `normalizeCustomRoles`, so
// a malformed, reserved, over-limit or owner-exclusive bundle can never be
// BELIEVED by a reader even if it somehow reached the column.
//
// This is the read-side floor. The owner is told about a rejection at DEFINITION
// time by the write path (`verseService.normalizeIncomingGovernancePatch` and
// the roles route), which is the only place a rejection has an audience.
import { normalizeCustomRoles } from "./authority/verseAuthority.js";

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
  roles: [],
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
    // Total and never throws; a rejected entry is DROPPED here rather than
    // returned, because a reader has nobody to report it to. `normalizeCustomRoles`
    // returns the rejections separately for the write path, which does.
    roles: normalizeCustomRoles(source.roles).roles.map((role) => ({
      id: role.id,
      label: role.label,
      capabilities: [...role.capabilities],
    })),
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
    // Roles are REPLACED, never merged element-wise: an owner who removes a role
    // from the list means it to be gone, and a deep merge would resurrect it.
    roles: Object.prototype.hasOwnProperty.call(patchSource, "roles")
      ? patchSource.roles
      : currentNormalized.roles,
  });
}

export function isVerseModerationAssistEnabled(governance = null) {
  return normalizeVerseGovernance(governance).moderation.roraAssist === RORA_ASSIST_ON;
}
