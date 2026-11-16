// Intelligence Core — the OpenAI adapter.
//
// STATUS: code complete, ACTIVATION BLOCKED. The `openai` SDK is deliberately
// NOT added to package.json yet, and no route can select this provider because
// registry/models.mjs registers no OpenAI model. Both are on purpose:
//
//   · a dependency that cannot be certified does not belong in a production
//     manifest, and the live proof this adapter needs requires a credential
//     that is not present in this environment;
//   · inventing a target model id would make an unproven guess enforceable by
//     capability preflight as though it were a fact, which is exactly what the
//     governing brief forbids.
//
// The SDK is imported LAZILY, inside the client factory. That means this module
// loads, and its request mapping is unit-testable, without the dependency
// installed — and `adapters/index.mjs` reports the adapter as ABSENT rather
// than broken until it is.
//
// WHAT THE LIVE PROOF MUST ESTABLISH before this can be routed (plan §29):
//   1. the chosen model accepts each exact schema — translation's three,
//      naming's, and the Observer's required-nullable canonical form;
//   2. image URLs are fetchable by OpenAI from Rora's storage origin;
//   3. `store: false` is honoured alongside the features used;
//   4. the reasoning-effort levels and output ceilings behave as claimed.

import { PART } from "../contract/content.mjs";
import { IntelligenceError, INTELLIGENCE_ERROR } from "../contract/errors.mjs";
import { OUTCOME, FINISH, BILLING_STATE } from "../contract/result.mjs";
import { normalizeUsage } from "../contract/usage.mjs";
import { instructionsText } from "../contract/invocation.mjs";
import { MAX_CORE_RETRIES } from "../policy/executionPolicy.mjs";

// Phase 3's rule applies to every adapter: the SDK retries nothing, the Core
// owns retry. Asserted by tests/intelligenceIsolation.mjs.
const SDK_MANAGED_RETRIES = 0;

let cachedClient = null;
let cachedKey = null;

async function client({ env = process.env, fetchImpl = undefined } = {}) {
  const apiKey = env.OPENAI_API_KEY;
  if (typeof apiKey !== "string" || apiKey.trim().length === 0) {
    throw new IntelligenceError(
      INTELLIGENCE_ERROR.UNCONFIGURED, "OpenAI is not configured on this server.");
  }
  let OpenAI;
  try {
    ({ default: OpenAI } = await import("openai"));
  } catch {
    throw new IntelligenceError(
      INTELLIGENCE_ERROR.UNCONFIGURED,
      "The OpenAI SDK is not installed in this deployment.");
  }
  if (!cachedClient || cachedKey !== apiKey || fetchImpl) {
    const options = { apiKey, maxRetries: SDK_MANAGED_RETRIES };
    if (fetchImpl) options.fetch = fetchImpl;
    const created = new OpenAI(options);
    if (fetchImpl) return created;
    cachedClient = created; cachedKey = apiKey;
  }
  return cachedClient;
}

/** Neutral content parts -> Responses input content. */
export function toOpenAIContent(parts) {
  return parts.map((part) => (part.kind === PART.IMAGE_URL
    ? { type: "input_image", image_url: String(part.url) }
    : { type: "input_text", text: part.text }));
}

/**
 * Strict Structured Outputs requires EVERY property listed in `required`, with
 * optionality expressed as a null type union. Rora's canonical schemas are
 * already written that way (the Observer's was converted in Phase 11 and the
 * shape was live-proven against Anthropic first), so this asserts rather than
 * rewrites — a silent transform here would hide a divergence between what the
 * two providers actually receive.
 */
export function assertStrictSchema(schema) {
  const problems = [];
  const walk = (node, path) => {
    if (!node || typeof node !== "object") return;
    if (node.type === "object" && node.properties) {
      const props = Object.keys(node.properties);
      const required = Array.isArray(node.required) ? node.required : [];
      const missing = props.filter((p) => !required.includes(p));
      if (missing.length) problems.push(`${path || "root"}: not required: ${missing.join(", ")}`);
      if (node.additionalProperties !== false) {
        problems.push(`${path || "root"}: additionalProperties must be false`);
      }
      for (const [k, v] of Object.entries(node.properties)) walk(v, `${path}/${k}`);
    }
    if (node.items) walk(node.items, `${path}/items`);
  };
  walk(schema, "");
  return problems.length ? problems : null;
}

