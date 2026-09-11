import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  COLLECTION_MECHANISM,
  HEALTH_STATE,
  OBSERVATION_KIND,
  deriveHealth,
  makeObservation,
} from "../controlPlaneArch/observation.js";
import { observerReadOnlyProof } from "../controlPlaneArch/observerContract.js";
import { ANALYSIS_SEVERITY, INTELLIGENCE_TIER, shouldEscalate } from "../controlPlaneArch/intelligence.js";
import { ACTOR_KIND, observerActor } from "../controlPlaneArch/actor.js";
import { makeRecommendation, assertRecommendationCannotExecute } from "../controlPlaneArch/recommendation.js";
import { listObservationSources } from "../controlPlaneArch/systemRegistry.js";
import { anomalyCandidate, reconcileAnomalies, severityForHealth } from "../observerArch/anomalyEngine.js";
import { COLLECTORS, collectAll, runCollector } from "../observerArch/collectors/index.js";
import { runRealtimeCanary } from "../observerArch/collectors/realtimeCollector.js";
import { buildIntelligenceContext } from "../observerArch/contextBuilder.js";
import { analyzeInfrastructure } from "../observerArch/intelligenceAdapter.js";
import { redactOperationalData } from "../observerArch/redaction.js";
import { isPrivPortalApiPath } from "../moderationArch/privilege/privPortalRouteAllowlist.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let passed = 0;

async function check(name, fn) {
  try {
    await fn();
    passed += 1;
    process.stdout.write(`✓ ${name}\n`);
  } catch (error) {
    process.stderr.write(`✗ ${name}\n${error.stack}\n`);
    process.exitCode = 1;
  }
}

function obs({ sourceId = "probe.database.primary", observedAt, implication, freshnessSeconds = 60 }) {
  return makeObservation({
    systemId: "postgres.primary", sourceId, mechanism: COLLECTION_MECHANISM.PROBE,
    kind: OBSERVATION_KIND.REACHABILITY, observedAt, value: { ok: implication === HEALTH_STATE.HEALTHY },
    healthImplication: implication, freshnessSeconds,
  });
}

await check("registry implements all 41 declared observation sources after closure", () => {
  const sources = listObservationSources();
  assert.equal(sources.length, 41);
  assert.equal(sources.filter((entry) => entry.status === "implemented").length, 41);
  assert.deepEqual(sources.filter((entry) => entry.status !== "implemented"), []);
});

await check("every implemented registry source has a concrete resident collector target", () => {
  const targets = new Set(COLLECTORS.flatMap((collector) => collector.targets.map((target) => `${target.systemId}:${target.sourceId}`)));
  const missing = listObservationSources()
    .filter((entry) => entry.status === "implemented")
    .filter((entry) => !targets.has(`${entry.systemId}:${entry.sourceId}`))
    .map((entry) => `${entry.systemId}:${entry.sourceId}`);
  assert.deepEqual(missing, []);
  assert.equal(COLLECTORS.length, 15);
  assert.equal(targets.size, 41);
});

await check("observation normalization rejects undeclared sources", () => {
  assert.throws(() => makeObservation({
    systemId: "postgres.primary", sourceId: "invented.source", mechanism: "poll", kind: "reachability",
    observedAt: new Date(), healthImplication: "healthy",
  }), (error) => error.code === "observation_source_undeclared");
});

await check("stale source evidence outranks a healthy sample from another source", () => {
  const now = new Date("2026-08-29T12:00:00.000Z");
  const health = deriveHealth({
    systemId: "postgres.primary", now,
    observations: [
      obs({ observedAt: "2026-08-29T11:50:00.000Z", implication: HEALTH_STATE.HEALTHY, freshnessSeconds: 60 }),
      makeObservation({ systemId: "postgres.primary", sourceId: "readiness.supabase_ping", mechanism: "poll", kind: "reachability", observedAt: "2026-08-29T11:59:50.000Z", value: true, healthImplication: HEALTH_STATE.HEALTHY, freshnessSeconds: 60 }),
    ],
  });
  assert.equal(health.state, HEALTH_STATE.STALE);
  assert.equal(health.reason, "one_or_more_sources_past_freshness_window");
});

