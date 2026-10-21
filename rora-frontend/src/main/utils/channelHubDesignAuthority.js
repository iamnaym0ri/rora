// Channel Hub Design Studio launch authority shared by Command and the Verse
// shell. The browser never reconstructs eligibility from role or recipe alone:
// it accepts only a server-issued descriptor matching the production contract
// binding known to this frontend build.

export const CHANNEL_HUB_DESIGN_STUDIO_BINDING = Object.freeze({
  archetypeKey: "chat_community",
  recipeKey: "channel_hub",
  recipeVersion: "1",
  contractSchemaVersion: "1.3.0",
  presentationCapabilityVersion: "1.1.0",
  contractHash: "sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c",
});

// The registered successor is selected only by an exact server-issued binding.
// Existing V1 and unbound instances retain their current authority.
export const CHANNEL_HUB_DESIGN_STUDIO_BINDING_V2 = Object.freeze({
  ...CHANNEL_HUB_DESIGN_STUDIO_BINDING,
  contractHash: "sha256:a6862aa5cf1f0f684f1bd6b70e288190a4421bbe9c487b2e4445d44e44a56ac1",
});

// Showcase's frozen production contract. The backend issues this exact
// binding after an eligible Showcase instance is explicitly bound; the browser
// must recognize the same bytes before it may surface or launch the Studio.
export const SHOWCASE_DESIGN_STUDIO_BINDING = Object.freeze({
  archetypeKey: "gallery_showcase",
  recipeKey: "showcase_wall",
  recipeVersion: "1",
  contractSchemaVersion: "1.3.0",
  presentationCapabilityVersion: "1.1.0",
  contractHash: "sha256:bc84f2ec375f25aeac1112de278345fc4b6d657265a5c9747d1fd3719c056936",
});

export const SHOWCASE_DESIGN_STUDIO_BINDING_V2 = Object.freeze({
  ...SHOWCASE_DESIGN_STUDIO_BINDING,
  contractHash: "sha256:430f7c8dfd590c13474f490ef674f3184ded4ed72d7ad6b3c9640e522fe50f1c",
});

// The Reader's real frozen contract, on the same terms. Two recipes now have
// one, so the authority is a REGISTRY rather than a single constant: a
// descriptor is exact when it matches one registered binding COMPLETELY, and
// there is no way for a Reader descriptor to satisfy a Channel Hub check or the
// reverse, because the recipe key is part of the binding being compared.
export const READER_DESIGN_STUDIO_BINDING = Object.freeze({
  archetypeKey: "editorial_journal",
  recipeKey: "reader",
  recipeVersion: "1",
  contractSchemaVersion: "1.3.0",
  presentationCapabilityVersion: "1.1.0",
  contractHash: "sha256:f2247ed40010bdde540b20ea1904167a672c802b67dfa4ee00533989cd244ed9",
});

export const READER_DESIGN_STUDIO_BINDING_V2 = Object.freeze({
  archetypeKey: "editorial_journal",
  recipeKey: "reader",
  recipeVersion: "1",
  contractSchemaVersion: "1.3.0",
  presentationCapabilityVersion: "1.1.0",
  contractHash: "sha256:bee5d89ae4206f2cd0b6fd4e3d9fa35899dedcab15ea22b06f1ca30f76442d25",
});

const DESIGN_STUDIO_BINDINGS = Object.freeze([
  CHANNEL_HUB_DESIGN_STUDIO_BINDING,
  CHANNEL_HUB_DESIGN_STUDIO_BINDING_V2,
  SHOWCASE_DESIGN_STUDIO_BINDING,
  SHOWCASE_DESIGN_STUDIO_BINDING_V2,
  READER_DESIGN_STUDIO_BINDING_V2,
  READER_DESIGN_STUDIO_BINDING,
]);

const BINDING_KEYS = Object.freeze(Object.keys(CHANNEL_HUB_DESIGN_STUDIO_BINDING));

function canonicalVerseId(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? value
    : null;
}

function matchesBinding(binding, expected) {
  return Object.keys(binding).length === BINDING_KEYS.length
    && BINDING_KEYS.every((key) => binding[key] === expected[key]);
}

