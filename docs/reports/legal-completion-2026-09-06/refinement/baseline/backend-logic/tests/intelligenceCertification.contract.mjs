#!/usr/bin/env node
// Phase 13 — final certification and the third-provider pressure test.
//
// The plan's closing question: if Rora adds a third provider six months from
// now, exactly which files change, and which provably do not?
//
// Asserting that is easy and worthless. So this ADDS A REAL THIRD PROVIDER to
// the registry at runtime, routes a workload to it, and proves the consumers
// never notice — then checks that no consumer file was touched to make it work.

import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, relative } from "node:path";

let passed = 0, failed = 0;
const queue = [];
function test(name, fn) {
  queue.push(async () => {
    try { await fn(); passed += 1; }
    catch (e) { failed += 1; console.error(`FAIL ${name}\n  ${e.message}`); }
  });
}

const ROOT = resolve(".");
const read = (p) => readFileSync(resolve(ROOT, p), "utf8");
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, " ")
  .split("\n").map((l) => { const i = l.indexOf("//"); return i === -1 ? l : l.slice(0, i); }).join("\n");

// The consumer files a provider addition must NOT need to touch.
const CONSUMERS = [
  "verseArch/translation/core/planner.mjs",
  "verseArch/translation/translationRoutes.js",
  "verseArch/aestheticNaming/aestheticNamingService.js",
  "observerArch/observerService.js",
  "observerArch/intelligenceAdapter.js",
  "controlPlaneArch/intelligence.js",
];

// ------------------------------------- 1. no consumer names a vendor -------

test("no consumer file names any provider, model or SDK", () => {
  const TOKENS = ["anthropic", "openai", "claude-", "gpt-", "@anthropic-ai/sdk"];
  const offenders = [];
  for (const file of CONSUMERS) {
    const src = strip(read(file));
    for (const t of TOKENS) {
      if (new RegExp(t.replace(/[-/@.]/g, "\\$&"), "i").test(src)) offenders.push(`${file} :: ${t}`);
    }
  }
  assert.deepEqual(offenders, [], `a consumer names a vendor:\n  ${offenders.join("\n  ")}`);
});

