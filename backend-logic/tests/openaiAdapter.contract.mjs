#!/usr/bin/env node
// Phase 7 gate — OpenAI request mapping, normalization and routability.
//
// The mocked half runs here. The LIVE half was satisfied on 2026-09-04 by
// scripts/intelligence/openaiLiveProof.mjs, which made one real call per schema
// per candidate model: all four translation schemas, the naming schema WITH
// vision, and the required-nullable Observer canonical form, all under strict
// mode with store:false. Models were registered only after that passed.
//
// No network, no SDK, no provider spend.

import assert from "node:assert/strict";

let passed = 0, failed = 0;
const queue = [];
function test(name, fn) {
  queue.push(async () => {
    try { await fn(); passed += 1; }
    catch (e) { failed += 1; console.error(`FAIL ${name}\n  ${e.message}`); }
  });
}

const { buildRequest, toOpenAIContent, assertStrictSchema, normalizeOpenAIUsage, readOutput }
  = await import("../intelligenceArch/adapters/openaiAdapter.mjs");
const adapter = (await import("../intelligenceArch/adapters/openaiAdapter.mjs")).default;
const { textPart, imageUrlPart } = await import("../intelligenceArch/contract/content.mjs");

const STRICT = { type: "object", additionalProperties: false,
  required: ["title"], properties: { title: { type: "string" } } };

// ------------------------------------------------------ request mapping ----

test("neutral parts map to input_text / input_image, in order", () => {
  const mapped = toOpenAIContent([imageUrlPart("https://x.test/a.jpg"), textPart("hello")]);
  assert.deepEqual(mapped, [
    { type: "input_image", image_url: "https://x.test/a.jpg" },
    { type: "input_text", text: "hello" },
  ]);
});

test("store:false is ALWAYS sent", () => {
  const r = buildRequest({ model: "m", instructions: "S", content: [textPart("U")],
    schema: STRICT, reasoning: "low", maxOutputTokens: 400 });
  assert.equal(r.store, false,
    "the Responses API stores by default and the account has no retention agreement");
});

test("the schema rides text.format as a strict json_schema", () => {
  const r = buildRequest({ model: "m", instructions: "S", content: [textPart("U")],
    schema: STRICT, reasoning: "high", maxOutputTokens: 100 });
  assert.equal(r.text.format.type, "json_schema");
  assert.equal(r.text.format.strict, true);
  assert.equal(r.reasoning.effort, "high");
  assert.equal(r.max_output_tokens, 100);
});

test("no safety identifier is sent unless one is supplied", () => {
  const r = buildRequest({ model: "m", instructions: "S", content: [textPart("U")],
    schema: STRICT, reasoning: "low", maxOutputTokens: 10 });
  assert.equal("safety_identifier" in r, false);
  const withId = buildRequest({ model: "m", instructions: "S", content: [textPart("U")],
    schema: STRICT, reasoning: "low", maxOutputTokens: 10, safetyIdentifier: "sha256:abc" });
  assert.equal(withId.safety_identifier, "sha256:abc");
});

// ------------------------------------------------------- strict schema -----

test("a schema with an optional property is refused BEFORE spend", () => {
  // The exact Observer shape before Phase 11: ten properties, four required.
  const loose = { type: "object", additionalProperties: false,
    required: ["summary"], properties: { summary: { type: "string" }, hypothesis: { type: "string" } } };
  const problems = assertStrictSchema(loose);
  assert.ok(problems && /not required: hypothesis/.test(problems[0]));
});

test("a schema without additionalProperties:false is refused", () => {
  const open = { type: "object", required: ["a"], properties: { a: { type: "string" } } };
  assert.ok(assertStrictSchema(open).some((p) => /additionalProperties/.test(p)));
});

test("the required-nullable canonical form passes strict validation", () => {
  // Proven acceptable to Anthropic by live call; this asserts the other half.
  const canonical = { type: "object", additionalProperties: false,
    required: ["summary", "hypothesis"],
    properties: { summary: { type: "string" }, hypothesis: { type: ["string", "null"] } } };
  assert.equal(assertStrictSchema(canonical), null);
});

test("nested objects are validated too, not just the root", () => {
  const nested = { type: "object", additionalProperties: false, required: ["inner"],
    properties: { inner: { type: "object", properties: { x: { type: "string" } } } } };
  const problems = assertStrictSchema(nested);
  assert.ok(problems.some((p) => p.includes("/inner")), "a loose nested object must be caught");
});

// --------------------------------------------------- response handling -----

