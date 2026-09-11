#!/usr/bin/env node
// Phase 6 gate — Admin economics reads and health truth.
//
// Proves the three-state discipline (no calls / unpriced / unavailable are
// different answers, none of them zero), that reads never expose user identity,
// that the privilege tiering is right, and that health stops answering
// "configured" when asked "healthy".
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

const { createIntelligenceReadModel } = await import("../intelligenceArch/adminReadModel.mjs");
const { foldIntelligenceHealth, HEALTH } = await import("../intelligenceArch/health/intelligenceHealth.mjs");
const { ACTION_TIERS } = await import("../moderationArch/privilege/privilegePolicyGate.js")
  .then((m) => ({ ACTION_TIERS: m.ACTION_TIERS ?? null }))
  .catch(() => ({ ACTION_TIERS: null }));

// A minimal chainable Supabase double. Every builder method returns the same
// object, and the object is thenable, so `await db.from(x).select().gte(...)`
// resolves to { data, error } exactly as the real client does.
function fakeDb(tables) {
  return {
    from(name) {
      let rows = [...(tables[name] || [])];
      const api = {
        select() { return api; },
        order() { return api; },
        limit() { return api; },
        eq(col, val) { rows = rows.filter((r) => r[col] === val); return api; },
        in(col, vals) { rows = rows.filter((r) => vals.includes(r[col])); return api; },
        gte(col, val) { rows = rows.filter((r) => String(r[col]) >= String(val)); return api; },
        async maybeSingle() { return { data: rows[0] || null, error: null }; },
        then(resolve, reject) { return Promise.resolve({ data: rows, error: null }).then(resolve, reject); },
      };
      return api;
    },
  };
}

const CALLS = [
  { call_id: "c1", workload: "translation", call_role: "framing", provider: "anthropic",
    model: "claude-opus-5", outcome: "ok", error_code: null, billing_state: "known_usage",
    http_status: 200, wall_ms: 800, started_at: new Date().toISOString() },
  { call_id: "c2", workload: "translation", call_role: "framing", provider: "anthropic",
    model: "claude-opus-5", outcome: "failed", error_code: "timeout",
    billing_state: "possibly_processed", http_status: null, wall_ms: 10000,
    started_at: new Date().toISOString() },
];

// ------------------------------------------------- three-state discipline --

test("an empty window is NOT_APPLICABLE, not zero spend", async () => {
  const m = createIntelligenceReadModel({ db: fakeDb({ intelligence_calls: [] }) });
  const r = await m.economics();
  assert.equal(r.state, "not_applicable");
  assert.equal(r.spend, undefined, "no data must not render as a total of zero");
});

test("spend is reported as incomplete when any attempt is unpriced", async () => {
  const m = createIntelligenceReadModel({ db: fakeDb({
    intelligence_calls: CALLS,
    intelligence_call_valuations: [
      { call_id: "c1", valuation_seq: 1, pricing_status: "priced", currency: "USD", amount: "0.0175" },
      { call_id: "c2", valuation_seq: 1, pricing_status: "indeterminate", currency: null, amount: null },
    ],
  })});
  const r = await m.economics();
  assert.equal(r.state, "ok");
  assert.equal(r.spend.isComplete, false,
    "a total that silently excludes a possibly-billed timeout is a wrong number");
  assert.equal(r.spend.indeterminateAttempts, 1);
  assert.ok(r.spend.amount > 0);
});

test("the latest valuation wins, and history does not double-count", async () => {
  const m = createIntelligenceReadModel({ db: fakeDb({
    intelligence_calls: [CALLS[0]],
    intelligence_call_valuations: [
      { call_id: "c1", valuation_seq: 1, pricing_status: "unknown_model", currency: null, amount: null },
      { call_id: "c1", valuation_seq: 2, pricing_status: "priced", currency: "USD", amount: "0.02" },
    ],
  })});
  const r = await m.economics();
  assert.equal(r.spend.amount, 0.02);
  assert.equal(r.totalAttempts, 1, "two valuations of one call are one attempt");
});

test("economics responses carry no user identity", async () => {
  const m = createIntelligenceReadModel({ db: fakeDb({
    intelligence_calls: CALLS,
    intelligence_call_valuations: [{ call_id: "c1", valuation_seq: 1, pricing_status: "priced",
                                     currency: "USD", amount: "0.01" }],
  })});
  const json = JSON.stringify(await m.economics());
  assert.equal(/user_id|userId/.test(json), false,
    "economics reads are aggregate-only; per-user drill-down needs a separate root action");
});