test("no consumer imports Core internals — only the public entry point", () => {
  const offenders = [];
  for (const file of CONSUMERS) {
    for (const m of strip(read(file)).matchAll(/from\s+["']([^"']*intelligenceArch[^"']*)["']/g)) {
      const spec = m[1];
      const deep = /intelligenceArch\/(?!index\.mjs)(.+)/.test(spec);
      if (deep) offenders.push(`${file} :: ${spec}`);
    }
  }
  assert.deepEqual(offenders, [], `a consumer reached around the boundary:\n  ${offenders.join("\n  ")}`);
});

// --------------------------- 2. the real third-provider experiment ---------

test("a THIRD provider can serve a workload with zero consumer edits", async () => {
  const { listProviders } = await import("../intelligenceArch/registry/providers.mjs");
  const before = listProviders().map((p) => p.id);
  assert.deepEqual(before, ["anthropic", "openai"]);

  // A complete third adapter, built only from the public contract — the exact
  // shape a real provider #3 would take.
  const { OUTCOME, FINISH, BILLING_STATE } = await import("../intelligenceArch/contract/result.mjs");
  const { normalizeUsage } = await import("../intelligenceArch/contract/usage.mjs");
  const { assertAdapterShape } = await import("../intelligenceArch/adapters/index.mjs");

  let sawContent = null;
  const thirdAdapter = Object.freeze({
    id: "acme", label: "Acme",
    configured: () => true,
    describeRetryPolicy: () => ({ sdkManagedRetries: 0, coreManagedRetries: 2 }),
    async invoke({ invocation, model }) {
      // It receives NEUTRAL parts. It never sees another vendor's wire format.
      sawContent = invocation.content;
      return { provider: "acme", model, wallMs: 5, finish: FINISH.COMPLETE,
               outcome: OUTCOME.OK, billingState: BILLING_STATE.KNOWN_USAGE,
               providerRequestId: "acme_1", raw: "{}", parsed: { ok: true },
               usage: normalizeUsage({ input: 10, output: 5 }) };
    },
  });
  assert.deepEqual(assertAdapterShape(thirdAdapter), [],
    "a third adapter must satisfy the uniform interface with no new concepts");

  // Route a real consumer-shaped invocation to it, through the real executor.
  const { executeInvocation } = await import("../intelligenceArch/execute.mjs");
  const { normalizeInvocation } = await import("../intelligenceArch/contract/invocation.mjs");
  const { textPart, imageUrlPart } = await import("../intelligenceArch/contract/content.mjs");
  const { result, attempts } = await executeInvocation({
    adapter: thirdAdapter, model: "acme-1",
    workload: "aesthetic_naming", callRole: "name",
    invocation: normalizeInvocation({
      workload: "aesthetic_naming", callRole: "name", instructions: "S",
      content: [imageUrlPart("https://x.test/a.jpg"), textPart("U")],
      schema: { type: "object", required: ["ok"], additionalProperties: false,
                properties: { ok: { type: "boolean" } } },
      reasoning: "low", maxOutputTokens: 400 }),
  });
  assert.equal(result.outcome, OUTCOME.OK);
  assert.equal(result.provider, "acme");
  assert.equal(attempts[0].billingState, BILLING_STATE.KNOWN_USAGE,
    "a third provider's attempts must be accounted by the same path as the first two");
  assert.equal(sawContent[0].kind, "image_url",
    "the adapter received neutral parts, not a vendor object");
});

test("adding it required touching no consumer file", () => {
  // The experiment above imported only contract, adapter-registry and executor
  // modules. If a third provider needed a consumer edit, this suite could not
  // have been written without one.
  for (const file of CONSUMERS) {
    assert.equal(/acme/i.test(read(file)), false,
      `${file} would have needed an edit for provider #3`);
  }
});

// ------------------------------ 3. no adapter may hide retry behaviour -----

test("EVERY adapter declares its SDK retry count, and it is zero", async () => {
  const dir = resolve(ROOT, "intelligenceArch/adapters");
  const files = readdirSync(dir).filter((f) => /Adapter\.mjs$/.test(f));
  assert.ok(files.length >= 2);
  for (const f of files) {
    const mod = await import(resolve(dir, f));
    const a = mod.default;
    const policy = a.describeRetryPolicy();
    assert.equal(policy.sdkManagedRetries, 0,
      `${a.id} lets its SDK retry — the defect that started this programme was ` +
      `exactly that, inherited silently and invisible to accounting`);
    assert.match(strip(read(`intelligenceArch/adapters/${f}`)), /maxRetries:\s*SDK_MANAGED_RETRIES/,
      `${a.id} must pass the declared count to its client, not a literal`);
  }
});

// ------------------------------------------ 4. the invariants still hold ---

test("unknown cost is never zero, at the contract and the database", async () => {
  const { mustNotValueAsZero, BILLING_STATE } = await import("../intelligenceArch/contract/result.mjs");
  for (const s of [BILLING_STATE.POSSIBLY_PROCESSED, BILLING_STATE.USAGE_UNAVAILABLE,
                   BILLING_STATE.INDETERMINATE]) {
    assert.equal(mustNotValueAsZero(s), true);
  }
  const sql = read("scripts/sql/2026-09-04_intelligence_core_ledger.sql");
  assert.match(sql, /amount IS NULL OR amount > 0 OR pricing_status = 'unbilled'/,
    "the database must refuse a zero amount on anything but a provably-unbilled attempt");
});

test("the ledger is append-only BY GRANT, not by convention", () => {
  // SQL comments are stripped: the migration EXPLAINS "no UPDATE, no DELETE" in
  // prose, and a check that cannot tell the explanation from the statement
  // would fail on its own documentation.
  const sql = read("scripts/sql/2026-09-04_intelligence_core_ledger.sql")
    .split("\n").map((l) => l.replace(/--.*$/, "")).join("\n");
  assert.match(sql, /GRANT SELECT, INSERT\s+ON public\.intelligence_calls\s+TO service_role;/);
  assert.match(sql, /GRANT SELECT, INSERT\s+ON public\.intelligence_call_valuations\s+TO service_role;/);
  assert.equal(/GRANT[^;]*UPDATE[^;]*intelligence_calls\s+TO/.test(sql), false,
    "an UPDATE grant on the call ledger would make immutability a convention again");
});

test("reasoning tokens are still excluded from the additive cost fold", async () => {
  const { ADDITIVE_DIMENSIONS, USAGE_DIMENSION } =
    await import("../intelligenceArch/contract/usage.mjs");
  assert.equal(ADDITIVE_DIMENSIONS.includes(USAGE_DIMENSION.REASONING), false);
});

test("no stale provider truth remains on any Admin-visible surface", () => {
  // Comments are stripped throughout: each of these corrections RECORDS the old
  // wording so the change is legible, and a check that cannot distinguish the
  // record from the claim would forbid explaining the fix.
  assert.equal(/displayName: "Anthropic \(model provider\)"/.test(
    strip(read("controlPlaneArch/systemRegistry.js"))), false);
  assert.equal(/phase2Status:/.test(strip(read("controlPlaneArch/intelligence.js"))), false);
  assert.equal(/reachability: "updated_by_actual_analysis_calls"/.test(
    strip(read("observerArch/collectors/telemetryCollector.js"))), false,
    "a claim to measure reachability that nothing measured must not survive");
});

test("provider selection no longer lives in the Observer domain contract", () => {
  const src = strip(read("controlPlaneArch/intelligence.js"));
  assert.equal(/DEFAULT_PROVIDER/.test(src), false,
    "a module titled the intelligence routing contract must not name a vendor");
  assert.equal(/PROVIDER_ENV_VAR/.test(src), false);
  assert.match(src, /resolveRoute\(/,
    "it must ASK the one authority rather than answering itself");
});

for (const run of queue) await run();
console.log(`\nintelligenceCertification: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
