// Intelligence Core — the Anthropic adapter.
//
// This is the ONLY file in the Core permitted to import an Anthropic SDK type,
// and `tests/intelligenceIsolation.mjs` enforces that by grep.
//
// PHASE 2 CONTRACT: this adapter must be BEHAVIOUR-PRESERVING. Its purpose is
// to separate "the extraction broke something" from "the new provider behaves
// differently", and it can only do that if the extraction itself changes
// nothing. Every deviation from the old seam below is either additive (a field
// that was discarded is now captured) or explicitly deferred to a later phase.
//
// Two preservations are deliberate and would otherwise look like bugs:
//
//   1. `maxRetries: 2` is written down explicitly. The old seam constructed
//      `new Anthropic({ apiKey })` and inherited the SDK default, so one
//      logical call was up to three billable HTTP attempts and nothing recorded
//      the other two. Writing the number down changes NO behaviour; it makes
//      the behaviour auditable, and makes Phase 3's change to 0 a visible diff
//      rather than a silent one.
//
//   2. The `/haiku/i` effort test survives as a FALLBACK for unregistered
//      models. Capability data governs registered models, but an env-configured
//      Haiku that is not in the registry must still have `effort` stripped, or
//      extraction would send a parameter the old code did not and earn a 400.
//      The fallback is removable once every routed model is registered.

import Anthropic from "@anthropic-ai/sdk";

import { PART } from "../contract/content.mjs";
import { IntelligenceError, INTELLIGENCE_ERROR } from "../contract/errors.mjs";
import { OUTCOME, FINISH, BILLING_STATE } from "../contract/result.mjs";
import { normalizeUsage } from "../contract/usage.mjs";
import { capabilitiesForModel } from "../registry/models.mjs";
import { supportsReasoning } from "../registry/capabilities.mjs";
import { MAX_CORE_RETRIES } from "../policy/executionPolicy.mjs";

// PHASE 3: ZERO. The SDK no longer retries anything.
//
// It previously retried 408/409/429/5xx AND connection timeouts, which meant a
// request that reached Anthropic and was billed, but whose response Rora never
// read, was silently repeated twice. The Core now owns retry (see
// policy/executionPolicy.mjs) and repeats only what it can prove was unbilled.
//
// This constant is asserted by tests/intelligenceIsolation.mjs: an adapter that
// constructs a client without writing a retry count down is an adapter hiding
// spend.
const SDK_MANAGED_RETRIES = 0;

let cachedClient = null;
let cachedKey = null;

function client({ env = process.env, fetchImpl = undefined } = {}) {
  // Release 2.2.19g: trimmed. A key pasted with a trailing newline is the same key, and the production
  // variable was found to carry surrounding whitespace.
  const apiKey = typeof env.ANTHROPIC_API_KEY === "string" ? env.ANTHROPIC_API_KEY.trim() : env.ANTHROPIC_API_KEY;
  if (typeof apiKey !== "string" || apiKey.trim().length === 0) {
    throw new IntelligenceError(
      INTELLIGENCE_ERROR.UNCONFIGURED,
      "Verse generation is not configured on this server.",
    );
  }
  // The old seam cached forever and never noticed a rotated key. Keying the
  // cache on the credential costs nothing and makes rotation take effect.
  if (!cachedClient || cachedKey !== apiKey || fetchImpl) {
    const options = { apiKey, maxRetries: SDK_MANAGED_RETRIES };
    if (fetchImpl) options.fetch = fetchImpl;
    const created = new Anthropic(options);
    if (fetchImpl) return created;              // never cache an injected client
    cachedClient = created;
    cachedKey = apiKey;
  }
  return cachedClient;
}

/**
 * Should `effort` be sent for this model?
 *
 * Registered models answer from measured capability data. Unregistered models
 * fall back to the old substring test — see the header: dropping the fallback
 * would change behaviour for an env-configured Haiku.
 */
function sendsEffort(model, reasoning) {
  const caps = capabilitiesForModel("anthropic", model);
  if (caps.known) return supportsReasoning(caps, reasoning);
  return !/haiku/i.test(String(model || ""));
}