test("usage maps to the six dimensions, with cached subtracted from input", () => {
  const u = normalizeOpenAIUsage({
    input_tokens: 100, output_tokens: 50,
    input_tokens_details: { cached_tokens: 20, cache_write_tokens: 5 },
    output_tokens_details: { reasoning_tokens: 30 },
  });
  // OpenAI's cached_tokens is a SUBSET of input_tokens. Rora's `input`
  // dimension means ORDINARY UNCACHED input, so the subset is subtracted here
  // rather than special-cased at valuation — otherwise every cached token would
  // be billed twice, once at the full input rate and once at the cached rate.
  // This assertion previously expected 100 and encoded that double count.
  assert.equal(u.input, 80);
  assert.equal(u.cachedInput, 20);
  assert.equal(u.input + u.cachedInput, 100, "the dimensions must reconcile to the provider total");
  assert.equal(u.cacheWrite5m, 5);
  assert.equal(u.cacheWrite1h, null, "OpenAI reports one cache-write figure; the other is not invented");
  assert.equal(u.reasoning, 30);
  assert.equal(u.completeness, "complete");
});

test("a refusal is recognised — and it arrives BILLED", () => {
  const { refusal, text } = readOutput({ status: "completed",
    output: [{ content: [{ type: "refusal", refusal: "I can't help with that." }] }] });
  assert.equal(text, null);
  assert.match(refusal, /can't help/);
  // The response carries usage, so the ledger records it as known_usage.
  const u = normalizeOpenAIUsage({ input_tokens: 81, output_tokens: 11 });
  assert.equal(u.completeness, "complete");
});

test("output_text is read from the structured output block", () => {
  const { text } = readOutput({ status: "completed",
    output: [{ content: [{ type: "output_text", text: '{"title":"ok"}' }] }] });
  assert.equal(text, '{"title":"ok"}');
});

// -------------------------------------------------------- adapter shape ----

test("the adapter declares zero SDK retries, like every adapter must", () => {
  assert.equal(adapter.describeRetryPolicy().sdkManagedRetries, 0);
});

test("PHASE 7 CLOSED: OpenAI is routable now that models are live-proven", async () => {
  // This assertion is inverted from its Phase 7-partial form, and the inversion
  // IS the certification: models were registered only after one real call per
  // schema succeeded (scripts/intelligence/openaiLiveProof.mjs, 2026-09-04).
  const { resolveModel } = await import("../intelligenceArch/policy/modelPolicy.mjs");
  const { validateRevision } = await import("../intelligenceArch/policy/routingPolicy.mjs");
  for (const key of ["fast", "balanced", "deep"]) {
    const r = resolveModel({ provider: "openai", workload: "translation",
      callRole: "framing", policyKey: key });
    assert.ok(r.model, `openai has no model for the ${key} tier`);
    assert.match(r.model, /^gpt-[\d.]+(-[a-z]+)?-\d{4}-\d{2}-\d{2}$/,
      `${r.model} must be a DATED, pinned id so an upstream reassignment cannot change what Rora runs`);
  }
  const problems = validateRevision({ rules: [{ workload: "translation", call_role: null,
    provider_id: "openai", model_policy_key: "deep", enabled: true }],
    env: { OPENAI_API_KEY: "k" } });
  assert.deepEqual(problems, [], "a proven OpenAI revision must now validate clean");
});

test("model tiers are matched to task weight, not applied uniformly", async () => {
  const { policyKeyForRoute, MODEL_POLICY_KEY } =
    await import("../intelligenceArch/policy/modelPolicy.mjs");
  // Closed-menu classification must not sit on the authorship model. The old
  // seam ran the cheapest, most mechanical call in the pipeline on the most
  // expensive model available, on every generation.
  assert.equal(policyKeyForRoute("translation", "recipe"), MODEL_POLICY_KEY.FAST);
  assert.equal(policyKeyForRoute("aesthetic_naming", "name"), MODEL_POLICY_KEY.FAST);
  assert.equal(policyKeyForRoute("observability", "fast"), MODEL_POLICY_KEY.FAST);
  // The only call that writes prose a user reads.
  assert.equal(policyKeyForRoute("translation", "framing"), MODEL_POLICY_KEY.DEEP);
  assert.notEqual(policyKeyForRoute("translation", "recipe"),
    policyKeyForRoute("translation", "framing"),
    "classification and authorship must not share a tier");
});

for (const run of queue) await run();
console.log(`\nopenaiAdapter.contract: ${passed} passed, ${failed} failed`);
console.log("live proof: scripts/intelligence/openaiLiveProof.mjs (run 2026-09-04, all schemas OK).");
process.exit(failed === 0 ? 0 : 1);
