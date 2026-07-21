// Channel Hub Switchboard presentation selection (Phase 4A-R1A).
//
// Presentation rollout is operational recipe-instance metadata. It is not
// canonical owner configuration and it never changes recipe identity, layout
// profiles, or live Channel Hub data.

export const CHANNEL_HUB_RECIPE_KEY = "channel_hub";

export const CHANNEL_HUB_PRESENTATION = Object.freeze({
  LEGACY: "channel_hub_legacy",
  SWITCHBOARD_V2: "channel_hub_switchboard_v2",
});

export const CHANNEL_HUB_PERSISTED_PRESENTATION = Object.freeze({
  SWITCHBOARD_V2: "switchboard_v2",
});

export const CHANNEL_HUB_PRESENTATION_ENV_KEY =
  "CHANNEL_HUB_SWITCHBOARD_ENABLED";

export const CHANNEL_HUB_PRESENTATION_OPERATOR = Object.freeze({
  type: "system",
  purpose: "channel_hub_presentation_rollout",
});

function safeObject(value) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value
    : null;
}

function envOn(value) {
  const normalized = String(value ?? "").trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "on";
}

export function channelHubSwitchboardEnabled(env = process.env) {
  return envOn(env?.[CHANNEL_HUB_PRESENTATION_ENV_KEY]);
}

export function channelHubPresentationFlagsSnapshot(env = process.env) {
  return Object.freeze({
    switchboardEnabled: channelHubSwitchboardEnabled(env),
    safeDefault: CHANNEL_HUB_PRESENTATION.LEGACY,
  });
}

export function isActiveChannelHubRecipeInstance(instance) {
  return !!instance
    && String(instance.status || "") === "active"
    && String(instance.recipe_key || "") === CHANNEL_HUB_RECIPE_KEY;
}

export function readPersistedChannelHubPresentation(runtimeFlags) {
  const flags = safeObject(runtimeFlags);
  const presentation = safeObject(flags?.presentation);
  const value = presentation?.channel_hub;
  return value === CHANNEL_HUB_PERSISTED_PRESENTATION.SWITCHBOARD_V2
    ? value
    : null;
}

// Returns null for lanes that are not an active Channel Hub recipe instance.
// Callers must leave those lanes on their existing behavior.
export function resolveChannelHubPresentation({
  instance,
  switchboardEnabled = channelHubSwitchboardEnabled(),
} = {}) {
  if (!isActiveChannelHubRecipeInstance(instance)) return null;
  if (switchboardEnabled !== true) return CHANNEL_HUB_PRESENTATION.LEGACY;

  return readPersistedChannelHubPresentation(instance.runtime_flags)
    === CHANNEL_HUB_PERSISTED_PRESENTATION.SWITCHBOARD_V2
    ? CHANNEL_HUB_PRESENTATION.SWITCHBOARD_V2
    : CHANNEL_HUB_PRESENTATION.LEGACY;
}

export function projectRecipeStatePresentation(instance, options = {}) {
  const presentationKey = resolveChannelHubPresentation({ instance, ...options });
  return presentationKey ? { presentationKey } : { presentationKey: null };
}

// Public compatibility projection. Operational flags and large source snapshots
// are deliberately absent; new internal fields also remain absent by default.
export function summarizeRecipeInstanceForPublic(instance, extras = {}) {
  if (!instance) return null;
  return {
    id:                    instance.id,
    verse_id:              instance.verse_id,
    archetype_key:         instance.archetype_key,
    recipe_key:            instance.recipe_key,
    variant_key:           instance.variant_key || null,
    mode_key:              instance.mode_key || null,
    starter_key:           instance.starter_key || null,
    recipe_version:        instance.recipe_version || "1",
    catalog_version:       instance.catalog_version || null,
    compiled_recipe_hash:  instance.compiled_recipe_hash || null,
    status:                instance.status || "active",
    created_at:            instance.created_at || null,
    updated_at:            instance.updated_at || null,
    design_profile:        safeObject(instance.design_profile) || {},
    drift_state:           safeObject(instance.drift_state) || {},
    rooms_seeded:          Number.isFinite(extras?.seededRoomCount)
      ? extras.seededRoomCount
      : null,
    channels_seeded:       Number.isFinite(extras?.seededChannelCount)
      ? extras.seededChannelCount
      : null,
  };
}

// Pure runtime_flags update used by the operational writer. The input object is
// never mutated. Clearing removes only this recipe's key and retains any sibling
// presentation metadata and all unrelated operational keys.
export function nextChannelHubPresentationRuntimeFlags({
  runtimeFlags,
  operation,
  value = null,
} = {}) {
  const flags = safeObject(runtimeFlags);
  if (!flags) {
    const error = new Error("runtime_flags must be a JSON object");
    error.code = "runtime_flags_malformed";
    throw error;
  }

  if (operation !== "set" && operation !== "clear") {
    const error = new Error("operation must be set or clear");
    error.code = "presentation_operation_invalid";
    throw error;
  }
  if (
    operation === "set"
    && value !== CHANNEL_HUB_PERSISTED_PRESENTATION.SWITCHBOARD_V2
  ) {
    const error = new Error("unsupported Channel Hub presentation value");
    error.code = "presentation_value_invalid";
    throw error;
  }

  const next = { ...flags };
  const currentPresentation = safeObject(flags.presentation) || {};

  if (operation === "set") {
    next.presentation = {
      ...currentPresentation,
      channel_hub: value,
    };
  } else {
    const presentation = { ...currentPresentation };
    delete presentation.channel_hub;
    if (Object.keys(presentation).length > 0) next.presentation = presentation;
    else delete next.presentation;
  }

  return next;
}