/** Neutral content parts -> Anthropic message content. */
export function toAnthropicContent(parts) {
  // A single text part becomes a bare string, exactly as the old seam sent it
  // for every planner call. Sending a one-element array instead would be
  // semantically identical and byte-DIFFERENT, and byte-identical is the gate.
  if (parts.length === 1 && parts[0].kind === PART.TEXT) return parts[0].text;
  return parts.map((part) => {
    if (part.kind === PART.IMAGE_URL) {
      return { type: "image", source: { type: "url", url: String(part.url) } };
    }
    return { type: "text", text: part.text };
  });
}

// Release 2.2.19g: server-side refusal fallback. A safety-classifier decline on a model registered with
// `refusalFallback: "default"` is retried by Anthropic, in the same request, on the model it recommends for that
// category (Claude API "Refusals and fallback"). Only a classifier decline triggers it: a rate limit, overload
// or server error comes back as before. The serving model and every attempt's usage come back in
// `usage.iterations`, which is how the ledger prices each attempt at its own model's rates.
export const SERVER_SIDE_FALLBACK_BETA = "server-side-fallback-2026-07-01";

// A refusal that arrives before any output is billed only in these categories (Claude API "How refusals are
// billed", September 2026); any attempt that produced output is billed.
const BILLED_BEFORE_OUTPUT = new Set(["bio", "frontier_llm", "reasoning_extraction"]);

function refusalFallbackFor(model) {
  const caps = capabilitiesForModel("anthropic", model);
  return caps.known && caps.refusalFallback === "default" ? "default" : null;
}

/**
 * Instructions -> `system`. A string is sent as it always was (byte-identical). Parts become text blocks, and a
 * part marked `cache` carries a cache breakpoint: release 2.2.19g caches Verse assembly's long, frozen catalogue
 * for an hour so every call and every person that follows reads it at the cache rate.
 */
export function toAnthropicSystem(instructions) {
  if (typeof instructions === "string") return instructions;
  return instructions.map((part) => (part.cache
    ? { type: "text", text: part.text,
        cache_control: part.cache === "1h" ? { type: "ephemeral", ttl: "1h" } : { type: "ephemeral" } }
    : { type: "text", text: part.text }));
}

/** The exact request body. Exported so the contract suite can compare bytes. */
export function buildRequest({ model, instructions, content, schema, reasoning, maxOutputTokens }) {
  const fallbacks = refusalFallbackFor(model);
  return {
    model,
    max_tokens: maxOutputTokens,
    system: toAnthropicSystem(instructions),
    messages: [{ role: "user", content: toAnthropicContent(content) }],
    output_config: {
      ...(sendsEffort(model, reasoning) ? { effort: reasoning } : {}),
      format: { type: "json_schema", schema },
    },
    ...(fallbacks ? { betas: [SERVER_SIDE_FALLBACK_BETA], fallbacks } : {}),
  };
}

/**
 * The attempts a server-side fallback declined, priced at their own model's rates. Empty unless a fallback
 * served the response. Exported for the contract suite.
 */
export function declinedAttempts(message) {
  const iterations = Array.isArray(message?.usage?.iterations) ? message.usage.iterations : [];
  if (!iterations.some((entry) => entry?.type === "fallback_message")) return [];
  const triggers = (message.content || []).filter((block) => block?.type === "fallback");
  const used = new Set();
  return iterations
    .filter((entry) => entry?.type === "message")
    .map((entry) => {
      const index = triggers.findIndex((block, i) => !used.has(i) && block?.from?.model === entry.model);
      if (index >= 0) used.add(index);
      const category = index >= 0 ? (triggers[index]?.trigger?.category ?? null) : null;
      const producedOutput = Number(entry.output_tokens) > 0;
      return Object.freeze({
        model: entry.model,
        category,
        usage: normalizeAnthropicUsage(entry),
        billingState: producedOutput || BILLED_BEFORE_OUTPUT.has(category)
          ? BILLING_STATE.KNOWN_USAGE : BILLING_STATE.KNOWN_UNBILLED,
      });
    });
}