test("reliability surfaces possibly-billed attempts as their own number", async () => {
  const m = createIntelligenceReadModel({ db: fakeDb({ intelligence_calls: CALLS }) });
  const r = await m.reliability();
  assert.equal(r.billing.possiblyProcessed, 1,
    "an operator must be able to see attempts that may have been paid for and cannot be valued");
  assert.equal(r.outcomes.ok, 1);
  assert.ok(r.latencyMs.p95 !== null);
});

// ------------------------------------------------------------- health ------

test("a configured but unrouted provider is IDLE, never unhealthy", () => {
  const fold = foldIntelligenceHealth({ recentCalls: [], revision: null,
    env: { ANTHROPIC_API_KEY: "k", OPENAI_API_KEY: "k" } });
  const openai = fold.providers.find((p) => p.providerId === "openai");
  assert.equal(openai.routed, false);
  assert.equal(openai.state, HEALTH.IDLE,
    "an installed provider with no route must not make the platform look unhealthy");
});

test("a routed provider with NO recent evidence is UNKNOWN, not healthy", () => {
  const fold = foldIntelligenceHealth({ recentCalls: [], revision: null,
    env: { ANTHROPIC_API_KEY: "k" } });
  const anthropic = fold.providers.find((p) => p.providerId === "anthropic");
  assert.equal(anthropic.routed, true);
  assert.equal(anthropic.state, HEALTH.UNKNOWN,
    "the old collector called a non-empty API key string HEALTHY; absence of evidence is not health");
});

test("a routed provider with no credential is UNAVAILABLE", () => {
  const fold = foldIntelligenceHealth({ recentCalls: [], revision: null, env: {} });
  const anthropic = fold.providers.find((p) => p.providerId === "anthropic");
  assert.equal(anthropic.state, HEALTH.UNAVAILABLE);
});

test("a shape failure degrades only its own route, not the whole provider", () => {
  const fold = foldIntelligenceHealth({
    recentCalls: [
      { workload: "translation", call_role: "framing", provider: "anthropic", outcome: "ok",
        error_code: null, billing_state: "known_usage", http_status: 200 },
      { workload: "aesthetic_naming", call_role: "name", provider: "anthropic", outcome: "failed",
        error_code: "capability_unsupported", billing_state: "known_unbilled", http_status: 400 },
    ],
    revision: null, env: { ANTHROPIC_API_KEY: "k" } });
  const naming = fold.routes.find((r) => r.route === "aesthetic_naming.name");
  const framing = fold.routes.find((r) => r.route === "translation.framing");
  assert.equal(naming.state, HEALTH.DEGRADED, "text succeeding must not mark a vision route healthy");
  assert.equal(framing.state, HEALTH.HEALTHY);
});

test("every route reports which authority chose it", () => {
  const fold = foldIntelligenceHealth({ recentCalls: [], revision: null, env: { ANTHROPIC_API_KEY: "k" } });
  assert.equal(fold.routes.length, 8);
  for (const r of fold.routes) {
    assert.ok(r.source, "health must distinguish a policy decision from a bootstrap fallback");
    assert.equal(r.provider, "anthropic");
  }
});

// ---------------------------------------------------------- privilege ------

test("economics reads are admin-tier; every mutation is root; halt is mod", async () => {
  const src = await import("node:fs").then((fs) =>
    fs.readFileSync("moderationArch/privilege/privilegePolicyGate.js", "utf8"));
  assert.match(src, /view_intelligence_economics:\s*"admin"/);
  for (const action of ["manage_intelligence_providers", "manage_intelligence_routing",
                        "manage_intelligence_model_policy", "manage_intelligence_pricing",
                        "revalue_intelligence_calls"]) {
    assert.match(src, new RegExp(`${action}:\\s*"root"`), `${action} must be root-only`);
  }
  // The safe direction is cheap: an emergency stop nobody can reach is not one.
  assert.match(src, /halt_intelligence_routing:\s*"mod"/);
});

for (const run of queue) await run();
console.log(`\nintelligenceAdmin.contract: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
