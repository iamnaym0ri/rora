// SELF-VERSE REBUILD — Phase 8 Control-Plane Module
// Owner: self-verse-only (control-plane authoring engine)
// Policy: Models the relationship between a verse owner and Rora's platform
//   surfaces. Reads governance state (already normalized by
//   verseGovernance.js) and projects it into a structured posture: a
//   per-surface state list plus a derived posture summary. The posture
//   summary is a derived view, not a stored field — it reflects the live
//   state of the five Rora surfaces (moderation, indexing, recommendation,
//   spec upgrades, ads).
// See: docs/self-verse-rebuild/phase-8/PHASE_8_LOGIC_HANDOFF_FOR_CODEX.md
//   §7 Rora Assistance Model

import { normalizeVerseGovernance, isVerseModerationAssistEnabled } from "../verseGovernance.js";

export const RORA_SURFACE_IDS = Object.freeze({
  MODERATION:     "moderation",
  INDEXING:       "indexing",
  RECOMMENDATION: "recommendation",
  SPEC_UPGRADES:  "spec_upgrades",
  ADS:            "ads",
});

export const RORA_POSTURE = Object.freeze({
  LIGHT_TOUCH:        "light_touch",
  STANDARD:           "standard",
  PUBLIC_DISCOVERABLE: "public_discoverable",
  CUSTOM:             "custom",
});

const SURFACE_DEFINITIONS = Object.freeze([
  {
    id:           RORA_SURFACE_IDS.MODERATION,
    label:        "Moderation assist",
    description:  "Whether Rora's moderation pipeline operates on this verse.",
    ownerMutable: true,
    ownerField:   "governance.moderation.roraAssist",
  },
  {
    id:           RORA_SURFACE_IDS.INDEXING,
    label:        "Discovery indexing",
    description:  "Whether Rora indexes this verse for search beyond direct invite.",
    ownerMutable: false, // owner expresses intent only
    ownerField:   "governance.roraCanIndex",
    requestOnly:  true,
  },
  {
    id:           RORA_SURFACE_IDS.RECOMMENDATION,
    label:        "Recommendation",
    description:  "Whether Rora surfaces this verse to non-members.",
    ownerMutable: false,
    ownerField:   "governance.roraCanRecommend",
    requestOnly:  true,
  },
  {
    id:           RORA_SURFACE_IDS.SPEC_UPGRADES,
    label:        "Spec upgrades",
    description:  "How new platform capabilities flow into this verse.",
    ownerMutable: false,
    ownerField:   "governance.specUpgrades",
    viewOnly:     true,
  },
  {
    id:           RORA_SURFACE_IDS.ADS,
    label:        "Ads posture",
    description:  "Whether ads surface in the verse. Currently never available.",
    ownerMutable: false,
    ownerField:   "governance.ads",
    viewOnly:     true,
  },
]);

function readSurfaceState(governance, surfaceId) {
  switch (surfaceId) {
    case RORA_SURFACE_IDS.MODERATION:
      return {
        active: isVerseModerationAssistEnabled(governance),
        rawValue: governance.moderation?.roraAssist || "off",
      };
    case RORA_SURFACE_IDS.INDEXING:
      return {
        active:    governance.roraCanIndex === true,
        requested: governance.roraCanIndex === true,
        rawValue:  governance.roraCanIndex === true,
      };
    case RORA_SURFACE_IDS.RECOMMENDATION:
      return {
        active:    governance.roraCanRecommend === true,
        requested: governance.roraCanRecommend === true,
        rawValue:  governance.roraCanRecommend === true,
      };
    case RORA_SURFACE_IDS.SPEC_UPGRADES:
      return {
        rawValue: governance.specUpgrades || "owner_approval",
      };
    case RORA_SURFACE_IDS.ADS:
      return {
        rawValue: governance.ads || "never",
        active:   governance.ads !== "never",
      };
    default:
      return { rawValue: null };
  }
}

// Derive the posture summary from the five surfaces.
// - light_touch       : moderation off, indexing off, recommendation off
// - standard          : moderation on, indexing/recommendation off
// - public_discoverable: moderation on, indexing on, recommendation on
// - custom            : any non-standard mix
function derivePostureSummary(governance) {
  const mod = isVerseModerationAssistEnabled(governance);
  const idx = governance.roraCanIndex === true;
  const rec = governance.roraCanRecommend === true;

  if (!mod && !idx && !rec) return RORA_POSTURE.LIGHT_TOUCH;
  if (mod && !idx && !rec)  return RORA_POSTURE.STANDARD;
  if (mod && idx && rec)    return RORA_POSTURE.PUBLIC_DISCOVERABLE;
  return RORA_POSTURE.CUSTOM;
}

const POSTURE_LABELS = Object.freeze({
  [RORA_POSTURE.LIGHT_TOUCH]:         "Light-touch",
  [RORA_POSTURE.STANDARD]:            "Standard",
  [RORA_POSTURE.PUBLIC_DISCOVERABLE]: "Public-discoverable",
  [RORA_POSTURE.CUSTOM]:              "Custom",
});

const POSTURE_DESCRIPTIONS = Object.freeze({
  [RORA_POSTURE.LIGHT_TOUCH]:         "You run this verse independently. Rora is not actively helping.",
  [RORA_POSTURE.STANDARD]:            "Rora moderates content. Discovery and recommendation are off.",
  [RORA_POSTURE.PUBLIC_DISCOVERABLE]: "Rora moderates, indexes, and recommends this verse.",
  [RORA_POSTURE.CUSTOM]:              "Mixed posture across Rora's surfaces.",
});

export function buildRoraAssistancePosture(rawGovernance) {
  const governance = normalizeVerseGovernance(rawGovernance || {});
  const surfaces   = SURFACE_DEFINITIONS.map((def) => ({
    ...def,
    state: readSurfaceState(governance, def.id),
  }));
  const summary = derivePostureSummary(governance);

  return {
    summary:            summary,
    summaryLabel:       POSTURE_LABELS[summary],
    summaryDescription: POSTURE_DESCRIPTIONS[summary],
    surfaces,
    governance,
  };
}

// What the owner can mutate directly (without Rora mediation).
export function listOwnerMutableRoraFields() {
  return SURFACE_DEFINITIONS
    .filter((s) => s.ownerMutable === true)
    .map((s) => s.ownerField);
}

// What the owner can only request (Rora applies).
export function listOwnerRequestableRoraFields() {
  return SURFACE_DEFINITIONS
    .filter((s) => s.requestOnly === true)
    .map((s) => s.ownerField);
}

// What the owner can only view.
export function listViewOnlyRoraFields() {
  return SURFACE_DEFINITIONS
    .filter((s) => s.viewOnly === true)
    .map((s) => s.ownerField);
}