// Anthropic declares seven stop reasons. The old seam handled two, so
// `model_context_window_exceeded` and `pause_turn` fell through the success
// path and died at JSON.parse — reporting "unreadable result" for a context
// overflow. Mapping is exhaustive here.
const FINISH_BY_STOP_REASON = Object.freeze({
  end_turn: FINISH.COMPLETE,
  max_tokens: FINISH.MAX_OUTPUT,
  stop_sequence: FINISH.STOP_SEQUENCE,
  tool_use: FINISH.TOOL_USE,
  pause_turn: FINISH.PAUSED,
  refusal: FINISH.REFUSAL,
  model_context_window_exceeded: FINISH.CONTEXT_EXCEEDED,
});

function normalizeAnthropicUsage(usage) {
  if (!usage) return normalizeUsage({});
  return normalizeUsage({
    input: usage.input_tokens,
    cachedInput: usage.cache_read_input_tokens,
    // Discarded entirely by the old seam. Cache WRITES bill at a premium, so
    // their absence is why a correct cost was not merely imprecise but
    // impossible. Split by TTL because the two tiers price differently.
    cacheWrite5m: usage.cache_creation?.ephemeral_5m_input_tokens
      ?? (usage.cache_creation ? null : usage.cache_creation_input_tokens ?? null),
    cacheWrite1h: usage.cache_creation?.ephemeral_1h_input_tokens ?? null,
    output: usage.output_tokens,
    reasoning: usage.output_tokens_details?.thinking_tokens ?? null,
    // Selects the rate card. Also discarded by the old seam.
    serviceTier: usage.service_tier ?? null,
  });
}

function textFrom(message) {
  return (message.content || [])
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("");
}

/** Classify a thrown SDK error into the Rora taxonomy plus a billing state. */
function classify(error) {
  if (error instanceof IntelligenceError) return error;

  if (error instanceof Anthropic.RateLimitError) {
    // A 429 is refused before inference, so nothing was generated and nothing
    // billed. That is a POSITIVE fact, not an absence of information.
    return new IntelligenceError(
      INTELLIGENCE_ERROR.RATE_LIMITED, "Verse generation is busy. Try again shortly.",
      { providerStatus: 429, billingState: BILLING_STATE.KNOWN_UNBILLED },
    );
  }
  if (error instanceof Anthropic.AuthenticationError) {
    // Deliberately does not echo the provider message, which can name the key
    // prefix. The old seam established this and it is not decoration.
    return new IntelligenceError(
      INTELLIGENCE_ERROR.UNCONFIGURED, "Verse generation is not configured on this server.",
      { providerStatus: 401, billingState: BILLING_STATE.KNOWN_UNBILLED },
    );
  }

  const status = error?.status ?? null;
  const name = String(error?.name || "");
  const isAbort = name === "AbortError" || name === "TimeoutError" || error?.code === "ABORT_ERR";

  if (isAbort) {
    // The dangerous one. The request WAS submitted; the provider may have
    // generated and billed a full response we never read. It must never be
    // valued at zero, and the Core must never auto-retry it.
    return new IntelligenceError(
      INTELLIGENCE_ERROR.TIMEOUT, "Verse generation timed out.",
      { billingState: BILLING_STATE.POSSIBLY_PROCESSED },
    );
  }
  // A 400 naming the schema is a CONFIGURATION fault, not an outage. The old
  // seam collapsed it into "temporarily unavailable", which is how a Haiku
  // rejecting `effort` was misdiagnosed for a whole phase.
  if (status === 400) {
    return new IntelligenceError(
      INTELLIGENCE_ERROR.SCHEMA_UNSUPPORTED,
      "The routed model rejected the request shape.",
      { providerStatus: 400, billingState: BILLING_STATE.KNOWN_UNBILLED },
    );
  }
  if (status === 404) {
    return new IntelligenceError(
      INTELLIGENCE_ERROR.CAPABILITY_UNSUPPORTED, "The routed model is not available.",
      { providerStatus: 404, billingState: BILLING_STATE.KNOWN_UNBILLED },
    );
  }
  return new IntelligenceError(
    INTELLIGENCE_ERROR.UNAVAILABLE, "Verse generation is temporarily unavailable.",
    { providerStatus: status,
      billingState: status ? BILLING_STATE.KNOWN_UNBILLED : BILLING_STATE.POSSIBLY_PROCESSED },
  );
}

