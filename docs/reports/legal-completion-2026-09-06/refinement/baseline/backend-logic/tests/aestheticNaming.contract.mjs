#!/usr/bin/env node
// Phase 8 gate — aesthetic naming on the Core.
//
// The business contract must be BIT-IDENTICAL. Naming is a batch job whose
// every failure mode converges on `null` so the builder keeps its placeholder,
// and that convergence is load-bearing: an aesthetic that was never recorded is
// not recoverable, a placeholder name is. Migrating the provider must not
// change which inputs produce a name.
//
// No network, no provider spend, no database — enforced by running with NO
// provider credential in the environment, and asserted by a test below.

import assert from "node:assert/strict";

let passed = 0, failed = 0;
const queue = [];
function test(name, fn) {
  queue.push(async () => {
    try { await fn(); passed += 1; }
    catch (e) { failed += 1; console.error(`FAIL ${name}\n  ${e.message}`); }
  });
}

// NO CREDENTIAL, DELIBERATELY.
//
// An earlier version of this file set a fake key and let the failure path run
// for real. `invoke()` then reached api.anthropic.com, got a 401, and — because
// the local .env points at the PRODUCTION database — wrote the failed attempt
// into the production ledger. Four rows of "failed aesthetic naming" that no
// user or job ever triggered, misrepresenting the reliability of a live
// workload, from a suite whose own header claimed no network.
//
// A contract suite must not be able to reach a provider or a production table.
// Routing to a provider with no credential makes that structural: invoke()
// refuses at the configured check, which runs BEFORE a run is opened and before
// any request is built.
// TWO guards, because the first one on its own was not enough — twice.
//
// Attempt 1 deleted the credentials at the top of the file. shared/db.js calls
// dotenv.config() during the import chain and put them straight back, so the
// failure path made real calls and wrote to the production ledger.
//
// Attempt 2 used a route override naming a provider with no adapter. That held
// only while routing came from the environment bootstrap: the moment a routing
// REVISION was activated, policy outranked the override, naming resolved to a
// real provider with a real key, and the suite leaked live calls again.
//
// So the guard that actually holds is the absence of a CREDENTIAL, applied
// AFTER every import has run (see the bottom of this file, immediately before
// the queue). invoke() checks `adapter.configured(env)` before opening a run
// and before building a request, and no routing policy can supply a key.
// The route override stays as defence in depth.
process.env.RORA_INTELLIGENCE_ROUTE_OVERRIDE = "no-such-provider";
const svc = await import("../verseArch/aestheticNaming/aestheticNamingService.js");
const src = await import("node:fs").then((fs) =>
  fs.readFileSync("verseArch/aestheticNaming/aestheticNamingService.js", "utf8"));

// ------------------------------------------------- the boundary itself -----

