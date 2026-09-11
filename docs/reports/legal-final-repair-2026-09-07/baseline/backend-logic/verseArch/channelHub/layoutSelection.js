// Channel Hub structural layout selection — the server-side authority.
//
// A Channel Hub layout is STRUCTURAL configuration: it decides the arrangement
// of the recipe's own surfaces. It is NOT a Design Studio visual property, it is
// not part of any Shape Contract, and it never travels through presentation
// overrides. Every layout consumes the exact same Design Studio projection,
// permissions, message/membership/moderation authorities and Command launcher
// as the canonical arrangement.
//
// This module is the ONLY place the server decides which layout a Verse has. It
// is deliberately free of I/O: no supabase client, no environment read, no
// request object, no logger. It is pure data + pure functions so the create
// boundary, the recipe-state projection and the contract tests can all share one
// vocabulary.
//
// Durable home (no migration, no new table, no new RPC):
//   verse_recipe_instances.runtime_flags.channelHub.layoutId
// `runtime_flags` is an existing jsonb column that the existing atomic creation
// RPC (`create_verse_with_recipe_instance`) already persists in the SAME
// transaction that writes the Verse, and whose sibling namespaces are already
// preserved by the Design Studio binding lifecycle writer.
//
// Compatibility: an absent value resolves to the canonical Switchboard, so every
// Verse created before this coordinate existed keeps rendering exactly as it
// does today. A present-but-unregistered value NEVER crosses the HTTP boundary
// verbatim — it is projected as one bounded constant that no frontend registry
// knows, which makes the client fail closed onto its typed unavailable surface
// instead of selecting an arbitrary root.

export const CHANNEL_HUB_LAYOUT_ARCHETYPE_KEY = "chat_community";
export const CHANNEL_HUB_LAYOUT_RECIPE_KEY = "channel_hub";
export const CHANNEL_HUB_LAYOUT_RECIPE_VERSION = "1";

export const CHANNEL_HUB_LAYOUT = Object.freeze({
  SWITCHBOARD: "channel_hub.layout.switchboard.v1",
  STAGE_RAIL: "channel_hub.layout.stage_forward_rail.v1",
  COMMUNITY_MAP: "channel_hub.layout.community_map.v1",
});

export const CHANNEL_HUB_CANONICAL_LAYOUT = CHANNEL_HUB_LAYOUT.SWITCHBOARD;

// Projected in place of a stored value that is present but not registered. It is
// intentionally NOT a member of the allowlist, so the frontend registry refuses
// it and renders the existing typed presentation-unavailable surface. Keeping it
// constant means an attacker-controlled durable string can never reach a client.
export const CHANNEL_HUB_LAYOUT_UNRECOGNIZED = "channel_hub.layout.unrecognized";

// The one runtime-flags coordinate. Namespaced so it sits beside — and never
// collides with — the existing `designStudio` namespace on the same row.
export const CHANNEL_HUB_LAYOUT_FLAG_NAMESPACE = "channelHub";
export const CHANNEL_HUB_LAYOUT_FLAG_KEY = "layoutId";

// User-facing metadata. The frontend keeps its own hardcoded copy (it must not
// trust a label merely because the server sent it); `tests/channelHubLayoutSelectionContract.mjs`
// asserts the two cannot diverge.
export const CHANNEL_HUB_LAYOUT_ENTRIES = Object.freeze([
  Object.freeze({
    id: CHANNEL_HUB_LAYOUT.SWITCHBOARD,
    label: "Switchboard",
    summary: "Balanced community wall and conversation stage.",
    intent: "Suits a community where browsing and talking matter equally \u2014 people arrive, "
      + "look around the wall, then join a conversation. Prefer it when several channels are "
      + "active and no single one is the heart of the place.",
    canonical: true,
  }),
  Object.freeze({
    id: CHANNEL_HUB_LAYOUT.STAGE_RAIL,
    label: "Stage Forward Rail",
    summary: "Conversation-forward layout with a compact navigation rail.",
    intent: "Suits a community that is really one ongoing conversation \u2014 a small group, a "
      + "support space, a team \u2014 where people come to talk rather than to browse. Prefer it "
      + "when one channel carries most of the life of the place, or when messages arrive faster "
      + "than anyone reads a wall.",
    canonical: false,
  }),
  Object.freeze({
    id: CHANNEL_HUB_LAYOUT.COMMUNITY_MAP,
    label: "Community Map",
    summary: "Spatial community overview with a summoned conversation stage.",
    intent: "Suits a community with many distinct areas people move between \u2014 a large space, "
      + "or one organised by topic, region or interest rather than by chronology. Prefer it when "
      + "the shape of the community is itself worth showing, and a newcomer's first question is "
      + "\"where do I belong here?\" rather than \"what is being said right now?\".",
    canonical: false,
  }),
]);

