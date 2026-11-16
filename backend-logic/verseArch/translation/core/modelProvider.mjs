import {assertLegalInputBoundary,assertLegalProviderBoundary} from "../../../intelligenceArch/contract/legalInputBoundary.mjs";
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

// PHASE 2 — this file is now a COMPATIBILITY FAÇADE.
//
// The Anthropic client, its wire format, its error classes and its usage shape
// have all moved to `intelligenceArch/adapters/anthropicAdapter.mjs`. Nothing
// about the behaviour of this function changed: `tests/anthropicAdapter.contract.mjs`
// compares the BYTES this path puts on the wire against the bytes the previous
// implementation put on the wire, for every call shape in the platform.
//
// What remains here is the old vocabulary — `PROVIDER_ERROR`, the old return
// shape, `callKind` model precedence — kept exactly so its four consumers do
// not have to change in the same phase that moved the provider. Each migrates
// to the Core directly in its own phase, and this file is deleted when the last
// one does.
import anthropicAdapter from "../../../intelligenceArch/adapters/anthropicAdapter.mjs";
import { invoke } from "../../../intelligenceArch/invoke.mjs";
import { executeInvocation } from "../../../intelligenceArch/execute.mjs";
import { WORKLOAD, CALL_ROLE } from "../../../intelligenceArch/contract/workloads.mjs";
import { IntelligenceError, INTELLIGENCE_ERROR } from "../../../intelligenceArch/contract/errors.mjs";
import { textPart, imageUrlPart } from "../../../intelligenceArch/contract/content.mjs";
import { isProviderConfigured, providerIds } from "../../../intelligenceArch/registry/providers.mjs";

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
export function isModelProviderConfigured(env = process.env) {
  // Track A / A2a (R8). This used to answer "does Anthropic have a key", which
  // was the wrong question once Translation moved: routed Translation calls go
  // through `invoke()`, and `legalInputBoundary.mjs` refuses every Translation
  // provider except the one named in the current release notice. So an
  // OpenAI-only deployment failed this early guard (503 before any work) while
  // the real route was configured, and an Anthropic-only one passed it and then
  // failed after the reroll discard and moderation had already run.
  //
  // The guard now asks the legal boundary itself — never restating or relaxing
  // it — which registered providers Translation may use, and answers whether
  // at least one of them has a credential. The routing policy and the Core's
  // own boundary check remain the authority at call time.
  return providerIds().some((providerId) => {
    try {
      assertLegalProviderBoundary(WORKLOAD.TRANSLATION, providerId);
    } catch {
      return false;
    }
    return isProviderConfigured(providerId, env);
  });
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
// Old `callKind` -> the Core's route, used ONLY to resolve a deadline. A call
// arriving without a callKind (the Observer adapter, and the bake-off scripts,
// both of which pass an explicit model) gets the Core's default budget rather
// than a fabricated route: inventing one would put a false coordinate into the
// ledger the moment Phase 4 lands.
const ROUTE_BY_CALL_KIND = Object.freeze({
  [CALL_KIND.RECIPE]: { workload: WORKLOAD.TRANSLATION, callRole: CALL_ROLE.RECIPE },
  [CALL_KIND.STRUCTURE]: { workload: WORKLOAD.TRANSLATION, callRole: CALL_ROLE.STRUCTURE },
  [CALL_KIND.FRAMING]: { workload: WORKLOAD.TRANSLATION, callRole: CALL_ROLE.FRAMING },
  [CALL_KIND.NAMING]: { workload: WORKLOAD.AESTHETIC_NAMING, callRole: CALL_ROLE.NAME },
});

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
  // PHASE 2: this parameter is the last provider-native leak in the platform —
  // aesthetic naming hands in Anthropic `image` blocks. They are translated to
  // neutral parts below rather than passed through, so the adapter never
  // receives a vendor object from a caller. The parameter itself disappears
  // when naming migrates to the Core and emits neutral parts directly.
  userContent = null,
  // Correlation from the planner. Threaded to the Core so the four to seven
  // paid calls of one generation land under one run.
  run = null,
  // The caller's TRUE call role, when `callKind` cannot express it.
  //
  // The override call passes CALL_KIND.STRUCTURE, because the old seam had only
  // four call kinds and override selected its model from STRUCTURE's variable.
  // That collapse is exactly what the recon flagged as making callKind
  // "insufficient as an attempt-role identifier", and it survived into the
  // ledger: override attempts were being recorded as `structure`, inflating one
  // role's counts and making per-role override economics invisible.
  //
  // Model selection still follows callKind, so routing is unchanged. Only the
  // recorded identity is corrected.
  callRole = null,
}) {
  const model = modelOverride || (callKind ? modelForCall(callKind) : activeModel());

  // Old shape -> neutral content parts. `userContent` is either an Anthropic
  // block array (naming) or absent (everything else).
  const content = Array.isArray(userContent)
    ? userContent.map((block) => (block?.type === "image"
        ? imageUrlPart(block?.source?.url)
        : textPart(block?.text ?? "")))
    : [textPart(userPrompt)];

  // The façade constructs the invocation directly rather than through
  // `normalizeInvocation`, because it has no workload/call-role to declare: its
  // callers still speak `callKind`, and inventing a route for them would put a
  // fabricated coordinate into the ledger the moment Phase 4 lands. Each
  // consumer supplies its real route when it migrates.
  const invocation = Object.freeze({
    instructions: systemPrompt,
    content: Object.freeze(content),
    schema,
    reasoning: effort,
    maxOutputTokens: maxTokens,
    requiredCapabilities: Object.freeze([]),
    privacy: Object.freeze({ store: false }),
  });

  const mapped = ROUTE_BY_CALL_KIND[callKind] || null;
  const route = mapped && callRole ? { ...mapped, callRole } : mapped;
  assertLegalInputBoundary({workload:route?.workload,content});
  if (modelOverride || !route) assertLegalProviderBoundary(route?.workload, "anthropic");
  let result;
  try {
    if (route && !modelOverride) {
      // A call that knows its ROUTE goes through the full Core boundary:
      // routing policy decides the provider, capability preflight can refuse
      // before spend, and every physical attempt is ledgered under `run`.
      result = await invoke({
        workload: route.workload,
        callRole: route.callRole,
        instructions: systemPrompt,
        content,
        schema,
        reasoning: effort,
        maxOutputTokens: maxTokens,
        run: run || undefined,
      });
    } else {
      // No route, or an explicit model override (the bake-off harness and the
      // Observer adapter both pass one). Those bypass routing by definition, so
      // they take the bounded executor directly and stay on Anthropic — which
      // is exactly what they did before.
      ({ result } = await executeInvocation({
        adapter: anthropicAdapter,
        invocation,
        model,
        workload: route?.workload ?? null,
        callRole: route?.callRole ?? null,
      }));
    }
  } catch (error) {
    throw toModelProviderError(error);
  }

  return {
    raw: result.raw,
    parsed: result.parsed,
    model: result.model,
    wallMs: result.wallMs,
    usage: {
      inputTokens: result.usage.input,
      outputTokens: result.usage.output,
      cacheReadTokens: result.usage.cachedInput,
      // Release 2.2.19g: assembly's catalogue is cached, so its writes are part of what a call costs.
      cacheWrite5mTokens: result.usage.cacheWrite5m ?? null,
      cacheWrite1hTokens: result.usage.cacheWrite1h ?? null,
    },
    // Release 2.2.19g: set when a refusal fallback served this call (the attempts that declined first).
    ...(Array.isArray(result.declined) && result.declined.length ? { declined: result.declined } : {}),
  };
}

