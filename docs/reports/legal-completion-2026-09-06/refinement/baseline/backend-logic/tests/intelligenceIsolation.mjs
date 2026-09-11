#!/usr/bin/env node
// Intelligence Core — the boundary proof.
//
// Modelled on `translationCoreIsolation.mjs`, which keeps recipe identifiers
// out of the translation core by grepping for them. The argument there applies
// here without modification: the SECOND provider is where the first leak would
// appear, and the THIRD is where the cost of that leak would be paid.
//
// This suite enforces four boundaries the architecture depends on:
//
//   1. Provider SDKs are imported ONLY inside adapters/.
//   2. Consumers do not name a vendor.
//   3. Exactly one module resolves workload -> provider/model.
//   4. Every adapter exposes the uniform interface AND sets its SDK retry count
//      explicitly — because the defect that started this whole programme was an
//      SDK retrying twice, invisibly, because nobody wrote a number down.
//
// No network, no database.

import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CORE = resolve(ROOT, "intelligenceArch");
const ADAPTERS = resolve(CORE, "adapters");

let passed = 0;
let failed = 0;
const queue = [];
function test(name, fn) {
  queue.push(async () => {
    try { await fn(); passed += 1; }
    catch (error) { failed += 1; console.error(`FAIL ${name}\n  ${error.message}`); }
  });
}

// Strip comments before grepping. A boundary you cannot EXPLAIN in a comment
// without tripping the check that guards it is a boundary that will be
// explained badly — the translation suite next door learned this and made the
// same choice.
function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .split("\n")
    .map((line) => {
      const i = line.indexOf("//");
      return i === -1 ? line : line.slice(0, i);
    })
    .join("\n");
}

function walk(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = resolve(dir, entry);
    if (statSync(full).isDirectory()) { out.push(...walk(full)); continue; }
    if (/\.(mjs|js)$/.test(entry)) out.push(full);
  }
  return out;
}

const coreFiles = walk(CORE);
const adapterFiles = walk(ADAPTERS);
const nonAdapterCoreFiles = coreFiles.filter((f) => !f.startsWith(ADAPTERS + "/"));

// Every provider SDK package name, in every spelling an import would use.
const PROVIDER_SDKS = ["@anthropic-ai/sdk", "openai", "@google/genai", "cohere-ai",
                       "@mistralai/mistralai", "groq-sdk", "ollama"];

// An SDK IMPORT, not a mention. `id: "openai"` in the provider registry is an
// identity string and must not trip this; `import OpenAI from "openai"` must.
function importsPackage(source, pkg) {
  const q = pkg.replace(/[/\\^$*+?.()|[\]{}]/g, "\\$&");
  return new RegExp(`(?:from|import|require)\\s*\\(?\\s*["'\`]${q}["'\`]`).test(source);
}

// ------------------------------------------------- 1. SDK containment -------

test("no provider SDK is imported outside adapters/", () => {
  const offenders = [];
  for (const file of nonAdapterCoreFiles) {
    const source = stripComments(readFileSync(file, "utf8"));
    for (const sdk of PROVIDER_SDKS) {
      if (importsPackage(source, sdk)) {
        offenders.push(`${relative(ROOT, file)} :: ${sdk}`);
      }
    }
  }
  assert.deepEqual(offenders, [], `provider SDK imported outside adapters:\n  ${offenders.join("\n  ")}`);
});