test("the service emits NEUTRAL content parts, never a vendor wire object", () => {
  assert.equal(/type:\s*"image"/.test(src), false,
    "an Anthropic image block in a naming business rule is the coupling this removes");
  assert.match(src, /imageUrlPart\(/);
  assert.match(src, /textPart\(/);
});

test("the service names no model and no vendor", () => {
  for (const token of ["anthropic", "openai", "claude", "gpt-", "callKind", "CALL_KIND"]) {
    assert.equal(new RegExp(`\\b${token}`, "i").test(src.replace(/\/\/.*$/gm, "")), false,
      `naming still references ${token}`);
  }
});

test("it asks whether its WORKLOAD's provider is configured, not whether a vendor is", () => {
  assert.match(src, /isWorkloadProviderConfigured\(WORKLOAD\.AESTHETIC_NAMING\)/);
  assert.equal(/isModelProviderConfigured/.test(src), false);
});

test("it consumes the full result, not just parsed — accounting is central now", () => {
  // The old call destructured { parsed } and threw away usage, model, wall time
  // and the provider request id, so naming had zero durable cost coverage.
  assert.match(src, /await invoke\(\{/);
});

// ------------------------------------------- the business contract holds ---

const SEED = { imageUrl: "https://example.test/i.jpg", captions: ["a", "b"],
               nearestCanonical: [{ title: "Cottagecore", sim: 0.81 }], clusterSize: 12 };

async function withInvoke(impl, run) {
  const mod = await import("../intelligenceArch/index.mjs");
  const original = mod.invoke;
  // The service imports `invoke` by binding, so exercise the contract through
  // the documented failure surfaces instead of monkey-patching a live binding.
  return run(original);
}

test("an unroutable/unconfigured workload returns null before any work", async () => {
  const r = await svc.nameEmergentAesthetic(SEED);
  assert.equal(r, null, "no credential must be a silent fallback, not a throw");
});

test("a non-http image url returns null without calling anything", async () => {
  assert.equal(await svc.nameEmergentAesthetic({ ...SEED, imageUrl: "file:///etc/passwd" }), null);
  assert.equal(await svc.nameEmergentAesthetic({ ...SEED, imageUrl: null }), null);
  assert.equal(await svc.nameEmergentAesthetic({ ...SEED, imageUrl: "javascript:alert(1)" }), null);
});

test("a provider failure returns null — the builder keeps its placeholder", async () => {
  // invoke() refuses at the configured check, which is BEFORE a run is opened
  // and before a request is built. The contract under test is the convergence
  // on null, and it is exercised without a credential, a socket, or a row.
  const r = await svc.nameEmergentAesthetic({ ...SEED, imageUrl: "https://example.test/x.jpg" });
  assert.equal(r, null, "every failure mode must converge on null");
});

test("this suite cannot reach a provider or a production table", async () => {
  // No credential for ANY registered provider, checked at run time rather than
  // at import time — that distinction is the whole fix.
  const { listProviders, isProviderConfigured } =
    await import("../intelligenceArch/registry/providers.mjs");
  for (const p of listProviders()) {
    assert.equal(isProviderConfigured(p.id), false,
      `${p.id} still has a credential — this suite can spend money and write to production`);
  }
  // And the refusal happens before a run is opened or a request is built,
  // whatever the active routing policy says.
  const { INTELLIGENCE_ERROR } = await import("../intelligenceArch/contract/errors.mjs");
  const { invoke } = await import("../intelligenceArch/invoke.mjs");
  const { textPart } = await import("../intelligenceArch/contract/content.mjs");
  await assert.rejects(
    invoke({ workload: "aesthetic_naming", callRole: "name", instructions: "S",
             content: [textPart("U")],
             schema: { type: "object", required: ["a"], additionalProperties: false,
                       properties: { a: { type: "string" } } },
             reasoning: "low", maxOutputTokens: 10 }),
    (e) => e.code === INTELLIGENCE_ERROR.UNCONFIGURED,
    "invoke must refuse before opening a run when no provider is configured");
});

test("the fallback surface is unchanged: 5 return-null statements, 6 conditions", () => {
  // Six failure CONDITIONS converge on five statements — the neighbour guard
  // covers both a name that restates a neighbour and a name with no word longer
  // than two characters, because namesANeighbour() returns true for each.
  // Pinned exactly: an extra return would be a new silent-failure path, and a
  // missing one would be a throw reaching the builder.
  const returns = (src.match(/return null;/g) || []).length;
  assert.equal(returns, 5, `expected exactly 5 null returns, found ${returns}`);
  for (const guard of [
    /isWorkloadProviderConfigured\(WORKLOAD\.AESTHETIC_NAMING\)\) return null;/,
    /\/\^https\?:.*\) return null;/,
    /if \(!title\) return null;/,
    /namesANeighbour\(title, nearestCanonical\)/,
    /catch \(err\)/,
  ]) assert.match(src, guard, `a fallback guard is missing: ${guard}`);
});

test("the schema, bounds and neighbour guard are untouched", () => {
  assert.match(src, /required:\s*\["title",\s*"subtitle",\s*"tags"\]/);
  assert.match(src, /additionalProperties:\s*false/);
  assert.match(src, /minItems:\s*1/);
  assert.match(src, /namesANeighbour\(title, nearestCanonical\)/);
  assert.match(src, /clean\(parsed\?\.subtitle, SUBTITLE_MAX\)/);
});

test("the call still asks for a bounded 400-token, low-reasoning judgement", () => {
  assert.match(src, /reasoning:\s*"low"/);
  assert.match(src, /maxOutputTokens:\s*400/);
});

test("naming's route is a FAST tier — a batch label is not authorship work", async () => {
  const { policyKeyForRoute, MODEL_POLICY_KEY } =
    await import("../intelligenceArch/policy/modelPolicy.mjs");
  assert.equal(policyKeyForRoute("aesthetic_naming", "name"), MODEL_POLICY_KEY.FAST);
});

test("naming requires VISION, and preflight would refuse a text-only model", async () => {
  const { normalizeInvocation } = await import("../intelligenceArch/contract/invocation.mjs");
  const { imageUrlPart, textPart } = await import("../intelligenceArch/contract/content.mjs");
  const { preflight } = await import("../intelligenceArch/registry/capabilities.mjs");
  const { capabilitiesForModel } = await import("../intelligenceArch/registry/models.mjs");
  const inv = normalizeInvocation({
    workload: "aesthetic_naming", callRole: "name", instructions: "S",
    content: [imageUrlPart("https://x.test/a.jpg"), textPart("U")],
    schema: { type: "object", required: ["title"], additionalProperties: false,
              properties: { title: { type: "string" } } },
    reasoning: "low", maxOutputTokens: 400 });
  assert.deepEqual(inv.requiredCapabilities, ["vision"],
    "the invocation must DECLARE its need for vision, not discover it by failing");
  const textOnly = capabilitiesForModel("anthropic", "claude-opus-5");
  assert.match(String(preflight(textOnly, { requiredCapabilities: inv.requiredCapabilities })),
    /does not support vision/);
});

// AFTER every import — dotenv has finished restoring the environment by now, so
// this is the last word. Deleting these at the top of the file did not work.
for (const provider of ["ANTHROPIC_API_KEY", "OPENAI_API_KEY"]) delete process.env[provider];

for (const run of queue) await run();
console.log(`\naestheticNaming.contract: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
