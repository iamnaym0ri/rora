// Phase 4A-R7C — the single frontend Channel Hub presentation decision.
// The backend exposes one repository-canonical public key. This module knows
// nothing about historical runtime flags, environment values, roles, URL
// state, storage, or owner preferences.

export const CHANNEL_HUB_PUBLIC_PRESENTATION = Object.freeze({
  SWITCHBOARD_V2: "channel_hub_switchboard_v2",
});

export const CHANNEL_HUB_PRESENTATION_FAMILY = Object.freeze({
  EXISTING: "existing",
  SWITCHBOARD: "switchboard",
  UNAVAILABLE: "unavailable",
});

export function selectChannelHubPresentation({
  blockMode,
  recipeKey,
  presentationKey,
  presentationStatus = null,
} = {}) {
  const eligible = blockMode === "self_verse" && recipeKey === "channel_hub";
  if (!eligible) {
    return Object.freeze({
      family: CHANNEL_HUB_PRESENTATION_FAMILY.EXISTING,
      diagnostic: null,
    });
  }
  if (presentationKey === CHANNEL_HUB_PUBLIC_PRESENTATION.SWITCHBOARD_V2) {
    return Object.freeze({
      family: CHANNEL_HUB_PRESENTATION_FAMILY.SWITCHBOARD,
      diagnostic: null,
    });
  }
  const loading = ["idle", "loading", "refreshing"].includes(presentationStatus);
  return Object.freeze({
    family: CHANNEL_HUB_PRESENTATION_FAMILY.UNAVAILABLE,
    diagnostic: loading
      ? "canonical_presentation_loading"
      : presentationStatus === "unavailable"
        ? "canonical_presentation_unavailable"
        : presentationKey == null || presentationKey === ""
          ? "canonical_public_value_missing"
          : "canonical_public_value_invalid",
  });
}