const ALLOWED_LAYOUT_IDS = Object.freeze(CHANNEL_HUB_LAYOUT_ENTRIES.map((entry) => entry.id));
const ALLOWED_LAYOUT_ID_SET = new Set(ALLOWED_LAYOUT_IDS);

// The exact bounded semantic form every registered id takes. A path, a module
// specifier, a CSS class, a URL, a filename or an oversized blob cannot match it
// even before the allowlist is consulted.
const LAYOUT_ID_SHAPE = /^channel_hub\.layout\.[a-z0-9_]{1,48}\.v[0-9]{1,3}$/;
const MAX_LAYOUT_ID_LENGTH = 96;

export function channelHubLayoutIds() {
  return ALLOWED_LAYOUT_IDS.slice();
}

export function isRegisteredChannelHubLayout(value) {
  return typeof value === "string" && ALLOWED_LAYOUT_ID_SET.has(value);
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// Identity gate. A layout belonging to this recipe can only ever be applied to
// this recipe, at this version.
export function isChannelHubLayoutIdentity({ archetypeKey, recipeKey, recipeVersion } = {}) {
  return String(archetypeKey || "").trim() === CHANNEL_HUB_LAYOUT_ARCHETYPE_KEY
    && String(recipeKey || "").trim() === CHANNEL_HUB_LAYOUT_RECIPE_KEY
    && String(recipeVersion == null || recipeVersion === "" ? CHANNEL_HUB_LAYOUT_RECIPE_VERSION : recipeVersion).trim()
      === CHANNEL_HUB_LAYOUT_RECIPE_VERSION;
}

export const CHANNEL_HUB_LAYOUT_ERROR = Object.freeze({
  NOT_A_STRING: "channel_hub_layout_must_be_a_string",
  MALFORMED: "channel_hub_layout_is_malformed",
  UNKNOWN: "channel_hub_layout_is_not_registered",
  WRONG_RECIPE: "channel_hub_layout_requires_the_channel_hub_recipe",
});

/**
 * Authoritative validation for a CLIENT-SUPPLIED layout selection at the
 * creation boundary. The browser may offer the three registered choices; this
 * function is what actually decides.
 *
 * Rules (brief §3.3):
 *   · absent / empty selection      -> canonical Switchboard, for compatibility;
 *   · a non-Channel-Hub recipe that supplies ANY layout -> rejected outright,
 *     so a layout can never be smuggled onto another recipe;
 *   · a non-string, oversized, or non-semantic value -> rejected (never a path,
 *     module name, CSS class or component import);
 *   · anything outside the exact allowlist -> rejected;
 *   · a non-Channel-Hub recipe with no selection -> `layoutId: null` (the field
 *     simply does not exist for that recipe).
 *
 * @returns {{ ok: true, layoutId: string|null } | { ok: false, code: string, message: string }}
 */
export function validateChannelHubLayoutSelection({
  archetypeKey,
  recipeKey,
  recipeVersion,
  requestedLayoutId,
} = {}) {
  const eligible = isChannelHubLayoutIdentity({ archetypeKey, recipeKey, recipeVersion });
  const absent = requestedLayoutId === undefined
    || requestedLayoutId === null
    || requestedLayoutId === "";

  if (!eligible) {
    if (absent) return { ok: true, layoutId: null };
    return {
      ok: false,
      code: CHANNEL_HUB_LAYOUT_ERROR.WRONG_RECIPE,
      message: "A Channel Hub layout can only be selected for the Channel Hub recipe.",
    };
  }

  if (absent) return { ok: true, layoutId: CHANNEL_HUB_CANONICAL_LAYOUT };

  if (typeof requestedLayoutId !== "string") {
    return {
      ok: false,
      code: CHANNEL_HUB_LAYOUT_ERROR.NOT_A_STRING,
      message: "The selected layout is not a recognized layout.",
    };
  }
  if (requestedLayoutId.length > MAX_LAYOUT_ID_LENGTH || !LAYOUT_ID_SHAPE.test(requestedLayoutId)) {
    return {
      ok: false,
      code: CHANNEL_HUB_LAYOUT_ERROR.MALFORMED,
      message: "The selected layout is not a recognized layout.",
    };
  }
  if (!ALLOWED_LAYOUT_ID_SET.has(requestedLayoutId)) {
    return {
      ok: false,
      code: CHANNEL_HUB_LAYOUT_ERROR.UNKNOWN,
      message: "The selected layout is not a recognized layout.",
    };
  }
  return { ok: true, layoutId: requestedLayoutId };
}

/**
 * The server-derived runtime-flags contribution for a NEW recipe instance. It
 * mirrors `defaultDesignStudioRuntimeFlagsForRecipeInstance`'s posture exactly:
 * an empty object for every lane that is outside the rule, so merging it is
 * always safe and never invents a namespace.
 */
export function channelHubLayoutRuntimeFlags({
  archetypeKey,
  recipeKey,
  recipeVersion,
  layoutId,
  instanceStatus,
  isPredefined,
  isSynthetic,
} = {}) {
  if (
    isPredefined === true
    || isSynthetic === true
    || instanceStatus !== "active"
    || !isChannelHubLayoutIdentity({ archetypeKey, recipeKey, recipeVersion })
    || !isRegisteredChannelHubLayout(layoutId)
  ) {
    return {};
  }
  return {
    [CHANNEL_HUB_LAYOUT_FLAG_NAMESPACE]: { [CHANNEL_HUB_LAYOUT_FLAG_KEY]: layoutId },
  };
}

// Read side. `instance` is a `verse_recipe_instances` row.
export function isActiveChannelHubLayoutInstance(instance) {
  return !!instance
    && String(instance.status || "") === "active"
    && String(instance.recipe_key || "") === CHANNEL_HUB_LAYOUT_RECIPE_KEY;
}

/**
 * Fail-closed resolution of the DURABLE value.
 *
 *   not a Channel Hub instance -> null    (the coordinate does not apply)
 *   no stored value            -> canonical Switchboard (compatibility)
 *   a registered value         -> that value
 *   anything else              -> CHANNEL_HUB_LAYOUT_UNRECOGNIZED
 *
 * The last case deliberately does NOT fall back to canonical: silently repairing
 * a corrupted durable value would hide the fault. It also deliberately does not
 * echo the stored bytes.
 */
export function resolveChannelHubLayoutSelection({ instance } = {}) {
  if (!isActiveChannelHubLayoutInstance(instance)) return null;
  const flags = isPlainObject(instance.runtime_flags) ? instance.runtime_flags : null;
  const scope = flags && isPlainObject(flags[CHANNEL_HUB_LAYOUT_FLAG_NAMESPACE])
    ? flags[CHANNEL_HUB_LAYOUT_FLAG_NAMESPACE]
    : null;
  const stored = scope ? scope[CHANNEL_HUB_LAYOUT_FLAG_KEY] : undefined;
  if (stored === undefined || stored === null || stored === "") return CHANNEL_HUB_CANONICAL_LAYOUT;
  if (isRegisteredChannelHubLayout(stored)) return stored;
  return CHANNEL_HUB_LAYOUT_UNRECOGNIZED;
}

export function projectRecipeStateLayout(instance) {
  const layoutKey = resolveChannelHubLayoutSelection({ instance });
  return { layoutKey: layoutKey || null };
}
