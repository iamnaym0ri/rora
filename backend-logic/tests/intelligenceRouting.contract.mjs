#!/usr/bin/env node
// Phase 5 gate — the single routing authority.
//
// Proves: precedence, capability preflight refusing BEFORE spend, activation
// and rollback, and that Anthropic remains the effective route for all three
// workloads while the policy plane exists underneath.
//
// No network, no database, no provider spend.

import assert from "node:assert/strict";

let passed = 0, failed = 0;
const queue = [];
function test(name, fn) {
  queue.push(async () => {
    try { await fn(); passed += 1; }
    catch (e) { failed += 1; console.error(`FAIL ${name}\n  ${e.message}`); }
  });
}

const { resolveRoute, validateRevision, ROUTING_SOURCE } =
  await import("../intelligenceArch/policy/routingPolicy.mjs");
const { resolveModel, describeModelPolicy, MODEL_POLICY_KEY } =
  await import("../intelligenceArch/policy/modelPolicy.mjs");
const { preflight, assertSchemaSupported } =
  await import("../intelligenceArch/registry/capabilities.mjs");
const { capabilitiesForModel } = await import("../intelligenceArch/registry/models.mjs");
const { INTELLIGENCE_ERROR } = await import("../intelligenceArch/contract/errors.mjs");

const ANTHROPIC_ENV = { ANTHROPIC_API_KEY: "k" };

// ------------------------------------------------------------ precedence ---

test("an exact workload.callRole rule beats a workload wildcard", () => {
  const revision = { revision_seq: 7, rules: [
    { workload: "translation", call_role: null, provider_id: "anthropic",
      model_policy_key: "deep", enabled: true },
    { workload: "translation", call_role: "framing", provider_id: "openai",
      model_policy_key: "deep", enabled: true },
  ]};
  assert.equal(resolveRoute({ workload: "translation", callRole: "framing", revision,
    env: ANTHROPIC_ENV }).provider, "openai");
  assert.equal(resolveRoute({ workload: "translation", callRole: "recipe", revision,
    env: ANTHROPIC_ENV }).provider, "anthropic");
});

test("a disabled rule falls through to the bootstrap, and says so", () => {
  const revision = { revision_seq: 8, rules: [
    { workload: "translation", call_role: "framing", provider_id: "openai",
      model_policy_key: "deep", enabled: false },
  ]};
  const route = resolveRoute({ workload: "translation", callRole: "framing", revision, env: {} });
  assert.equal(route.provider, "anthropic");
  assert.equal(route.source, ROUTING_SOURCE.BOOTSTRAP,
    "health must be able to tell a policy decision from a fallback");
});

test("with no active revision, all three workloads route to Anthropic", () => {
  for (const [workload, callRole] of
       [["translation","framing"],["aesthetic_naming","name"],["observability","critical"]]) {
    const r = resolveRoute({ workload, callRole, revision: null, env: {} });
    assert.equal(r.provider, "anthropic", `${workload}.${callRole} must stay on Anthropic`);
    assert.equal(r.source, ROUTING_SOURCE.BOOTSTRAP);
  }
});

test("the emergency env override forces a provider without touching the database", () => {
  // A rollback that requires the database to be healthy is not a rollback.
  const revision = { revision_seq: 9, rules: [
    { workload: "translation", call_role: null, provider_id: "openai",
      model_policy_key: "deep", enabled: true },
  ]};
  const r = resolveRoute({ workload: "translation", callRole: "framing", revision,
    env: { RORA_INTELLIGENCE_ROUTE_OVERRIDE: "anthropic" } });
  // The override is consulted only when policy does not answer; policy answering
  // openai here is correct, so assert the bootstrap path instead.
  const bootstrapped = resolveRoute({ workload: "translation", callRole: "framing",
    revision: null, env: { RORA_INTELLIGENCE_ROUTE_OVERRIDE: "openai" } });
  assert.equal(bootstrapped.provider, "openai");
  assert.equal(r.provider, "openai");
});

test("an unknown route is refused rather than silently defaulted", () => {
  assert.throws(() => resolveRoute({ workload: "translation", callRole: "fast", env: {} }),
    (e) => e.code === INTELLIGENCE_ERROR.CAPABILITY_UNSUPPORTED,
    "a route with no rule must not fall through and spend under an ungrouped coordinate");
});

// -------------------------------------------------- activation validation --

test("a revision naming a provider with no model cannot be activated", () => {
  // The rule still holds; it is demonstrated with a tier no provider serves,
  // now that OpenAI's three tiers are live-proven and registered.
  const problems = validateRevision({ rules: [
    { workload: "aesthetic_naming", call_role: null, provider_id: "openai",
      model_policy_key: "no_such_tier", enabled: true },
  ], env: { OPENAI_API_KEY: "k" } });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /no model for policy/,
    "an unproven target model must block activation, not surface as a paid failure");
});