// The Core's taxonomy folded back into the old six codes.
//
// PHASE 2 IS BEHAVIOUR-PRESERVING, so this deliberately RE-COLLAPSES the
// distinction the Core just gained: `schema_unsupported` and
// `capability_unsupported` map onto `UNAVAILABLE` with `retryable: true`,
// exactly as before, because `translationRoutes.js` turns that into a 503 and
// changing it here would change a user-facing response in the phase whose whole
// purpose is changing nothing. Consumers see the sharper codes when they
// migrate to the Core and stop reading this vocabulary.
const CODE_BY_INTELLIGENCE_ERROR = Object.freeze({
  [INTELLIGENCE_ERROR.UNCONFIGURED]: PROVIDER_ERROR.NOT_CONFIGURED,
  [INTELLIGENCE_ERROR.AUTH]: PROVIDER_ERROR.NOT_CONFIGURED,
  [INTELLIGENCE_ERROR.RATE_LIMITED]: PROVIDER_ERROR.RATE_LIMITED,
  [INTELLIGENCE_ERROR.REFUSED]: PROVIDER_ERROR.REFUSED,
  [INTELLIGENCE_ERROR.INCOMPLETE]: PROVIDER_ERROR.TRUNCATED,
  [INTELLIGENCE_ERROR.MALFORMED]: PROVIDER_ERROR.MALFORMED,
  [INTELLIGENCE_ERROR.UNAVAILABLE]: PROVIDER_ERROR.UNAVAILABLE,
  [INTELLIGENCE_ERROR.TIMEOUT]: PROVIDER_ERROR.UNAVAILABLE,
  [INTELLIGENCE_ERROR.SCHEMA_UNSUPPORTED]: PROVIDER_ERROR.UNAVAILABLE,
  [INTELLIGENCE_ERROR.CAPABILITY_UNSUPPORTED]: PROVIDER_ERROR.UNAVAILABLE,
});

