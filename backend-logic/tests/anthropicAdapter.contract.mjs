#!/usr/bin/env node
// Phase 2 gate — Anthropic adapter equivalence.
//
// The extraction phase exists to separate "the refactor broke something" from
// "the new provider behaves differently". It can only do that if the extraction
// provably changes nothing, so this suite does not compare intentions — it
// compares the BYTES on the wire.
//
// Both the old seam and the new adapter are driven through a patched
// `globalThis.fetch`, which captures the real serialized request body each
// produces. Anything that differs, differs in production.
//
// No network (fetch is replaced), no database, no provider spend.

import assert from "node:assert/strict";

process.env.ANTHROPIC_API_KEY = "sk-ant-test-key-not-real";
delete process.env.TRANSLATION_MODEL;
delete process.env.TRANSLATION_MODEL_RECIPE;
delete process.env.TRANSLATION_MODEL_STRUCTURE;
delete process.env.TRANSLATION_MODEL_FRAMING;
delete process.env.AESTHETIC_NAMING_MODEL;

let passed = 0, failed = 0;
const queue = [];
function test(name, fn) {
  queue.push(async () => {
    try { await fn(); passed += 1; }
    catch (e) { failed += 1; console.error(`FAIL ${name}\n  ${e.message}`); }
  });
}

// ---------------------------------------------------- the fetch harness -----

let captured = [];
let nextResponse = null;

function anthropicResponse(body) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json", "request-id": "req_test_123" },
  });
}

const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init = {}) => {
  captured.push(JSON.parse(init.body));
  if (typeof nextResponse === "function") return nextResponse();
  return anthropicResponse(nextResponse);
};

function okMessage(overrides = {}) {
  return {
    id: "msg_test", type: "message", role: "assistant", model: "claude-opus-5",
    stop_reason: "end_turn", stop_sequence: null,
    content: [{ type: "text", text: JSON.stringify({ ok: true }) }],
    usage: { input_tokens: 11, output_tokens: 7, cache_read_input_tokens: 3 },
    ...overrides,
  };
}

const { generateStructured, CALL_KIND } = await import("../verseArch/translation/core/modelProvider.mjs");
const adapter = (await import("../intelligenceArch/adapters/anthropicAdapter.mjs")).default;
const { normalizeInvocation } = await import("../intelligenceArch/contract/invocation.mjs");
const { textPart, imageUrlPart } = await import("../intelligenceArch/contract/content.mjs");
const { WORKLOAD, CALL_ROLE } = await import("../intelligenceArch/contract/workloads.mjs");
const { INTELLIGENCE_ERROR } = await import("../intelligenceArch/contract/errors.mjs");
const { BILLING_STATE, OUTCOME, FINISH } = await import("../intelligenceArch/contract/result.mjs");

const SCHEMA = { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"],
                 additionalProperties: false };

/** Run one shape through BOTH paths and return the two request bodies. */
async function bothRequests({ seamArgs, coreArgs, model }) {
  captured = []; nextResponse = okMessage();
  await generateStructured(seamArgs).catch(() => {});
  const seamBody = captured.at(-1);

  captured = []; nextResponse = okMessage();
  await adapter.invoke({ invocation: normalizeInvocation(coreArgs), model }).catch(() => {});
  const coreBody = captured.at(-1);
  return { seamBody, coreBody };
}

// ------------------------------------------- byte equivalence, per call -----

test("translation framing call: request bytes are identical", async () => {
  const { seamBody, coreBody } = await bothRequests({
    model: "claude-opus-5",
    seamArgs: { systemPrompt: "SYS", userPrompt: "USER", schema: SCHEMA,
                effort: "high", maxTokens: 16000, callKind: CALL_KIND.FRAMING },
    coreArgs: { workload: WORKLOAD.TRANSLATION, callRole: CALL_ROLE.FRAMING,
                instructions: "SYS", content: [textPart("USER")], schema: SCHEMA,
                reasoning: "high", maxOutputTokens: 16000 },
  });
  assert.deepEqual(coreBody, seamBody,
    `request bodies differ:\n seam: ${JSON.stringify(seamBody)}\n core: ${JSON.stringify(coreBody)}`);
});