function exactBinding(binding) {
  if (!binding || typeof binding !== "object" || Array.isArray(binding)) return false;
  return DESIGN_STUDIO_BINDINGS.some((expected) => matchesBinding(binding, expected));
}

/** The registered binding for a recipe key, or null if that recipe has none. */
export function designStudioBindingForRecipe(recipeKey) {
  const key = String(recipeKey || "").trim().toLowerCase();
  return DESIGN_STUDIO_BINDINGS.find((binding) => binding.recipeKey === key) || null;
}

function sameBinding(left, right) {
  return !!left && !!right && BINDING_KEYS.every((key) => left[key] === right[key]);
}

export function isExactDesignStudioDescriptor(descriptor, verseId) {
  const expectedVerseId = canonicalVerseId(verseId);
  const descriptorVerseId = canonicalVerseId(descriptor?.intent?.verseId);
  return expectedVerseId !== null
    && descriptorVerseId === expectedVerseId
    && descriptor?.status === "available"
    && descriptor?.owner === "design_studio"
    && descriptor?.intent?.type === "OPEN_DESIGN_STUDIO"
    && exactBinding(descriptor?.binding);
}

export function createDesignStudioRuntimeLaunch({ descriptor, commandDescriptor, verseId }) {
  const numericVerseId = canonicalVerseId(verseId);
  if (
    numericVerseId === null
    || !isExactDesignStudioDescriptor(descriptor, numericVerseId)
    || !isExactDesignStudioDescriptor(commandDescriptor, numericVerseId)
    || !sameBinding(commandDescriptor.binding, descriptor.binding)
  ) {
    return null;
  }
  return Object.freeze({
    descriptor,
    canonicalVerseId: numericVerseId,
  });
}

// Overlay state is generation-scoped. A launch created for one Verse becomes
// unusable as soon as the current resolved Verse coordinate changes.
export function resolveDesignStudioRuntimeVerseId({ currentVerseId, launchVerseId }) {
  const current = canonicalVerseId(currentVerseId);
  const launched = canonicalVerseId(launchVerseId);
  return current !== null && launched === current ? current : null;
}

/**
 * The legacy design sheet is retired for a recipe instance only when that exact
 * instance is BOUND — never merely because the recipe now has a contract.
 *
 * That is the whole transition rule, and it is what keeps an unbound archive
 * safe: a Reader that has not been stamped keeps its existing legacy design
 * route untouched, and a Reader that HAS been stamped stops advertising a
 * second, weaker design surface alongside the real one. There is never a moment
 * where both are offered as alternate truth.
 */
export function isLegacyRecipeDesignRetired({ recipeKey, descriptor, verseId }) {
  const binding = designStudioBindingForRecipe(recipeKey);
  return Boolean(binding)
    && isExactDesignStudioDescriptor(descriptor, verseId)
    && descriptor?.binding?.recipeKey === binding.recipeKey;
}

/** Retained name — Channel Hub call sites are unchanged. */
export function isLegacyChannelHubDesignRetired({ recipeKey, descriptor, verseId }) {
  return String(recipeKey || "").trim().toLowerCase() === "channel_hub"
    && isLegacyRecipeDesignRetired({ recipeKey, descriptor, verseId });
}

const LEGACY_DESIGN_INTENTS = new Set([
  "OPEN_DESIGN_CUSTOMIZE_SHEET",
  "RESET_DESIGN_TO_DEFAULT",
]);

/**
 * Intent-level authority gate for stale command inventories, drawers and
 * already-materialized overlays. UI visibility is deliberately not trusted.
 */
export function isLegacyRecipeDesignIntentRetired({
  intentType,
  recipeKey,
  descriptor,
  verseId,
}) {
  return LEGACY_DESIGN_INTENTS.has(String(intentType || ""))
    && isLegacyRecipeDesignRetired({ recipeKey, descriptor, verseId });
}

/** Retained name — Channel Hub call sites are unchanged. */
export function isLegacyChannelHubDesignIntentRetired({
  intentType,
  recipeKey,
  descriptor,
  verseId,
}) {
  return LEGACY_DESIGN_INTENTS.has(String(intentType || ""))
    && isLegacyChannelHubDesignRetired({ recipeKey, descriptor, verseId });
}

export const __testables = Object.freeze({ canonicalVerseId, exactBinding, sameBinding });