await check("collector isolation emits unknown evidence and continues other collectors", async () => {
  const target = { systemId: "postgres.primary", sourceId: "postgres.connection_stats", mechanism: "poll", freshnessSeconds: 60 };
  const result = await collectAll({
    collectors: [
      { collectorId: "broken", targets: [target], collect: async () => { throw Object.assign(new Error("token=secret"), { code: "boom" }); } },
      { collectorId: "good", targets: [target], collect: async ({ now }) => [makeObservation({ ...target, kind: "reachability", observedAt: now, value: true, healthImplication: "healthy" })] },
    ],
    config: { maxConcurrentCollectors: 2, collectorTimeoutMs: 1_000 },
  });
  assert.equal(result.results.length, 2);
  assert.equal(result.sourcesFailed, 1);
  assert.equal(result.observations[0].healthImplication, HEALTH_STATE.UNKNOWN);
  assert.equal(result.observations[1].healthImplication, HEALTH_STATE.HEALTHY);
});

await check("collector timeout is bounded and represented as unknown evidence", async () => {
  const target = { systemId: "postgres.primary", sourceId: "postgres.connection_stats", mechanism: "poll", freshnessSeconds: 60 };
  const result = await runCollector({
    collectorId: "timeout-witness", targets: [target],
    collect: async () => new Promise(() => {}),
  }, { timeoutMs: 15 });
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "collector_timeout");
  assert.equal(result.observations[0].healthImplication, HEALTH_STATE.UNKNOWN);
});

await check("realtime canary measures actual self-delivery without product writes", async () => {
  let handler;
  const channel = {
    on(_type, _filter, fn) { handler = fn; return this; },
    subscribe(fn) { queueMicrotask(() => fn("SUBSCRIBED")); return this; },
    async send(message) { queueMicrotask(() => handler({ payload: message.payload })); return "ok"; },
  };
  const client = { channel: () => channel, removeChannel: async () => "ok" };
  const result = await runRealtimeCanary({ client, timeoutMs: 500 });
  assert.equal(result.delivered, true);
  assert.equal(typeof result.latencyMs, "number");
});

await check("redaction removes credential-shaped fields and inline material", () => {
  const redacted = redactOperationalData({ password: "hunter2", nested: { authorization: "Bearer abc.def.ghi", safe: "postgres://user:pass@db/x" } });
  const encoded = JSON.stringify(redacted);
  assert(!encoded.includes("hunter2"));
  assert(!encoded.includes("abc.def.ghi"));
  assert(!encoded.includes("user:pass"));
  assert(encoded.includes("[REDACTED]"));
});

await check("anomaly fingerprints are stable and critical substrate outage severity is deterministic", () => {
  const health = { systemId: "postgres.primary", state: "unavailable", reason: "observed_unavailable", source: "probe.database.primary", observedAt: "2026-08-29T12:00:00Z", basis: {} };
  assert.equal(severityForHealth(health), "critical");
  assert.equal(anomalyCandidate(health).fingerprint, anomalyCandidate({ ...health }).fingerprint);
});

await check("anomaly persistence carries durable observation evidence references", async () => {
  let created = null;
  const health = { systemId: "postgres.primary", state: "unavailable", reason: "observed_unavailable", source: "probe.database.primary", observedAt: "2026-08-29T12:00:00Z", basis: {} };
  await reconcileAnomalies({
    healthSnapshot: { systems: [{ health, observations: [{ id: "evidence-observation-id" }] }] },
    model: {
      listAnomalies: async () => [],
      createAnomaly: async (row) => { created = { id: "anomaly-id", ...row }; return created; },
      updateAnomaly: async () => { throw new Error("not expected"); },
    },
    now: new Date("2026-08-29T12:00:00Z"),
  });
  assert.deepEqual(created.evidence_refs, ["observation:evidence-observation-id"]);
});