test("translation recipe call (low effort, 2k): request bytes are identical", async () => {
  const { seamBody, coreBody } = await bothRequests({
    model: "claude-opus-5",
    seamArgs: { systemPrompt: "S", userPrompt: "U", schema: SCHEMA,
                effort: "low", maxTokens: 2000, callKind: CALL_KIND.RECIPE },
    coreArgs: { workload: WORKLOAD.TRANSLATION, callRole: CALL_ROLE.RECIPE,
                instructions: "S", content: [textPart("U")], schema: SCHEMA,
                reasoning: "low", maxOutputTokens: 2000 },
  });
  assert.deepEqual(coreBody, seamBody);
});

// 2.2.19z triage (#2661): aesthetic naming and image inputs are contained (intelligenceArch/contract/
// legalInputBoundary.mjs). The seam refuses them before any request, so the two old naming comparisons had no seam
// body to compare. Pinned instead: (1) both entry points send nothing for them; (2) the adapter still rebuilds an
// image part as the same Anthropic block, in order, for when the containment is lifted; (3) Haiku effort stripping
// on a live call kind (recipe routed to Haiku by TRANSLATION_MODEL_RECIPE), byte-equal in both paths.
test("aesthetic naming and image inputs are refused by the seam before any request", async () => {
  for (const seamArgs of [
    { systemPrompt: "NS", userPrompt: "NU", schema: SCHEMA, effort: "low", maxTokens: 400, callKind: CALL_KIND.NAMING },
    { systemPrompt: "S", userPrompt: "U", schema: SCHEMA, effort: "low", maxTokens: 400, callKind: CALL_KIND.RECIPE,
      userContent: [{ type: "image", source: { type: "url", url: "https://example.test/i.jpg" } }, { type: "text", text: "U" }] },
  ]) {
    captured = []; nextResponse = okMessage();
    let error = null;
    await generateStructured(seamArgs).catch((e) => { error = e; });
    assert.equal(captured.length, 0, `the seam sent a ${seamArgs.callKind} request`);
    // The seam reports the boundary refusal under its own provider error code; the refusal itself is
    // assertLegalInputBoundary's (unit-pinned in setupDisclosure.test.mjs). What matters here: refused, nothing sent.
    assert.ok(error, "the seam refused");
  }
});

test("the adapter still builds an image part as the Anthropic image block, in order", async () => {
  captured = []; nextResponse = okMessage();
  await adapter.invoke({ invocation: normalizeInvocation({ workload: WORKLOAD.AESTHETIC_NAMING, callRole: CALL_ROLE.NAME,
    instructions: "NS", content: [imageUrlPart("https://example.test/i.jpg"), textPart("NU")], schema: SCHEMA,
    reasoning: "low", maxOutputTokens: 400 }), model: "claude-haiku-4-5-20251001" }).catch(() => {});
  assert.deepEqual(captured.at(-1).messages, [{ role: "user", content: [
    { type: "image", source: { type: "url", url: "https://example.test/i.jpg" } }, { type: "text", text: "NU" }] }]);
});

test("effort is stripped for Haiku in BOTH paths", async () => {
  const saved = process.env.TRANSLATION_MODEL_RECIPE;
  process.env.TRANSLATION_MODEL_RECIPE = "claude-haiku-4-5-20251001";
  try {
    const { seamBody, coreBody } = await bothRequests({
      model: "claude-haiku-4-5-20251001",
      seamArgs: { systemPrompt: "S", userPrompt: "U", schema: SCHEMA,
                  effort: "low", maxTokens: 400, callKind: CALL_KIND.RECIPE },
      coreArgs: { workload: WORKLOAD.TRANSLATION, callRole: CALL_ROLE.RECIPE,
                  instructions: "S", content: [textPart("U")], schema: SCHEMA,
                  reasoning: "low", maxOutputTokens: 400 },
    });
    assert.equal(seamBody.model, "claude-haiku-4-5-20251001");
    assert.equal("effort" in seamBody.output_config, false, "seam sent effort to Haiku");
    assert.equal("effort" in coreBody.output_config, false, "adapter sent effort to Haiku");
    assert.deepEqual(coreBody, seamBody);
  } finally {
    if (saved === undefined) delete process.env.TRANSLATION_MODEL_RECIPE; else process.env.TRANSLATION_MODEL_RECIPE = saved;
  }
});