const RETRYABLE_BY_CODE = Object.freeze({
  [PROVIDER_ERROR.NOT_CONFIGURED]: false,
  [PROVIDER_ERROR.RATE_LIMITED]: true,
  [PROVIDER_ERROR.REFUSED]: false,
  [PROVIDER_ERROR.TRUNCATED]: true,
  [PROVIDER_ERROR.MALFORMED]: true,
  [PROVIDER_ERROR.UNAVAILABLE]: true,
});

const MESSAGE_BY_CODE = Object.freeze({
  [PROVIDER_ERROR.NOT_CONFIGURED]: "Verse generation is not configured on this server.",
  [PROVIDER_ERROR.RATE_LIMITED]: "Verse generation is busy. Try again shortly.",
  [PROVIDER_ERROR.REFUSED]: "That description could not be used to generate a Verse.",
  [PROVIDER_ERROR.TRUNCATED]: "Verse generation produced an incomplete result.",
  [PROVIDER_ERROR.MALFORMED]: "Verse generation produced an unreadable result.",
  [PROVIDER_ERROR.UNAVAILABLE]: "Verse generation is temporarily unavailable.",
});

function toModelProviderError(error) {
  if (error instanceof ModelProviderError) return error;
  if (!(error instanceof IntelligenceError)) {
    return new ModelProviderError(
      PROVIDER_ERROR.UNAVAILABLE, MESSAGE_BY_CODE[PROVIDER_ERROR.UNAVAILABLE],
      { retryable: true, cause: null },
    );
  }
  const code = CODE_BY_INTELLIGENCE_ERROR[error.code] || PROVIDER_ERROR.UNAVAILABLE;
  return new ModelProviderError(code, MESSAGE_BY_CODE[code], {
    retryable: RETRYABLE_BY_CODE[code] ?? false,
    // The old seam carried `stop_details.category` for a refusal and the HTTP
    // status for an outage. Both survive; neither is ever a provider object.
    cause: error.code === INTELLIGENCE_ERROR.REFUSED ? error.cause : (error.providerStatus ?? null),
  });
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