export function buildRequest({ model, instructions, content, schema, reasoning,
                               maxOutputTokens, store = false, safetyIdentifier = null }) {
  const request = {
    model,
    // Release 2.2.19g: instructions may arrive as cacheable parts; this provider takes one string.
    instructions: instructionsText(instructions),
    input: [{ role: "user", content: toOpenAIContent(content) }],
    text: { format: { type: "json_schema", name: "rora_structured_output",
                      strict: true, schema } },
    reasoning: { effort: reasoning },
    max_output_tokens: maxOutputTokens,
    // ALWAYS sent. The Responses API stores by default, and the account is on
    // standard terms — there is no retention agreement to fall back on, so the
    // absence of this flag would be a silent data-retention change.
    store,
  };
  // Official guidance: a STABLE HASHED identifier, never a raw email or username.
  if (safetyIdentifier) request.safety_identifier = safetyIdentifier;
  return request;
}

const FINISH_BY_STATUS = Object.freeze({
  completed: FINISH.COMPLETE,
  incomplete: FINISH.MAX_OUTPUT,
  failed: FINISH.UNKNOWN,
  cancelled: FINISH.UNKNOWN,
});

export function normalizeOpenAIUsage(usage) {
  if (!usage) return normalizeUsage({});
  // OpenAI's `cached_tokens` is a SUBSET of `input_tokens`, not a sibling of it.
  // Reporting both raw would bill every cached token twice — once at the full
  // input rate inside the total, once again at the cached rate. Rora's `input`
  // dimension means ORDINARY UNCACHED input, so the subset is subtracted here.
  //
  // clamped at zero: a provider that ever reported cached > total should not be
  // able to produce a negative token count in the ledger.
  const totalInput = usage.input_tokens;
  const cached = usage.input_tokens_details?.cached_tokens ?? null;
  const ordinaryInput = (typeof totalInput === "number" && typeof cached === "number")
    ? Math.max(0, totalInput - cached)
    : totalInput;
  return normalizeUsage({
    input: ordinaryInput,
    cachedInput: cached,
    // OpenAI reports one cache-write figure; it maps to the 5m dimension and the
    // 1h dimension stays null rather than being invented.
    cacheWrite5m: usage.input_tokens_details?.cache_write_tokens ?? null,
    cacheWrite1h: null,
    output: usage.output_tokens,
    reasoning: usage.output_tokens_details?.reasoning_tokens ?? null,
    serviceTier: usage.service_tier ?? null,
  });
}

/** Pull the text, or the refusal, out of a Responses payload. */
export function readOutput(response) {
  for (const item of response.output || []) {
    for (const block of item.content || []) {
      if (block.type === "refusal") return { refusal: block.refusal ?? "refused", text: null };
      if (block.type === "output_text") return { refusal: null, text: block.text ?? "" };
    }
  }
  return { refusal: null, text: response.output_text ?? "" };
}

function classify(error) {
  if (error instanceof IntelligenceError) return error;
  const status = error?.status ?? null;
  const name = String(error?.name || "");
  if (name === "AbortError" || name === "TimeoutError" || error?.code === "ABORT_ERR") {
    return new IntelligenceError(INTELLIGENCE_ERROR.TIMEOUT, "The intelligence call timed out.",
      { billingState: BILLING_STATE.POSSIBLY_PROCESSED });
  }
  if (status === 401 || status === 403) {
    return new IntelligenceError(INTELLIGENCE_ERROR.UNCONFIGURED,
      "OpenAI is not configured on this server.",
      { providerStatus: status, billingState: BILLING_STATE.KNOWN_UNBILLED });
  }
  if (status === 429) {
    return new IntelligenceError(INTELLIGENCE_ERROR.RATE_LIMITED, "The provider is busy.",
      { providerStatus: 429, billingState: BILLING_STATE.KNOWN_UNBILLED });
  }
  if (status === 400) {
    return new IntelligenceError(INTELLIGENCE_ERROR.SCHEMA_UNSUPPORTED,
      "The routed model rejected the request shape.",
      { providerStatus: 400, billingState: BILLING_STATE.KNOWN_UNBILLED });
  }
  if (status === 404) {
    return new IntelligenceError(INTELLIGENCE_ERROR.CAPABILITY_UNSUPPORTED,
      "The routed model is not available.",
      { providerStatus: 404, billingState: BILLING_STATE.KNOWN_UNBILLED });
  }
  return new IntelligenceError(INTELLIGENCE_ERROR.UNAVAILABLE,
    "The provider is temporarily unavailable.",
    { providerStatus: status,
      billingState: status ? BILLING_STATE.KNOWN_UNBILLED : BILLING_STATE.POSSIBLY_PROCESSED });
}