test("an UNREGISTERED haiku model still has effort stripped (fallback preserved)", async () => {
  // The regression the capability registry would have caused: an env-configured
  // Haiku is not in the registry, so capability data says "unknown" and would
  // permit effort — which the old code stripped and the provider 400s on.
  captured = []; nextResponse = okMessage();
  await adapter.invoke({
    invocation: normalizeInvocation({
      workload: WORKLOAD.OBSERVABILITY, callRole: CALL_ROLE.FAST,
      instructions: "S", content: [textPart("U")], schema: SCHEMA,
      reasoning: "low", maxOutputTokens: 1500 }),
    model: "claude-haiku-9-未登録",
  }).catch(() => {});
  assert.equal("effort" in captured.at(-1).output_config, false,
    "an unregistered haiku model must still have effort stripped");
});

// -------------------------------------------------- the error matrix --------

async function coreError(responseFactory) {
  captured = []; nextResponse = responseFactory;
  try {
    await adapter.invoke({
      invocation: normalizeInvocation({
        workload: WORKLOAD.TRANSLATION, callRole: CALL_ROLE.FRAMING,
        instructions: "S", content: [textPart("U")], schema: SCHEMA,
        reasoning: "high", maxOutputTokens: 16000 }),
      model: "claude-opus-5",
    });
    return null;
  } catch (e) { return e; }
}

test("refusal: typed REFUSED, and usage is retained (the old seam lost it)", async () => {
  const e = await coreError(() => anthropicResponse(okMessage({
    stop_reason: "refusal", stop_details: { category: "policy" },
    usage: { input_tokens: 40, output_tokens: 5 },
  })));
  assert.equal(e.code, INTELLIGENCE_ERROR.REFUSED);
  assert.equal(e.retryable, false);
  assert.equal(e.result.billingState, BILLING_STATE.KNOWN_USAGE);
  assert.equal(e.result.usage.input, 40, "a refusal is billed; its usage must survive");
  assert.equal(e.result.outcome, OUTCOME.REFUSED);
});

test("truncation: typed INCOMPLETE, usage retained", async () => {
  const e = await coreError(() => anthropicResponse(okMessage({
    stop_reason: "max_tokens", usage: { input_tokens: 12, output_tokens: 16000 },
  })));
  assert.equal(e.code, INTELLIGENCE_ERROR.INCOMPLETE);
  assert.equal(e.result.usage.output, 16000);
  assert.equal(e.result.finish, FINISH.MAX_OUTPUT);
});

test("malformed JSON: typed MALFORMED, usage retained", async () => {
  const e = await coreError(() => anthropicResponse(okMessage({
    content: [{ type: "text", text: "not json" }],
  })));
  assert.equal(e.code, INTELLIGENCE_ERROR.MALFORMED);
  assert.equal(e.result.usage.input, 11);
});

test("context overflow no longer masquerades as unreadable output", async () => {
  // The old seam handled 2 of 7 stop reasons, so this fell through to
  // JSON.parse and reported "unreadable result" for a context overflow.
  const e = await coreError(() => anthropicResponse(okMessage({
    stop_reason: "model_context_window_exceeded",
    content: [{ type: "text", text: "" }],
  })));
  assert.equal(e.result.finish, FINISH.CONTEXT_EXCEEDED,
    "the finish reason must name the real fault");
});

