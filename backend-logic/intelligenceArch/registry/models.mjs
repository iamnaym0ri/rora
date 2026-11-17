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

// OpenAI reports one cache-write figure rather than Anthropic's TTL split, so
// cacheWrite1h is absent rather than invented.
const OPENAI_USAGE_DIMENSIONS = Object.freeze([
  "input", "cachedInput", "cacheWrite5m", "output", "reasoning",
]);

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
    id: "claude-opus-5-5",
    // Release 2.2.19g: Verse setup moves to the Claude API on Claude Opus 5.5,
    // the current Opus (successor to claude-opus-5, same 1M context, 128K output
    // and tokenizer). Facts from Anthropic's model documentation (Claude API
    // skill, model table cached 2026-11-03): structured outputs via
    // output_config.format; effort low/medium/high/xhigh/max (default medium);
    // thinking cannot be disabled and temperature/top_p/top_k are refused, none
    // of which this adapter sends.
    // Live proof, 17 Nov 2026 (release 2.2.19h, after the owner set a new production key): two assemblies through
    // the real planner with the production key, every step on this model at high effort (recipe, structure,
    // framing, overrides: all four schemas parsed; 18.8 s and 14.0 s; no fallback); the 1-hour prompt cache was
    // written by the first and read by the second (about 7K tokens per step). Then the B2 eval
    // (scripts/intelligence/assemblyEval2219g.mjs, 36 cases): configs A and B, 0 errors, 0 schema failures,
    // 0 fallbacks.
    provenance: "Anthropic model docs (2026-11-03 model table); live proof 2026-11-17: 2 planner assemblies + B2 eval 72 runs, all four Verse setup schemas OK",
    capabilities: Object.freeze({
      known: true,
      structuredOutput: true, strictSchema: true,
      // Not claimed until a Rora call proves it (setup sends text only anyway).
      vision: false,
      reasoningEfforts: Object.freeze(["low", "medium", "high", "xhigh", "max"]),
      maxOutputTokens: null,
      usageDimensions: ANTHROPIC_USAGE_DIMENSIONS,
      serviceTiers: ANTHROPIC_SERVICE_TIERS,
      storageControl: false,
      unsupportedSchemaKeywords: ANTHROPIC_UNSUPPORTED_SCHEMA_KEYWORDS,
      // Release 2.2.19g: a safety-classifier decline is retried server-side on the model Anthropic recommends
      // for that category (beta server-side-fallback-2026-07-01, fallbacks "default"). The adapter prices
      // every attempt from usage.iterations, at the rates of the model that ran it.
      refusalFallback: "default",
    }),
  },
  {
    provider: "anthropic",
    id: "claude-sonnet-5-5",
    // Release 2.2.19g: the current Sonnet, a candidate for Verse assembly's writing and fine-tuning steps
    // (brief B2). Same request surface as claude-opus-5-5 for what this adapter sends: structured outputs via
    // output_config.format, effort low..max (default high), no disabled thinking, no temperature.
    // Live proof, 17 Nov 2026 (release 2.2.19h): the B2 eval with the production key, 36 cases each in config B
    // (this model for overrides and framing at medium effort) and config C (every step on this model at medium):
    // 0 errors, 0 schema failures, 0 fallbacks.
    provenance: "Anthropic model docs (2026-11-03 model table); live proof 2026-11-17: B2 eval 72 runs (overrides/framing in B, every step in C), all schemas OK",
    capabilities: Object.freeze({
      known: true,
      structuredOutput: true, strictSchema: true,
      vision: false,
      reasoningEfforts: Object.freeze(["low", "medium", "high", "xhigh", "max"]),
      maxOutputTokens: null,
      usageDimensions: ANTHROPIC_USAGE_DIMENSIONS,
      serviceTiers: ANTHROPIC_SERVICE_TIERS,
      storageControl: false,
      unsupportedSchemaKeywords: ANTHROPIC_UNSUPPORTED_SCHEMA_KEYWORDS,
      refusalFallback: "default",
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
  {
    provider: "anthropic",
    id: "claude-sonnet-5",
    // Provenance: in live production use — the operator routes
    // translation.structure, translation.framing and observability.reasoning to
    // it by environment. Capabilities are stated CONSERVATIVELY: only what that
    // production use demonstrates, plus what the pricing packet confirms.
    provenance: "production use via TRANSLATION_MODEL_STRUCTURE/_FRAMING and RORA_INTELLIGENCE_MODEL_REASONING; pricing packet 2026-09-04",
    capabilities: Object.freeze({
      known: true,
      structuredOutput: true, strictSchema: true,
      // NOT PROVEN. No Rora call has sent this model an image, so vision is
      // left false rather than assumed — preflight refusing a naming route it
      // has never served is the safe direction.
      vision: false,
      reasoningEfforts: Object.freeze(["low", "high", "max"]),
      maxOutputTokens: null,
      usageDimensions: ANTHROPIC_USAGE_DIMENSIONS,
      serviceTiers: ANTHROPIC_SERVICE_TIERS,
      storageControl: false,
      unsupportedSchemaKeywords: ANTHROPIC_UNSUPPORTED_SCHEMA_KEYWORDS,
    }),
  },
  {
    provider: "openai",
    id: "gpt-5.4-nano-2026-03-17",
    // Provenance: LIVE PROOF 2026-09-04. One real call per schema against this
    // exact pinned id. All six of Rora's real schemas accepted under strict
    // mode, vision accepted, store:false accepted, reasoning effort accepted.
    provenance: "live proof 2026-09-04: recipe/shape/content/override/naming+vision/observer all OK",
    capabilities: Object.freeze({
      known: true,
      structuredOutput: true, strictSchema: true,
      vision: true,                      // PROVEN: input_image accepted
      reasoningEfforts: Object.freeze(["low", "high", "max"]),
      maxOutputTokens: null,             // UNPROVEN — no call was refused for asking too much
      usageDimensions: OPENAI_USAGE_DIMENSIONS,
      serviceTiers: null,
      storageControl: true,              // PROVEN: store:false accepted
      unsupportedSchemaKeywords: Object.freeze([]),
    }),
  },
  {
    provider: "openai",
    id: "gpt-5.4-mini-2026-03-17",
    provenance: "live proof 2026-09-04: recipe/shape/content/override/naming+vision/observer all OK",
    capabilities: Object.freeze({
      known: true,
      structuredOutput: true, strictSchema: true, vision: true,
      reasoningEfforts: Object.freeze(["low", "high", "max"]),
      maxOutputTokens: null,
      usageDimensions: OPENAI_USAGE_DIMENSIONS,
      serviceTiers: null,
      storageControl: true,
      unsupportedSchemaKeywords: Object.freeze([]),
    }),
  },
  {
    provider: "openai",
    id: "gpt-5.5-2026-04-23",
    provenance: "live proof 2026-09-04: recipe/shape/content/override/naming+vision/observer all OK",
    capabilities: Object.freeze({
      known: true,
      structuredOutput: true, strictSchema: true, vision: true,
      reasoningEfforts: Object.freeze(["low", "high", "max"]),
      maxOutputTokens: null,
      usageDimensions: OPENAI_USAGE_DIMENSIONS,
      serviceTiers: null,
      storageControl: true,
      unsupportedSchemaKeywords: Object.freeze([]),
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
export const CAPABILITY_REVISION = "2026-11-16.1";
