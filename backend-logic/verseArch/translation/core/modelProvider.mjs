// Translation Layer V1 — the model provider seam.
//
// One thin interface so no other file in the translation layer knows which
// provider, model or SDK is in use. `planner.mjs` calls `generateStructured`
// and receives parsed JSON; it has no idea an HTTP request happened.
//
// Blueprint drift, recorded here because it changes the shape of the interface:
//
//   The blueprint specifies `temperature` on this interface — low for the
//   structural call, higher for the content call. `temperature` (along with
//   `top_p`/`top_k`) has been REMOVED on Claude Opus 5 and returns a 400. The
//   knob that replaces it is `output_config.effort`, which controls reasoning
//   depth and token spend. The two calls are therefore separated by EFFORT, not
//   temperature — a faithful translation of the blueprint's intent (spend less
//   deliberation on picking from a closed menu, more on writing prose) onto the
//   API that actually exists.
//
// Security posture:
//   · credentials come from the environment and are never logged, never
//     returned, and never included in an error;
//   · the user's description is never logged outside an explicit debug opt-in —
//     it is user content, and this module is not its custodian;
//   · a missing credential is a clean, typed failure, not a crash at request
//     time deep inside a resolver.

import Anthropic from "@anthropic-ai/sdk";

// Opus 5 is the default deliberately: these calls decide a Verse's whole
// structure and write its framing, and a bad choice costs the owner a slow
// reroll even though the lifecycle authority can now discard the prior attempt.
export const DEFAULT_MODEL = "claude-opus-5";

// Non-streaming, so keep it under the SDK's HTTP timeout. A plan is small; the
// content call is the larger of the two and still fits comfortably.
const DEFAULT_MAX_TOKENS = 16000;

export const PROVIDER_ERROR = Object.freeze({
  NOT_CONFIGURED: "model_provider_not_configured",
  REFUSED: "model_refused",
  TRUNCATED: "model_output_truncated",
  MALFORMED: "model_output_not_json",
  UNAVAILABLE: "model_provider_unavailable",
  RATE_LIMITED: "model_provider_rate_limited",
});

export class ModelProviderError extends Error {
  constructor(code, message, { retryable = false, cause = null } = {}) {
    super(message);
    this.name = "ModelProviderError";
    this.code = code;
    this.retryable = retryable;
    // Deliberately NOT the provider's raw error object: it can carry request
    // headers, and headers carry the key.
    this.cause = cause;
  }
}

/**
 * Is generation configured at all?
 *
 * The route calls this BEFORE doing any work, so an unconfigured deployment
 * answers "generation is unavailable" immediately rather than creating nothing
 * and failing late.
 */
export function isModelProviderConfigured() {
  return typeof process.env.ANTHROPIC_API_KEY === "string"
    && process.env.ANTHROPIC_API_KEY.length > 0;
}

let cachedClient = null;

function client() {
  if (!isModelProviderConfigured()) {
    throw new ModelProviderError(
      PROVIDER_ERROR.NOT_CONFIGURED,
      "Verse generation is not configured on this server.",
    );
  }
  if (!cachedClient) {
    cachedClient = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }
  return cachedClient;
}

export function activeModel() {
  return process.env.TRANSLATION_MODEL || DEFAULT_MODEL;
}

// V2/E — per-CALL model selection.
//
// The three calls have genuinely different jobs, and E2 asks the classification
// calls to run on a fast model while authorship stays on the deliberate one.
// Environment names them so an operator can retune without a deploy, and every
// one falls back to the single `TRANSLATION_MODEL`/default so an unset
// environment behaves exactly as V1 did.
//
//   recipe    cross-recipe classification against a closed menu
//   structure layout/preset/tone/palette, also a closed menu
//   framing   the only call that writes prose
export const CALL_KIND = Object.freeze({
  RECIPE: "recipe",
  STRUCTURE: "structure",
  FRAMING: "framing",
  // Naming an emergent aesthetic (`verseArch/aestheticNaming`). Short, bounded,
  // and run once per discovered cluster on a weekly job — the same register as
  // the two classification calls rather than the authorship one, so it gets
  // its own override and defaults to whatever `TRANSLATION_MODEL` names.
  NAMING: "naming",
});

const CALL_MODEL_ENV = Object.freeze({
  [CALL_KIND.RECIPE]: "TRANSLATION_MODEL_RECIPE",
  [CALL_KIND.STRUCTURE]: "TRANSLATION_MODEL_STRUCTURE",
  [CALL_KIND.FRAMING]: "TRANSLATION_MODEL_FRAMING",
  [CALL_KIND.NAMING]: "AESTHETIC_NAMING_MODEL",
});

// `output_config.effort` is NOT universal. Claude Haiku 4.5 rejects it outright:
//
//   400 invalid_request_error — "This model does not support the effort parameter."
//
// which is how the E bake-off's two fast-classify configurations scored 0/5 and
// reported `model_provider_unavailable`. Effort is a reasoning-depth control and
// the smaller model has no reasoning depth to control, so this is a shape fact
// rather than a bug. Sending it conditionally is the fix; retrying on the 400
// would cost a round trip on every call to learn something already known.
export function modelSupportsEffort(model) {
  return !/haiku/i.test(String(model || ""));
}