async function invoke({ invocation, model, env = process.env, fetchImpl, signal }) {
  const strictProblems = assertStrictSchema(invocation.schema);
  if (strictProblems) {
    // Refused BEFORE spend. Strict mode would reject this at the provider and
    // bill nothing, but failing here names the actual defect instead of
    // surfacing a generic 400.
    throw new IntelligenceError(INTELLIGENCE_ERROR.SCHEMA_UNSUPPORTED,
      `Schema is not strict-mode compatible: ${strictProblems.join("; ")}`,
      { billingState: BILLING_STATE.KNOWN_UNBILLED });
  }

  const request = buildRequest({
    model, instructions: invocation.instructions, content: invocation.content,
    schema: invocation.schema, reasoning: invocation.reasoning,
    maxOutputTokens: invocation.maxOutputTokens,
    store: invocation.privacy?.store === true,
  });

  const startedAt = Date.now();
  let response;
  try {
    const c = await client({ env, fetchImpl });
    response = await c.responses.create(request, signal ? { signal } : undefined);
  } catch (error) {
    const typed = classify(error);
    typed.wallMs = Date.now() - startedAt;
    throw typed;
  }

  const wallMs = Date.now() - startedAt;
  const usage = normalizeOpenAIUsage(response.usage);
  const finish = FINISH_BY_STATUS[response.status] ?? FINISH.UNKNOWN;
  const base = {
    provider: "openai", model: response.model || model, wallMs, usage,
    billingState: usage.completeness === "unavailable"
      ? BILLING_STATE.USAGE_UNAVAILABLE : BILLING_STATE.KNOWN_USAGE,
    providerRequestId: response.id ?? null, finish,
  };

  const { refusal, text } = readOutput(response);
  // A refusal arrives as status "completed" with usage POPULATED — it is billed,
  // and the ledger must record it as such.
  if (refusal !== null) {
    throw Object.assign(new IntelligenceError(INTELLIGENCE_ERROR.REFUSED,
      "The provider declined to answer.", { finishReason: FINISH.REFUSAL }),
      { result: { ...base, finish: FINISH.REFUSAL, outcome: OUTCOME.REFUSED, parsed: null } });
  }
  if (response.status === "incomplete") {
    throw Object.assign(new IntelligenceError(INTELLIGENCE_ERROR.INCOMPLETE,
      "The provider produced an incomplete result.", { finishReason: FINISH.MAX_OUTPUT }),
      { result: { ...base, outcome: OUTCOME.INCOMPLETE, parsed: null } });
  }

  let parsed;
  try { parsed = JSON.parse(text); }
  catch {
    throw Object.assign(new IntelligenceError(INTELLIGENCE_ERROR.MALFORMED,
      "The provider produced an unreadable result.", { finishReason: finish }),
      { result: { ...base, outcome: OUTCOME.MALFORMED, parsed: null } });
  }
  return { ...base, outcome: OUTCOME.OK, parsed, raw: text };
}

const adapter = Object.freeze({
  id: "openai",
  label: "OpenAI",
  configured: (env = process.env) =>
    typeof env.OPENAI_API_KEY === "string" && env.OPENAI_API_KEY.trim().length > 0,
  invoke,
  describeRetryPolicy: () => Object.freeze({
    sdkManagedRetries: SDK_MANAGED_RETRIES,
    coreManagedRetries: MAX_CORE_RETRIES,
    note: "The SDK retries nothing; the Core retries only provably-unbilled attempts.",
  }),
});

export default adapter;