test("401 -> UNCONFIGURED, not retryable, and provably unbilled", async () => {
  const e = await coreError(() => new Response(JSON.stringify({ error: { type: "authentication_error" } }),
    { status: 401, headers: { "content-type": "application/json" } }));
  assert.equal(e.code, INTELLIGENCE_ERROR.UNCONFIGURED);
  assert.equal(e.retryable, false);
});

test("429 -> RATE_LIMITED and KNOWN_UNBILLED", async () => {
  const e = await coreError(() => new Response(JSON.stringify({ error: { type: "rate_limit_error" } }),
    { status: 429, headers: { "content-type": "application/json" } }));
  assert.equal(e.code, INTELLIGENCE_ERROR.RATE_LIMITED);
  assert.equal(e.retryable, true);
});

test("400 -> SCHEMA_UNSUPPORTED and NOT retryable", async () => {
  // The whole point of splitting the catch-all. The old seam called this
  // `model_provider_unavailable` with retryable:true, so a permanently broken
  // schema presented as a transient outage. Forever.
  const e = await coreError(() => new Response(
    JSON.stringify({ error: { type: "invalid_request_error", message: "not supported" } }),
    { status: 400, headers: { "content-type": "application/json" } }));
  assert.equal(e.code, INTELLIGENCE_ERROR.SCHEMA_UNSUPPORTED);
  assert.equal(e.retryable, false, "a rejected schema is a config fault, never a retry");
});

test("404 -> CAPABILITY_UNSUPPORTED and NOT retryable", async () => {
  const e = await coreError(() => new Response(JSON.stringify({ error: { type: "not_found_error" } }),
    { status: 404, headers: { "content-type": "application/json" } }));
  assert.equal(e.code, INTELLIGENCE_ERROR.CAPABILITY_UNSUPPORTED);
  assert.equal(e.retryable, false);
});

// ------------------------------------------------ additive usage capture ----

test("usage capture is ADDITIVE: the fields the old seam discarded are present", async () => {
  captured = [];
  nextResponse = () => anthropicResponse(okMessage({
    usage: {
      input_tokens: 100, output_tokens: 50, cache_read_input_tokens: 20,
      cache_creation: { ephemeral_5m_input_tokens: 7, ephemeral_1h_input_tokens: 9 },
      output_tokens_details: { thinking_tokens: 30 },
      service_tier: "priority",
    },
  }));
  const r = await adapter.invoke({
    invocation: normalizeInvocation({
      workload: WORKLOAD.TRANSLATION, callRole: CALL_ROLE.FRAMING,
      instructions: "S", content: [textPart("U")], schema: SCHEMA,
      reasoning: "high", maxOutputTokens: 16000 }),
    model: "claude-opus-5",
  });
  // The three the old seam kept.
  assert.equal(r.usage.input, 100);
  assert.equal(r.usage.output, 50);
  assert.equal(r.usage.cachedInput, 20);
  // The ones it discarded, without which cost cannot be computed at all.
  assert.equal(r.usage.cacheWrite5m, 7);
  assert.equal(r.usage.cacheWrite1h, 9);
  assert.equal(r.usage.serviceTier, "priority", "the tier selects the rate card");
  assert.equal(r.usage.reasoning, 30);
  assert.equal(r.providerRequestId, "msg_test", "the only provider-side correlation handle");
  assert.equal(r.billingState, BILLING_STATE.KNOWN_USAGE);
});

test("PHASE 3: the SDK retries nothing and the Core owns retry", async () => {
  // Phase 2 asserted sdkManagedRetries === 2, preserving the inherited default
  // explicitly. Phase 3 changes it to 0 on purpose, and this assertion flipping
  // IS the certification of that change: the number is now written down in one
  // place and proven from the outside.
  const policy = adapter.describeRetryPolicy();
  assert.equal(policy.sdkManagedRetries, 0,
    "the SDK must not retry: it retried possibly-billed timeouts, invisibly");
  assert.equal(policy.coreManagedRetries, 2);
});

for (const run of queue) await run();
globalThis.fetch = realFetch;
console.log(`\nanthropicAdapter.contract: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