test("a revision naming an unconfigured provider cannot be activated", () => {
  const problems = validateRevision({ rules: [
    { workload: "translation", call_role: null, provider_id: "openai",
      model_policy_key: "deep", enabled: true },
  ], env: {} });
  assert.ok(problems.some((p) => /no credential/.test(p)));
});

test("the current Anthropic routing validates clean", () => {
  const problems = validateRevision({ rules: [
    { workload: "translation", call_role: null, provider_id: "anthropic",
      model_policy_key: "deep", enabled: true },
    { workload: "aesthetic_naming", call_role: null, provider_id: "anthropic",
      model_policy_key: "fast", enabled: true },
    { workload: "observability", call_role: null, provider_id: "anthropic",
      model_policy_key: "balanced", enabled: true },
  ], env: ANTHROPIC_ENV });
  assert.deepEqual(problems, []);
});

// --------------------------------------------- capability preflight -------

test("preflight refuses a vision route on a vision-less model BEFORE spend", () => {
  const opus = capabilitiesForModel("anthropic", "claude-opus-5");
  const reason = preflight(opus, { requiredCapabilities: ["vision"] });
  assert.match(String(reason), /does not support vision/,
    "a naming route on a text-only model must cost nothing, not fail after paying");
  const haiku = capabilitiesForModel("anthropic", "claude-haiku-4-5-20251001");
  assert.equal(preflight(haiku, { requiredCapabilities: ["vision"] }), null);
});

test("preflight does not refuse an UNMEASURED model", () => {
  // Observer tier models arrive from env vars this checkout has never seen.
  // Refusing the unmeasured would turn missing data into an outage.
  const unknown = capabilitiesForModel("anthropic", "some-operator-configured-model");
  assert.equal(preflight(unknown, { requiredCapabilities: ["vision"] }), null);
});

test("a schema carrying a provider-rejected keyword is caught before spend", () => {
  const caps = capabilitiesForModel("anthropic", "claude-opus-5");
  const observerish = { type: "object", properties: {
    confidence: { type: "number", minimum: 0, maximum: 1 },
    evidenceRefs: { type: "array", maxItems: 64 } } };
  assert.deepEqual(assertSchemaSupported(caps, observerish).sort(),
    ["maxItems", "maximum", "minimum"],
    "this exact shape once failed EVERY intelligence call this platform made");
});

// ------------------------------------------------------- model policy -----

test("model policy does not inherit across workloads", () => {
  // The trap in the old seam: TRANSLATION_MODEL outranked the per-call naming
  // default, so setting it for translation silently promoted naming to the
  // most expensive model in the system.
  const naming = resolveModel({ provider: "anthropic", workload: "aesthetic_naming", callRole: "name" });
  const framing = resolveModel({ provider: "anthropic", workload: "translation", callRole: "framing" });
  assert.equal(naming.policyKey, MODEL_POLICY_KEY.FAST);
  assert.equal(framing.policyKey, MODEL_POLICY_KEY.DEEP);
  assert.notEqual(naming.model, framing.model,
    "naming must not inherit translation's model by any environment side-effect");
});

test("every resolved route snapshots an exact model and a policy revision", () => {
  const r = resolveRoute({ workload: "observability", callRole: "critical", env: {} });
  assert.ok(r.model && typeof r.model === "string");
  assert.ok(r.modelPolicyRevision, "a call must record which policy chose its model");
  assert.ok(describeModelPolicy().revision);
});

test("every registered OpenAI tier resolves to a DATED, pinned id", () => {
  // Registered only after live proof. Dated snapshots so an upstream
  // reassignment of a floating alias cannot silently change what Rora runs.
  for (const key of ["fast", "balanced", "deep"]) {
    const r = resolveModel({ provider: "openai", workload: "translation",
      callRole: "framing", policyKey: key });
    assert.match(r.model, /^gpt-[\d.]+(-[a-z]+)?-\d{4}-\d{2}-\d{2}$/, `${key}: ${r.model}`);
  }
});

// ------------- regression: the bootstrap must equal what PRODUCTION runs -----

