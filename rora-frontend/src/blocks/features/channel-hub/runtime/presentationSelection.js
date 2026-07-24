// Phase 4A-R3B — the single frontend presentation decision.
// The backend owns rollout/global-kill resolution and exposes only the public
// resolved key. This module deliberately knows nothing about runtime_flags,
// builder config, templates, roles, or URL state.

export const CHANNEL_HUB_PUBLIC_PRESENTATION = Object.freeze({
  LEGACY: "channel_hub_legacy",
  SWITCHBOARD_V2: "channel_hub_switchboard_v2",
});

export const CHANNEL_HUB_PRESENTATION_FAMILY = Object.freeze({
  LEGACY: "legacy",
  SWITCHBOARD: "switchboard",
});

export function selectChannelHubPresentation({
  blockMode,
  recipeKey,
  presentationKey,
} = {}) {
  const eligible = blockMode === "self_verse" && recipeKey === "channel_hub";
  if (!eligible) {
    return Object.freeze({ family: CHANNEL_HUB_PRESENTATION_FAMILY.LEGACY, diagnostic: null });
  }
  if (presentationKey === CHANNEL_HUB_PUBLIC_PRESENTATION.SWITCHBOARD_V2) {
    return Object.freeze({ family: CHANNEL_HUB_PRESENTATION_FAMILY.SWITCHBOARD, diagnostic: null });
  }
  const diagnostic = presentationKey == null || presentationKey === ""
    ? "public_value_unavailable"
    : presentationKey === CHANNEL_HUB_PUBLIC_PRESENTATION.LEGACY
      ? "legacy_selected"
      : "unknown_public_value";
  return Object.freeze({ family: CHANNEL_HUB_PRESENTATION_FAMILY.LEGACY, diagnostic });
}
