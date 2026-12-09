import { observerConfig } from "../config.js";
import { collectorFailure } from "./helpers.js";
import { runObserverRead } from "../../shared/observerReadRetry.js";
import { postgresCollector } from "./postgresCollector.js";
import { realtimeCollector } from "./realtimeCollector.js";
import { workerCollector } from "./workerCollector.js";
import { providerCollector } from "./providerCollector.js";
import {
  readinessCollector,
  probeCollector,
  heartbeatCollector,
  operationalTelemetryCollector,
  emergencyStateCollector,
  supportCountsCollector,
  supportPolicyCollector,
  embedJobsCollector,
} from "./telemetryCollector.js";
// CLOSURE PHASE — the three sources Phase 3 declared and could not implement.
import {
  retentionJobsCollector,
  embedWorkerHeartbeatCollector,
  frontendErrorCollector,
} from "./closureCollector.js";

export const COLLECTORS = Object.freeze([
  readinessCollector,
  probeCollector,
  heartbeatCollector,
  operationalTelemetryCollector,
  emergencyStateCollector,
  supportCountsCollector,
  supportPolicyCollector,
  postgresCollector,
  realtimeCollector,
  workerCollector,
  providerCollector,
  embedJobsCollector,
  retentionJobsCollector,
  embedWorkerHeartbeatCollector,
  frontendErrorCollector,
]);

export async function runCollector(collector, { now = new Date(), timeoutMs = observerConfig().collectorTimeoutMs, dependencies = {} } = {}) {
  const effectiveTimeoutMs = collector.timeoutMs || timeoutMs;
  let timer;
  try {
    const observations = await Promise.race([
      // REFINEMENT #2998: the collector's database reads may retry once on Envoy's keep-alive reset.
      runObserverRead(() => collector.collect({ now, ...dependencies })),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Object.assign(new Error(`${collector.collectorId} exceeded ${effectiveTimeoutMs}ms`), { code: "collector_timeout" })), effectiveTimeoutMs);
      }),
    ]);
    return {
      collectorId: collector.collectorId,
      ok: true,
      observations: Array.isArray(observations) ? observations : [],
      failedTargets: 0,
      error: null,
    };
  } catch (error) {
    return {
      collectorId: collector.collectorId,
      ok: false,
      observations: collector.targets.map((target) => collectorFailure(target, error, { observedAt: now })),
      failedTargets: collector.targets.length,
      error: { code: error?.code || "collector_failed", message: String(error?.message || "Collector failed").slice(0, 300) },
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function collectAll({ collectors = COLLECTORS, now = new Date(), config = observerConfig(), dependencies = {} } = {}) {
  const results = [];
  let cursor = 0;
  const workers = Array.from({ length: Math.min(config.maxConcurrentCollectors, collectors.length) }, async () => {
    while (cursor < collectors.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await runCollector(collectors[index], { now, timeoutMs: config.collectorTimeoutMs, dependencies });
    }
  });
  await Promise.all(workers);
  return {
    results,
    observations: results.flatMap((result) => result.observations),
    sourcesExpected: collectors.reduce((sum, collector) => sum + collector.targets.length, 0),
    sourcesFailed: results.reduce((sum, result) => sum + result.failedTargets, 0),
    failures: results.filter((result) => !result.ok).map(({ collectorId, error }) => ({ collectorId, ...error })),
  };
}