// A per-call DEFAULT, distinct from the per-call override above.
//
// Naming an aesthetic is a short bounded judgement run once per discovered
// cluster on a weekly job. Inheriting the authorship model meant the cheapest
// call in the system ran on the most expensive model by default — configurable,
// but wrong until somebody noticed and configured it. The env override still
// wins, so an operator who wants the deliberate model can still say so.
const CALL_MODEL_DEFAULT = Object.freeze({
  [CALL_KIND.NAMING]: "claude-haiku-4-5-20251001",
});

export function modelForCall(callKind) {
  const named = CALL_MODEL_ENV[callKind];
  const override = named ? process.env[named] : null;
  if (typeof override === "string" && override.trim()) return override.trim();
  // `TRANSLATION_MODEL` is the deployment-wide setting; if an operator has set
  // it they meant it, and it beats a per-call default.
  if (typeof process.env.TRANSLATION_MODEL === "string" && process.env.TRANSLATION_MODEL.trim()) {
    return process.env.TRANSLATION_MODEL.trim();
  }
  return CALL_MODEL_DEFAULT[callKind] || activeModel();
}

function textFrom(message) {
  return (message.content || [])
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("");
}

/**
 * One structured generation call.
 *
 * @param {object} input
 * @param {string} input.systemPrompt
 * @param {string} input.userPrompt
 * @param {object} input.schema      A JSON Schema the response must match.
 * @param {string} [input.effort]    "low" | "medium" | "high" | "xhigh" | "max".
 *                                   Replaces the blueprint's `temperature`.
 * @param {number} [input.maxTokens]
 *
 * @returns {Promise<{ raw: string, parsed: unknown, model: string, usage: object }>}
 */
export async function generateStructured({
  systemPrompt,
  userPrompt,
  schema,
  effort = "high",
  maxTokens = DEFAULT_MAX_TOKENS,
  // V2/E: which of the three calls this is, so the per-call model override
  // applies. Omitted -> the single configured model, exactly as V1.
  callKind = null,
  // An explicit model wins over everything. Used by the E3 bake-off, which has
  // to compare configurations without mutating the environment between runs.
  model: modelOverride = null,
  // Content blocks, for a call whose input is not only text.
  //
  // Aesthetic naming needs the model to SEE the cluster's representative
  // image, and a URL pasted into a text prompt is just a string — the model
  // reads the characters and never fetches anything. Passing blocks lets that
  // call send a real `image` block while every existing caller keeps handing
  // in a plain string and behaves exactly as before.
  userContent = null,
}) {
  const model = modelOverride || (callKind ? modelForCall(callKind) : activeModel());
  const startedAt = Date.now();
  let message;

  try {
    message = await client().messages.create({
      model,
      max_tokens: maxTokens,
      system: systemPrompt,
      messages: [{ role: "user", content: Array.isArray(userContent) ? userContent : userPrompt }],
      output_config: {
        ...(modelSupportsEffort(model) ? { effort } : {}),
        format: { type: "json_schema", schema },
      },
    });
  } catch (error) {
    if (error instanceof ModelProviderError) throw error;
    if (error instanceof Anthropic.RateLimitError) {
      throw new ModelProviderError(
        PROVIDER_ERROR.RATE_LIMITED,
        "Verse generation is busy. Try again shortly.",
        { retryable: true },
      );
    }
    if (error instanceof Anthropic.AuthenticationError) {
      // Deliberately does not echo the provider's message, which can name the
      // key prefix.
      throw new ModelProviderError(
        PROVIDER_ERROR.NOT_CONFIGURED,
        "Verse generation is not configured on this server.",
      );
    }
    throw new ModelProviderError(
      PROVIDER_ERROR.UNAVAILABLE,
      "Verse generation is temporarily unavailable.",
      { retryable: true, cause: error?.status ?? null },
    );
  }

  // A safety decline arrives as HTTP 200 with `stop_reason: "refusal"`, so
  // `content` must never be read before `stop_reason` is checked.
  if (message.stop_reason === "refusal") {
    throw new ModelProviderError(
      PROVIDER_ERROR.REFUSED,
      "That description could not be used to generate a Verse.",
      { cause: message.stop_details?.category || null },
    );
  }
  if (message.stop_reason === "max_tokens") {
    throw new ModelProviderError(
      PROVIDER_ERROR.TRUNCATED,
      "Verse generation produced an incomplete result.",
      { retryable: true },
    );
  }

  const raw = textFrom(message);
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ModelProviderError(
      PROVIDER_ERROR.MALFORMED,
      "Verse generation produced an unreadable result.",
      { retryable: true },
    );
  }

  return {
    raw,
    parsed,
    model: message.model || model,
    // E1: wall time per call, measured around the provider call and nothing
    // else, so a slow planner and a slow model are distinguishable.
    wallMs: Date.now() - startedAt,
    usage: {
      inputTokens: message.usage?.input_tokens ?? null,
      outputTokens: message.usage?.output_tokens ?? null,
      cacheReadTokens: message.usage?.cache_read_input_tokens ?? null,
    },
  };
}

/**
 * The provider object the planner depends on. Swapping providers, or injecting
 * a stub in tests, means replacing this object — nothing else changes.
 */
export const modelProvider = Object.freeze({
  generateStructured,
  isConfigured: isModelProviderConfigured,
  activeModel,
  modelForCall,
  modelSupportsEffort,
});