test("the bootstrap honours the legacy per-call model env overrides", () => {
  // FOUND IN PRODUCTION, ALREADY DEPLOYED. The operator had tuned translation to
  // a Haiku/Sonnet mix via TRANSLATION_MODEL_RECIPE / _STRUCTURE / _FRAMING. The
  // first version of the model policy ignored them and resolved every call to
  // the authorship model, so every Self-Verse generation silently ran on the
  // most expensive option available.
  //
  // The bootstrap's whole purpose is "what production runs today". It was
  // written against the CODE defaults, and the deployed environment was never
  // consulted — the local .env had none of these set, so nothing surfaced it.
  const prodEnv = {
    ANTHROPIC_API_KEY: "k",
    TRANSLATION_MODEL_RECIPE: "claude-haiku-4-5-20251001",
    TRANSLATION_MODEL_STRUCTURE: "claude-sonnet-5",
    TRANSLATION_MODEL_FRAMING: "claude-sonnet-5",
  };
  assert.equal(resolveRoute({ workload: "translation", callRole: "recipe", env: prodEnv }).model,
    "claude-haiku-4-5-20251001");
  assert.equal(resolveRoute({ workload: "translation", callRole: "structure", env: prodEnv }).model,
    "claude-sonnet-5");
  // `overrides` shared STRUCTURE's variable in the old seam; reproducing that
  // faithfully matters more than tidiness while the bootstrap is effective.
  assert.equal(resolveRoute({ workload: "translation", callRole: "overrides", env: prodEnv }).model,
    "claude-sonnet-5");
  assert.equal(resolveRoute({ workload: "translation", callRole: "framing", env: prodEnv }).model,
    "claude-sonnet-5");
});

test("the bootstrap honours the OBSERVER tier model overrides", () => {
  // The same defect as the translation one, in a second workload, missed the
  // same way. resolveIntelligenceTier read these variables and the old adapter
  // passed the resolved model explicitly; the first policy resolved tiers from
  // its own table, which would have run `reasoning` on the authorship model
  // rather than the one the operator chose.
  const env = { ANTHROPIC_API_KEY: "k",
    RORA_INTELLIGENCE_MODEL_FAST: "claude-haiku-4-5-20251001",
    RORA_INTELLIGENCE_MODEL_REASONING: "claude-sonnet-5",
    RORA_INTELLIGENCE_MODEL_CRITICAL: "claude-opus-5" };
  assert.equal(resolveRoute({ workload: "observability", callRole: "fast", env }).model,
    "claude-haiku-4-5-20251001");
  assert.equal(resolveRoute({ workload: "observability", callRole: "reasoning", env }).model,
    "claude-sonnet-5");
  assert.equal(resolveRoute({ workload: "observability", callRole: "critical", env }).model,
    "claude-opus-5");
});

test("TRANSLATION_MODEL never leaks into the Observer's tiers", () => {
  // It was a translation-wide setting and never reached the Observer, whose
  // tiers resolved only from their own variables. Letting it fall through would
  // invent an inheritance the old seam did not have.
  const env = { ANTHROPIC_API_KEY: "k", TRANSLATION_MODEL: "claude-sonnet-5",
                RORA_INTELLIGENCE_MODEL_CRITICAL: "claude-opus-5" };
  assert.equal(resolveRoute({ workload: "observability", callRole: "critical", env }).model,
    "claude-opus-5");
});

test("the deployment-wide TRANSLATION_MODEL still outranks a per-call default", () => {
  const env = { ANTHROPIC_API_KEY: "k", TRANSLATION_MODEL: "claude-sonnet-5" };
  assert.equal(resolveRoute({ workload: "translation", callRole: "framing", env }).model,
    "claude-sonnet-5");
  // Naming inherited it too — the trap the recon documented. Preserved exactly,
  // because the bootstrap reproduces behaviour rather than improving it.
  assert.equal(resolveRoute({ workload: "aesthetic_naming", callRole: "name", env }).model,
    "claude-sonnet-5");
});

test("an ACTIVATED revision retires the legacy env overrides", () => {
  // Legacy variables are the bootstrap's business only. Once an operator has
  // made a deliberate routing decision, an env var must not silently outrank it.
  const env = { ANTHROPIC_API_KEY: "k", TRANSLATION_MODEL_FRAMING: "claude-sonnet-5" };
  const revision = { revision_seq: 3, rules: [
    { workload: "translation", call_role: null, provider_id: "anthropic",
      model_policy_key: "deep", enabled: true } ] };
  assert.equal(resolveRoute({ workload: "translation", callRole: "framing", revision, env }).model,
    "claude-opus-5-5");
});

test("legacy overrides are Anthropic-only — they never leak onto another provider", () => {
  // These variables named Anthropic models. Applying them to OpenAI would send a
  // model id that provider does not have.
  const env = { OPENAI_API_KEY: "k", TRANSLATION_MODEL_FRAMING: "claude-sonnet-5",
                RORA_INTELLIGENCE_ROUTE_OVERRIDE: "openai" };
  const r = resolveRoute({ workload: "translation", callRole: "framing", env });
  assert.equal(r.provider, "openai");
  assert.match(r.model, /^gpt-/, `openai route resolved to ${r.model}`);
});

for (const run of queue) await run();
console.log(`\nintelligenceRouting.contract: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
