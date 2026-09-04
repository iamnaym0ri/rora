// Intelligence Core — the model / capability registry.
//
// EVERY capability fact in this file is sourced from something this repository
// PROVED with a real call, or from an installed SDK's own type declarations.
// None of it is recalled from general knowledge about these models, because the
// governing brief forbids that and because the recon found three separate
// incidents where an assumed provider shape was wrong in production.
//
// Provenance is recorded per entry. An entry with no provenance is a guess, and
// a guess in a capability registry is a paid failure waiting for a deploy.
//
// Models NOT listed here still run. See `unknownCapabilities()` — the Observer
// tier models arrive from environment variables this checkout has never seen,
// and refusing the unmeasured would convert missing data into an outage.

import { unknownCapabilities } from "./capabilities.mjs";

const ANTHROPIC_UNSUPPORTED_SCHEMA_KEYWORDS = Object.freeze([
  // PROVEN, twice, by live 400s recorded in-tree:
  //   controlPlaneArch/intelligence.js:182-205  — minimum / maximum / maxItems
  //   verseArch/aestheticNaming/…:67-80         — maxItems on an array
  "minimum", "maximum", "maxItems",
]);

// Usage dimensions Anthropic's INSTALLED SDK declares (@anthropic-ai/sdk
// 0.117.1, resources/messages/messages.d.ts). Read from the dependency on disk,
// not from memory.
const ANTHROPIC_USAGE_DIMENSIONS = Object.freeze([
  "input", "cachedInput", "cacheWrite5m", "cacheWrite1h", "output", "reasoning",
]);
const ANTHROPIC_SERVICE_TIERS = Object.freeze(["standard", "priority", "batch"]);

const MODELS = Object.freeze([
  {
    provider: "anthropic",
    id: "claude-opus-5",
    // Provenance: the seam's DEFAULT_MODEL (modelProvider.mjs:31) — the model
    // every translation call has run on in production.
    provenance: "repo: modelProvider.mjs:31 (active default); SDK types for usage/tiers",
    capabilities: Object.freeze({
      known: true,
      structuredOutput: true, strictSchema: true, vision: false,
      // PROVEN by exclusion: the seam sends `effort` to every non-Haiku model
      // and translation has run this way in production. The exact ceiling of
      // accepted levels is NOT proven, so the three the code actually sends
      // are listed and nothing wider is claimed.
      reasoningEfforts: Object.freeze(["low", "high", "max"]),
      maxOutputTokens: null,        // UNPROVEN — see note below
      usageDimensions: ANTHROPIC_USAGE_DIMENSIONS,
      serviceTiers: ANTHROPIC_SERVICE_TIERS,
      storageControl: false,        // no store flag on the Messages API
      unsupportedSchemaKeywords: ANTHROPIC_UNSUPPORTED_SCHEMA_KEYWORDS,
    }),
  },
  {
    provider: "anthropic",
    id: "claude-haiku-4-5-20251001",
    // Provenance: CALL_MODEL_DEFAULT for naming (modelProvider.mjs:139).
    provenance: "repo: modelProvider.mjs:139 (naming default); :118-129 (effort 400)",
    capabilities: Object.freeze({
      known: true,
      structuredOutput: true, strictSchema: true, vision: true,
      // PROVEN REFUSAL. The seam records a live 400: "This model does not
      // support the effort parameter." An empty list is a measured fact, and it
      // is why aesthetic naming's `effort: "low"` has never reached the wire.
      reasoningEfforts: Object.freeze([]),
      maxOutputTokens: null,
      usageDimensions: ANTHROPIC_USAGE_DIMENSIONS,
      serviceTiers: ANTHROPIC_SERVICE_TIERS,
      storageControl: false,
      unsupportedSchemaKeywords: ANTHROPIC_UNSUPPORTED_SCHEMA_KEYWORDS,
    }),
  },
]);

// `maxOutputTokens: null` above is deliberate and load-bearing. The repository
// proves the ceilings Rora REQUESTS (2k/4k/16k, 400, 1.5k/3k/5k) but never
// proves a model's maximum, because no call has ever been refused for asking
// too much. Writing a number here would be inventing the one fact the preflight
// would then enforce. It stays null until a live proof supplies it.

const BY_KEY = new Map(MODELS.map((m) => [`${m.provider}:${m.id}`, m]));

export function modelEntry(provider, id) {
  return BY_KEY.get(`${provider}:${id}`) || null;
}

export function capabilitiesForModel(provider, id) {
  const entry = modelEntry(provider, id);
  return entry ? entry.capabilities : unknownCapabilities();
}

export function isRegisteredModel(provider, id) {
  return BY_KEY.has(`${provider}:${id}`);
}

export function listModels() {
  return MODELS;
}

/** Bumped whenever a capability fact changes, and snapshotted onto every call. */
export const CAPABILITY_REVISION = "2026-09-04.1";
