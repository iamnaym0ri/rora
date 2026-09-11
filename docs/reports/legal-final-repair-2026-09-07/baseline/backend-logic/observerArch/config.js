import { boundedTimeoutMs } from "../shared/boundedFetch.js";

function boundedNumber(name, fallback, { min, max }) {
  const value = Number(process.env[name]);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export const OBSERVER_RUNTIME_VERSION = "phase3.1";

export function observerConfig({ env = process.env } = {}) {
  return Object.freeze({
    sweepIntervalMs: boundedNumber("RORA_OBSERVER_SWEEP_INTERVAL_MS", 5 * 60_000, { min: 30_000, max: 60 * 60_000 }),
    routineReportIntervalMs: boundedNumber("RORA_OBSERVER_REPORT_INTERVAL_MS", 6 * 60 * 60_000, { min: 15 * 60_000, max: 7 * 24 * 60 * 60_000 }),
    anomalyCooldownMs: boundedNumber("RORA_OBSERVER_ANOMALY_COOLDOWN_MS", 60 * 60_000, { min: 5 * 60_000, max: 24 * 60 * 60_000 }),
    collectorTimeoutMs: boundedTimeoutMs(env.RORA_OBSERVER_COLLECTOR_TIMEOUT_MS, 8_000, { minMs: 1_000, maxMs: 30_000 }),
    realtimeTimeoutMs: boundedTimeoutMs(env.RORA_OBSERVER_REALTIME_TIMEOUT_MS, 5_000, { minMs: 1_000, maxMs: 15_000 }),
    maxConcurrentCollectors: boundedNumber("RORA_OBSERVER_COLLECTOR_CONCURRENCY", 4, { min: 1, max: 8 }),
    maxConcurrentAnalyses: boundedNumber("RORA_OBSERVER_ANALYSIS_CONCURRENCY", 1, { min: 1, max: 2 }),
    maxEscalationDepth: boundedNumber("RORA_OBSERVER_MAX_ESCALATION_DEPTH", 2, { min: 0, max: 2 }),
    maxCallsPerSweep: Object.freeze({
      fast: boundedNumber("RORA_OBSERVER_MAX_FAST_CALLS_PER_SWEEP", 2, { min: 0, max: 5 }),
      reasoning: boundedNumber("RORA_OBSERVER_MAX_REASONING_CALLS_PER_SWEEP", 1, { min: 0, max: 3 }),
      critical: boundedNumber("RORA_OBSERVER_MAX_CRITICAL_CALLS_PER_SWEEP", 1, { min: 0, max: 2 }),
    }),
    contextChars: Object.freeze({ fast: 8_000, reasoning: 20_000, critical: 40_000 }),
    observationRetentionDays: 30,
    runRetentionDays: 90,
    analysisRetentionDays: 180,
    reportRetentionDays: 180,
    anomalyRetentionDays: 365,
    recommendationRetentionDays: 365,
  });
}

export function observerApiBaseUrl({ env = process.env } = {}) {
  const explicit = String(env.RORA_OBSERVER_API_URL || "").trim().replace(/\/+$/, "");
  if (explicit) return explicit;
  const port = Number(env.PORT) || 5000;
  return `http://127.0.0.1:${port}/internal/control-plane/observer`;
}
