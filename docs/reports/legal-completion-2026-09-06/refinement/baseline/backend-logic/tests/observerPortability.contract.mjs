#!/usr/bin/env node
// Phase 11 gate — Observer on the Core, and the dedupe-before-spend fix.
//
// Observer STAYS on Anthropic. What changes is that it can no longer choose a
// vendor, and that its cache stopped sitting downstream of the money.
//
// No network, no provider spend.

import assert from "node:assert/strict";

let passed = 0, failed = 0;
const queue = [];
function test(name, fn) {
  queue.push(async () => {
    try { await fn(); passed += 1; }
    catch (e) { failed += 1; console.error(`FAIL ${name}\n  ${e.message}`); }
  });
}

const fs = await import("node:fs");
const { ANALYSIS_SCHEMA, parseIntelligenceOutput, NULLABLE_ANALYSIS_FIELDS } =
  await import("../controlPlaneArch/intelligence.js");
const { assertStrictSchema } = await import("../intelligenceArch/adapters/openaiAdapter.mjs");
const { assertSchemaSupported } = await import("../intelligenceArch/registry/capabilities.mjs");
const { capabilitiesForModel } = await import("../intelligenceArch/registry/models.mjs");

// ------------------------------------------------- schema portability ------

test("all ten properties are required — the OpenAI strict-mode blocker is gone", () => {
  assert.equal(Object.keys(ANALYSIS_SCHEMA.properties).length, 10);
  assert.equal(ANALYSIS_SCHEMA.required.length, 10);
  assert.equal(assertStrictSchema(ANALYSIS_SCHEMA), null);
});

test("optional MEANING survives as a null union, not as absence", () => {
  for (const field of NULLABLE_ANALYSIS_FIELDS) {
    assert.ok(Array.isArray(ANALYSIS_SCHEMA.properties[field].type),
      `${field} must be nullable`);
    assert.ok(ANALYSIS_SCHEMA.properties[field].type.includes("null"));
  }
  // The two that legitimately refuse null were already required.
  assert.equal(Array.isArray(ANALYSIS_SCHEMA.properties.summary.type), false);
  assert.equal(Array.isArray(ANALYSIS_SCHEMA.properties.severity.type), false);
});

test("the schema carries no keyword Anthropic is known to reject", () => {
  // The incident this guards: minimum/maximum/maxItems in this exact schema
  // made EVERY intelligence call this architecture ever issued fail, while the
  // contract tests stayed green.
  const caps = capabilitiesForModel("anthropic", "claude-opus-5");
  assert.equal(assertSchemaSupported(caps, ANALYSIS_SCHEMA), null);
});

test("the EXISTING parser accepts explicit nulls with no weakening", () => {
  const out = parseIntelligenceOutput({
    summary: "A burst of 503s that recovered.", classification: "availability",
    severity: "noteworthy", confidence: 0.7,
    correlatedSystems: null, evidenceRefs: null, hypothesis: null,
    recommendedInspection: null, recommendedOperationId: null, escalationRequested: null,
  }, { tier: "fast" });
  assert.deepEqual(out.correlatedSystems, []);
  assert.deepEqual(out.evidenceRefs, []);
  assert.equal(out.hypothesis, null);
  assert.equal(out.escalationRequested, false);
  assert.equal(out.executable, false, "output must remain non-executable");
});

test("summary and severity still refuse null — nullability was not applied blindly", () => {
  for (const field of ["summary", "severity"]) {
    assert.throws(() => parseIntelligenceOutput({
      summary: "s", classification: "c", severity: "noteworthy", confidence: 1,
      [field]: null,
    }, { tier: "fast" }));
  }
});

// ------------------------------------------------- one routing authority ---

test("the Observer adapter names no vendor and chooses no model", () => {
  const src = fs.readFileSync("observerArch/intelligenceAdapter.js", "utf8")
    .replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.equal(/"anthropic"|'anthropic'/.test(src), false,
    "the literal provider allowlist must be gone — refusing a vendor was never the Observer's call");
  assert.equal(/\bmodel:\s/.test(src.split("return {")[0]), false,
    "the adapter must not pass a model to the Core");
  assert.match(src, /workload:\s*WORKLOAD\.OBSERVABILITY/);
  assert.match(src, /callRole:\s*tier/);
});

test("tier semantics stay LOCAL to the Observer", () => {
  const src = fs.readFileSync("observerArch/intelligenceAdapter.js", "utf8");
  assert.match(src, /fast:\s*\{\s*reasoning:\s*"low",\s*maxTokens:\s*1_500\s*\}/);
  assert.match(src, /critical:\s*\{\s*reasoning:\s*"max",\s*maxTokens:\s*5_000\s*\}/);
});

// --------------------------------------------- dedupe before the money -----

test("a repeated fingerprint is served from cache WITHOUT a provider call", async () => {
  const { observerService } = await import("../observerArch/observerService.js")
    .then((m) => ({ observerService: m })).catch(() => ({ observerService: null }));
  const src = fs.readFileSync("observerArch/observerService.js", "utf8");
  const dedupeAt = src.indexOf("findAnalysisByFingerprint");
  const callAt = src.indexOf("await intelligence({ tier, context, env })");
  assert.ok(dedupeAt > -1, "there must be a cache lookup");
  assert.ok(dedupeAt < callAt,
    "the cache lookup must precede the provider call — a cache downstream of the money " +
    "can never save a call, only discard one that was already paid for");
});

test("a cache-read failure analyses rather than failing the sweep", () => {
  const src = fs.readFileSync("observerArch/observerService.js", "utf8");
  const block = src.slice(src.indexOf("findAnalysisByFingerprint"),
                          src.indexOf("await intelligence({ tier, context, env })"));
  assert.match(block, /catch/,
    "if the cache cannot be consulted, the right answer is to do the work");
});

test("a cached hit reports providerCalled:false so budgets are not charged for it", () => {
  const src = fs.readFileSync("observerArch/observerService.js", "utf8");
  assert.match(src, /return \{ \.\.\.cached, providerCalled: false \}/,
    "per-tier call budgets count providerCalled; a cache hit must not consume one");
});

for (const run of queue) await run();
console.log(`\nobserverPortability.contract: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