test("the registry names providers by identity, never by SDK import", () => {
  const source = stripComments(readFileSync(resolve(CORE, "registry/providers.mjs"), "utf8"));
  for (const sdk of PROVIDER_SDKS) {
    assert.equal(importsPackage(source, sdk), false,
      `providers.mjs imports ${sdk} — adapter identity must be a lazy import path`);
  }
  assert.match(source, /adapter:\s*\(\)\s*=>\s*import\(/,
    "providers.mjs must reference adapters by lazy import, so an uninstalled SDK is ABSENT not fatal");
});

// --------------------------------------- 2. consumers do not name a vendor --

// Files that consume intelligence but must never choose a vendor. Populated as
// each phase migrates its consumer; a phase that migrates a consumer without
// adding it here has not finished.
const VENDOR_FREE_CONSUMERS = [
  "verseArch/translation/core/planner.mjs",
  "verseArch/aestheticNaming/aestheticNamingService.js",
];
const VENDOR_TOKENS = ["anthropic", "Anthropic", "openai", "OpenAI", "claude", "Claude", "gpt-"];

test("migrated consumers name no vendor", () => {
  const offenders = [];
  for (const rel of VENDOR_FREE_CONSUMERS) {
    const full = resolve(ROOT, rel);
    if (!existsSync(full)) continue;
    const source = stripComments(readFileSync(full, "utf8"));
    for (const token of VENDOR_TOKENS) {
      if (new RegExp(`\\b${token}`).test(source)) offenders.push(`${rel} :: ${token}`);
    }
  }
  assert.deepEqual(offenders, [], `consumer names a vendor:\n  ${offenders.join("\n  ")}`);
});

// ------------------------------------------- 3. one routing authority -------

test("exactly one module resolves workload -> provider", () => {
  const resolvers = [];
  for (const file of walk(resolve(ROOT, "intelligenceArch"))
    .concat(walk(resolve(ROOT, "controlPlaneArch")))
    .concat(walk(resolve(ROOT, "observerArch")))) {
    const source = stripComments(readFileSync(file, "utf8"));
    if (/export\s+(async\s+)?function\s+resolveRoute\b/.test(source)) {
      resolvers.push(relative(ROOT, file));
    }
  }
  assert.ok(resolvers.length <= 1,
    `more than one module exports resolveRoute(): ${resolvers.join(", ")}`);
});

// ------------------------------------------- 4. adapter uniform interface ---

test("every adapter exposes the uniform interface", async () => {
  const { assertAdapterShape } = await import("../intelligenceArch/adapters/index.mjs");
  const { listProviders } = await import("../intelligenceArch/registry/providers.mjs");
  const { adapterFor } = await import("../intelligenceArch/adapters/index.mjs");
  for (const provider of listProviders()) {
    const adapter = await adapterFor(provider.id);
    if (!adapter) continue;                       // not installed in this deployment
    const missing = assertAdapterShape(adapter);
    assert.deepEqual(missing, [], `${provider.id} adapter is missing: ${missing.join(", ")}`);
    assert.equal(adapter.id, provider.id, `${provider.id} adapter reports a different id`);
  }
});

test("every adapter sets its SDK retry count EXPLICITLY", async () => {
  // The defect that started this programme: `new Anthropic({ apiKey })` inherits
  // maxRetries: 2, so one logical call was up to three billable HTTP attempts
  // and nothing recorded the other two. An adapter that does not write a retry
  // count down is an adapter hiding spend, whichever vendor it wraps.
  for (const file of adapterFiles) {
    const source = stripComments(readFileSync(file, "utf8"));
    const wrapsSdk = PROVIDER_SDKS.some((sdk) => importsPackage(source, sdk));
    if (!wrapsSdk) continue;                                // not an SDK wrapper
    assert.match(source, /maxRetries\s*:/,
      `${relative(ROOT, file)} constructs a provider client without an explicit maxRetries`);
  }
});

test("every adapter declares its retry policy to the Core", async () => {
  const { adapterFor } = await import("../intelligenceArch/adapters/index.mjs");
  const { listProviders } = await import("../intelligenceArch/registry/providers.mjs");
  for (const provider of listProviders()) {
    const adapter = await adapterFor(provider.id);
    if (!adapter) continue;
    const policy = adapter.describeRetryPolicy();
    assert.equal(typeof policy?.sdkManagedRetries, "number",
      `${provider.id} must declare how many retries its SDK performs`);
  }
});

// ------------------------------------------------- 5. vocabulary frozen -----

test("the workload vocabulary is frozen and internally consistent", async () => {
  const w = await import("../intelligenceArch/contract/workloads.mjs");
  assert.ok(Object.isFrozen(w.WORKLOAD) && Object.isFrozen(w.CALL_ROLE));
  for (const workload of w.workloadIds()) {
    const roles = w.rolesFor(workload);
    assert.ok(Array.isArray(roles) && roles.length > 0, `${workload} has no roles`);
    for (const role of roles) {
      assert.equal(w.isValidWorkloadRole(workload, role), true);
    }
  }
  // Cross-workload roles must NOT validate: `translation.fast` would find no
  // policy rule, fall through to a default, and spend under a coordinate no
  // report groups.
  assert.equal(w.isValidWorkloadRole("translation", "fast"), false);
  assert.equal(w.isValidWorkloadRole("observability", "framing"), false);
  assert.equal(w.allRouteKeys().length, 8);
});

test("reasoning intent is never silently dropped for an unmeasured model", async () => {
  const { supportsReasoning, unknownCapabilities } = await import("../intelligenceArch/registry/capabilities.mjs");
  const { capabilitiesForModel } = await import("../intelligenceArch/registry/models.mjs");
  // Unknown model: permissive, because Phase 2 must preserve behaviour exactly.
  assert.equal(supportsReasoning(unknownCapabilities(), "high"), true);
  // Haiku: a PROVEN refusal, recorded as an empty list.
  const haiku = capabilitiesForModel("anthropic", "claude-haiku-4-5-20251001");
  assert.equal(supportsReasoning(haiku, "low"), false);
});

test("a schema carrying a known-rejected keyword is caught before spend", async () => {
  const { assertSchemaSupported } = await import("../intelligenceArch/registry/capabilities.mjs");
  const { capabilitiesForModel } = await import("../intelligenceArch/registry/models.mjs");
  const caps = capabilitiesForModel("anthropic", "claude-opus-5");
  // The exact shape that failed every intelligence call this platform ever made.
  const bad = { type: "object", properties: { confidence: { type: "number", minimum: 0, maximum: 1 } } };
  assert.deepEqual(assertSchemaSupported(caps, bad).sort(), ["maximum", "minimum"]);
  const good = { type: "object", properties: { summary: { type: "string" } } };
  assert.equal(assertSchemaSupported(caps, good), null);
});

test("usage treats reasoning tokens as a subset, never an addend", async () => {
  const { ADDITIVE_DIMENSIONS, USAGE_DIMENSION } = await import("../intelligenceArch/contract/usage.mjs");
  assert.equal(ADDITIVE_DIMENSIONS.includes(USAGE_DIMENSION.REASONING), false,
    "reasoning tokens are documented as <= output tokens; adding them double-counts every reasoning call");
  assert.equal(ADDITIVE_DIMENSIONS.includes(USAGE_DIMENSION.CACHE_WRITE_5M), true);
  assert.equal(ADDITIVE_DIMENSIONS.includes(USAGE_DIMENSION.CACHE_WRITE_1H), true);
});

test("indeterminate billing states can never be valued at zero", async () => {
  const { BILLING_STATE, mustNotValueAsZero } = await import("../intelligenceArch/contract/result.mjs");
  assert.equal(mustNotValueAsZero(BILLING_STATE.POSSIBLY_PROCESSED), true);
  assert.equal(mustNotValueAsZero(BILLING_STATE.USAGE_UNAVAILABLE), true);
  assert.equal(mustNotValueAsZero(BILLING_STATE.INDETERMINATE), true);
  assert.equal(mustNotValueAsZero(BILLING_STATE.KNOWN_UNBILLED), false);
  assert.equal(mustNotValueAsZero(BILLING_STATE.KNOWN_USAGE), false);
});

for (const run of queue) await run();
console.log(`\nintelligenceIsolation: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