async function invoke({ invocation, model, env = process.env, fetchImpl, signal }) {
  const request = buildRequest({
    model,
    instructions: invocation.instructions,
    content: invocation.content,
    schema: invocation.schema,
    reasoning: invocation.reasoning,
    maxOutputTokens: invocation.maxOutputTokens,
  });

  const startedAt = Date.now();
  let message;
  try {
    const options = signal ? { signal } : undefined;
    // A request carrying `betas` (the refusal fallback) goes to the beta endpoint, which moves them to the
    // anthropic-beta header; every other request is sent exactly as before.
    const api = request.betas ? client({ env, fetchImpl }).beta.messages : client({ env, fetchImpl }).messages;
    try {
      message = await api.create(request, options);
    } catch (error) {
      // The refusal fallback is a beta. If this account's requests are refused with a 400 while it is on (the
      // beta not enabled for the account), the same request is sent once without it: a 400 is refused before
      // inference and costs nothing, and a call without a fallback is exactly what ran before 2.2.19g.
      if (!request.betas || Number(error?.status) !== 400) throw error;
      const { betas: _betas, fallbacks: _fallbacks, ...plain } = request;
      message = await client({ env, fetchImpl }).messages.create(plain, options);
    }
  } catch (error) {
    const typed = classify(error);
    typed.wallMs = Date.now() - startedAt;
    throw typed;
  }

  const wallMs = Date.now() - startedAt;
  const usage = normalizeAnthropicUsage(message.usage);
  const declined = declinedAttempts(message);
  const finish = FINISH_BY_STOP_REASON[message.stop_reason] ?? FINISH.UNKNOWN;
  const base = {
    provider: "anthropic",
    model: message.model || model,
    wallMs,
    usage,
    // A response arrived, so inference happened and was billed — including for
    // a refusal and for a truncation. The old seam threw before returning in
    // both cases and lost the usage entirely.
    billingState: usage.completeness === "unavailable"
      ? BILLING_STATE.USAGE_UNAVAILABLE : BILLING_STATE.KNOWN_USAGE,
    providerRequestId: message.id ?? null,
    finish,
    // Release 2.2.19g: set only when a refusal fallback served this response. `model` above is then the model
    // that answered (the API's top-level `model`), and these are the attempts that declined before it.
    ...(declined.length ? { declined } : {}),
  };

  if (message.stop_reason === "refusal") {
    throw Object.assign(new IntelligenceError(
      INTELLIGENCE_ERROR.REFUSED, "That description could not be used to generate a Verse.",
      { cause: message.stop_details?.category || null, finishReason: FINISH.REFUSAL },
    ), { result: { ...base, outcome: OUTCOME.REFUSED, parsed: null } });
  }
  if (message.stop_reason === "max_tokens") {
    throw Object.assign(new IntelligenceError(
      INTELLIGENCE_ERROR.INCOMPLETE, "Verse generation produced an incomplete result.",
      { finishReason: FINISH.MAX_OUTPUT },
    ), { result: { ...base, outcome: OUTCOME.INCOMPLETE, parsed: null } });
  }

  const raw = textFrom(message);
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw Object.assign(new IntelligenceError(
      INTELLIGENCE_ERROR.MALFORMED, "Verse generation produced an unreadable result.",
      { finishReason: finish },
    ), { result: { ...base, outcome: OUTCOME.MALFORMED, parsed: null } });
  }

  return { ...base, outcome: OUTCOME.OK, parsed, raw };
}

const adapter = Object.freeze({
  id: "anthropic",
  label: "Anthropic",
  configured: (env = process.env) =>
    typeof env.ANTHROPIC_API_KEY === "string" && env.ANTHROPIC_API_KEY.trim().length > 0,
  invoke,
  describeRetryPolicy: () => Object.freeze({
    sdkManagedRetries: SDK_MANAGED_RETRIES,
    coreManagedRetries: MAX_CORE_RETRIES,
    note: "Phase 3: the SDK retries nothing; the Core retries only provably-unbilled attempts.",
  }),
});

export default adapter;
