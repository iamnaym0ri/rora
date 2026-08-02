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

const BINDING_KEYS = Object.freeze(Object.keys(CHANNEL_HUB_DESIGN_STUDIO_BINDING));

function canonicalVerseId(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? value
    : null;
}

function exactBinding(binding) {
  if (!binding || typeof binding !== "object" || Array.isArray(binding)) return false;
  return Object.keys(binding).length === BINDING_KEYS.length
    && BINDING_KEYS.every((key) => binding[key] === CHANNEL_HUB_DESIGN_STUDIO_BINDING[key]);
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

export function isLegacyChannelHubDesignRetired({ recipeKey, descriptor, verseId }) {
  return String(recipeKey || "").trim().toLowerCase() === "channel_hub"
    && isExactDesignStudioDescriptor(descriptor, verseId);
}

const LEGACY_CHANNEL_HUB_DESIGN_INTENTS = new Set([
  "OPEN_DESIGN_CUSTOMIZE_SHEET",
  "RESET_DESIGN_TO_DEFAULT",
]);

/**
 * Intent-level authority gate for stale command inventories, drawers and
 * already-materialized overlays. UI visibility is deliberately not trusted.
 */
export function isLegacyChannelHubDesignIntentRetired({
  intentType,
  recipeKey,
  descriptor,
  verseId,
}) {
  return LEGACY_CHANNEL_HUB_DESIGN_INTENTS.has(String(intentType || ""))
    && isLegacyChannelHubDesignRetired({ recipeKey, descriptor, verseId });
}

export const __testables = Object.freeze({ canonicalVerseId, exactBinding, sameBinding });
