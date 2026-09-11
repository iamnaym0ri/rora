// Channel Hub canonical presentation contract (Phase 4A-R7C).
//
// Recipe identity is the only presentation authority. Persisted runtime flags,
// environment values, operators, roles, and client input cannot select a
// historical Channel Hub renderer.

export const CHANNEL_HUB_RECIPE_KEY = "channel_hub";

export const CHANNEL_HUB_CANONICAL_PRESENTATION =
  "channel_hub_switchboard_v2";

export const CHANNEL_HUB_PRESENTATION = Object.freeze({
  SWITCHBOARD_V2: CHANNEL_HUB_CANONICAL_PRESENTATION,
});

function safeObject(value) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value
    : null;
}

// verse_recipe_instances is a Self-Verse persistence boundary. Returning null
// for every non-active/non-Channel-Hub row preserves pinned-legacy,
// predefined, inactive, and other-recipe behavior at their existing owners.
export function isActiveChannelHubRecipeInstance(instance) {
  return !!instance
    && String(instance.status || "") === "active"
    && String(instance.recipe_key || "") === CHANNEL_HUB_RECIPE_KEY;
}

// Returns null for lanes that are not an active Channel Hub recipe instance.
// Eligible instances always resolve from repository-owned recipe identity.
export function resolveChannelHubPresentation({ instance } = {}) {
  return isActiveChannelHubRecipeInstance(instance)
    ? CHANNEL_HUB_CANONICAL_PRESENTATION
    : null;
}

export function projectRecipeStatePresentation(instance) {
  const presentationKey = resolveChannelHubPresentation({ instance });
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