await check("anomaly episodes confirm, deduplicate, flap and resolve through durable state", async () => {
  let nextId = 1;
  const rows = [];
  const model = {
    listAnomalies: async () => rows.map((row) => ({ ...row })),
    createAnomaly: async (row) => { const created = { id: `a-${nextId++}`, analysis_ids: [], recommendation_ids: [], ...row }; rows.push(created); return { ...created }; },
    updateAnomaly: async (id, patch) => { const index = rows.findIndex((row) => row.id === id); rows[index] = { ...rows[index], ...patch }; return { ...rows[index] }; },
  };
  const bad = { systemId: "postgres.primary", state: "degraded", reason: "observed_degraded", source: "postgres.connection_stats", observedAt: "2026-08-29T12:00:00Z", basis: {} };
  const good = { ...bad, state: "healthy", reason: "observed_healthy" };
  const snapshot = (health, id) => ({ systems: [{ health, observations: [{ id }] }] });

  let result = await reconcileAnomalies({ healthSnapshot: snapshot(bad, "o-1"), model, now: new Date("2026-08-29T12:00:00Z") });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, "candidate");
  assert.equal(result.newCandidates.length, 1);
  result = await reconcileAnomalies({ healthSnapshot: snapshot(bad, "o-2"), model, now: new Date("2026-08-29T12:05:00Z") });
  assert.equal(result.newlyConfirmed.length, 1);
  assert.equal(rows.length, 1);

  await reconcileAnomalies({ healthSnapshot: snapshot(good, "o-3"), model, now: new Date("2026-08-29T12:10:00Z") });
  await reconcileAnomalies({ healthSnapshot: snapshot(bad, "o-4"), model, now: new Date("2026-08-29T12:15:00Z") });
  await reconcileAnomalies({ healthSnapshot: snapshot(good, "o-5"), model, now: new Date("2026-08-29T12:20:00Z") });
  await reconcileAnomalies({ healthSnapshot: snapshot(bad, "o-6"), model, now: new Date("2026-08-29T12:25:00Z") });
  assert.equal(rows[0].flapping, true);
  assert.equal(rows[0].transition_count, 4);

  await reconcileAnomalies({ healthSnapshot: snapshot(good, "o-7"), model, now: new Date("2026-08-29T12:30:00Z") });
  result = await reconcileAnomalies({ healthSnapshot: snapshot(good, "o-8"), model, now: new Date("2026-08-29T12:35:00Z") });
  assert.equal(result.recovered.length, 1);
  assert.equal(rows[0].status, "resolved");
  assert.deepEqual(rows[0].evidence_refs, ["observation:o-1", "observation:o-2", "observation:o-4", "observation:o-6"]);
});

await check("tier routing retains deterministic no-call path and logical escalation", () => {
  assert.deepEqual(shouldEscalate({ severity: ANALYSIS_SEVERITY.CRITICAL, question: "database_reachable" }), { escalate: false, tier: null, reason: "question_is_deterministic" });
  assert.equal(shouldEscalate({ severity: ANALYSIS_SEVERITY.NOTEWORTHY }).tier, INTELLIGENCE_TIER.FAST);
  assert.equal(shouldEscalate({ severity: ANALYSIS_SEVERITY.ANOMALOUS }).tier, INTELLIGENCE_TIER.REASONING);
  assert.equal(shouldEscalate({ severity: ANALYSIS_SEVERITY.CRITICAL }).tier, INTELLIGENCE_TIER.CRITICAL);
});

await check("intelligence adapter hands its tier to the Core and parses non-executable structure", async () => {
  // The Observer no longer NAMES A MODEL. It hands its logical tier to the
  // Intelligence Core as a call role and the routing policy resolves the
  // provider and model — that split is the whole point of having one routing
  // authority. What the Observer keeps is the tier judgement itself, and the
  // guarantee that the tier it asked for is the tier that runs.
  let seen = null;
  const result = await analyzeInfrastructure({
    tier: "fast",
    context: { json: "{}" },
    env: { ANTHROPIC_API_KEY: "k", RORA_INTELLIGENCE_PROVIDER: "anthropic",
           RORA_INTELLIGENCE_MODEL_FAST: "configured-fast" },
    providerCall: async (input) => {
      seen = input;
      return { parsed: { summary: "Measured degradation needs inspection.", classification: "latency",
                         severity: "noteworthy", confidence: 0.7 },
               provider: "anthropic", model: "resolved-by-policy", wallMs: 2, usage: {} };
    },
  });
  assert.equal(seen.workload, "observability");
  assert.equal(seen.callRole, "fast", "the requested tier must reach the Core unchanged");
  assert.equal(seen.model, undefined, "the Observer must not choose a model");
  assert.equal(seen.reasoning, "low", "the tier's deliberation budget is still the Observer's");
  assert.equal(seen.maxOutputTokens, 1500);
  assert.equal(result.status, "completed");
  assert.equal(result.result.executable, false);
});

await check("unroutable provider returns unavailable and never silently substitutes", async () => {
  // The GUARANTEE is unchanged: an unserviceable provider yields `unavailable`,
  // makes no call, and is never quietly answered by a different tier.
  //
  // The failure MESSAGE changed, and legitimately. It used to say the
  // modelProvider seam "does not implement" the provider, which was true when
  // one file hardcoded a single vendor. Provider support is now a registry
  // question, and choosing a vendor was never the Observer's decision to make —
  // so the reason is now that the workload's route has no configured provider.
  let called = false;
  const result = await analyzeInfrastructure({
    tier: "critical", context: { json: "{}" },
    env: { RORA_INTELLIGENCE_PROVIDER: "local", RORA_INTELLIGENCE_MODEL_CRITICAL: "local-critical" },
    providerCall: async () => { called = true; },
  });
  assert.equal(result.status, "unavailable");
  assert.equal(called, false, "an unroutable provider must cost nothing");
  assert.equal(result.result, null, "no tier substitution: there is no analysis to show");
  assert.ok(result.failureReason, "an unavailable result must say why");
});

await check("bounded context excludes secret material and private Verse content", () => {
  const context = buildIntelligenceContext({
    tier: "fast",
    anomaly: { id: "a", system_id: "postgres.primary", source_id: "x", classification: "c", severity: "moderate", reason: "r", occurrence_count: 2, first_observed_at: "x", last_observed_at: "y" },
    healthSnapshot: { systems: [], correlation: { correlated: false } },
    observations: [{ systemId: "postgres.primary", value: { database_url: "postgres://secret" } }],
  });
  assert(context.chars <= 8_000);
  assert(!context.json.includes("postgres://secret"));
  assert.equal(JSON.parse(context.json).contract.versePrivateContentIncluded, false);
});

await check("recommendations remain advisory even when approved operation id is registered", () => {
  const recommendation = makeRecommendation({
    actor: observerActor("rora.observer.resident"),
    recommendedOperationId: "ops.embed_jobs.reap_stale",
    scope: "system:worker.embed",
    rationale: "Stale locks are accumulating.", confidence: 0.8, evidenceRefs: ["observation:x"], analysisTier: "reasoning",
  });
  assert.equal(recommendation.recommendedBy.kind, ACTOR_KIND.OBSERVER);
  assert.deepEqual(assertRecommendationCannotExecute(recommendation), []);
});

await check("observer read-only proof remains exhaustive and empty", () => {
  assert.deepEqual(observerReadOnlyProof(), []);
});

await check("all Phase 3 browser routes are admitted by the canonical allowlist", () => {
  for (const route of [
    "/control-plane/health", "/control-plane/observations", "/control-plane/observer", "/control-plane/anomalies",
    "/control-plane/anomalies/11111111-1111-4111-8111-111111111111", "/control-plane/analyses", "/control-plane/reports",
    "/control-plane/recommendations", "/control-plane/recommendations/11111111-1111-4111-8111-111111111111/review",
  ]) assert(isPrivPortalApiPath(route), route);
});

await check("Admin source distinguishes measured, hypothesis and recommendation claims", () => {
  const source = fs.readFileSync(path.resolve(__dirname, "../../rora-admin-portal/src/screens/ObservabilityScreen.jsx"), "utf8");
  for (const token of ["measured", "hypothesis", "recommendation", "never_observed", "Approve as recommendation"]) assert(source.includes(token), token);
  assert(source.includes("This will not execute it"));
});

await check("resident process uses the authenticated observer API and never imports an operation engine", () => {
  const source = fs.readFileSync(path.resolve(__dirname, "../scripts/runResidentObserver.mjs"), "utf8");
  assert(source.includes("Authorization: `Bearer ${token}`"));
  assert(!source.includes("executeOperation"));
  assert(!source.includes("issueIntent"));
  assert(!source.includes("unref"), "resident cadence and abort timers must keep the process alive");
});

if (!process.exitCode) process.stdout.write(`\n${passed} Phase 3 observability contracts passed.\n`);
