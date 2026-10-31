import { INTELLIGENCE_TIER } from "../controlPlaneArch/intelligence.js";
import { observerConfig } from "./config.js";
import { fingerprint } from "./fingerprint.js";
const METRIC_KEYS = new Set(["occurrences", "count", "total", "failed", "succeeded", "durationMs", "latencyMs", "p95", "p99", "ratio", "available", "healthy", "pending", "errors", "attempts", "ageMs", "lagMs"]);
export function numericOperationalSummary(value) {
  if (Array.isArray(value)) return value.slice(0, 40).map(numericOperationalSummary);
  if (!value || typeof value !== "object") return null;
  const out = {};
  for (const [key, entry] of Object.entries(value)) {
    if (METRIC_KEYS.has(key) && ((typeof entry === "number" && Number.isFinite(entry)) || typeof entry === "boolean")) out[key] = entry;
    else if (["anomaly", "targetHealth", "evidence", "health", "dependencies", "platformHealth", "previousEpisodes"].includes(key) && entry && typeof entry === "object") out[key] = numericOperationalSummary(entry);
  }
  return out;
}

function boundedJson(value, maxChars) {
  // The contract block is constant text and flags (no observed data); the numeric
  // redaction below would otherwise drop it, and the provider would never see
  // that the context is read-only and excludes private Verse content.
  const redacted = { contract: value.contract, ...numericOperationalSummary(value) };
  const encoded = JSON.stringify(redacted);
  if (encoded.length <= maxChars) return encoded;
  return JSON.stringify({ truncated: true, originalChars: encoded.length, excerpt: encoded.slice(0, maxChars - 100) });
}

export function buildIntelligenceContext({ tier, anomaly, healthSnapshot, observations = [], anomalyHistory = [], openRecommendations = [] }) {
  const config = observerConfig();
  const base = {
    contract: {
      role: "read-only infrastructure diagnosis",
      claimsMustReferenceEvidence: true,
      executable: false,
      versePrivateContentIncluded: false,
    },
    anomaly: {
      id: anomaly.id,
      systemId: anomaly.system_id,
      sourceId: anomaly.source_id,
      classification: anomaly.classification,
      severity: anomaly.severity,
      reason: anomaly.reason,
      occurrences: anomaly.occurrence_count,
      firstObservedAt: anomaly.first_observed_at,
      lastObservedAt: anomaly.last_observed_at,
    },
    targetHealth: healthSnapshot.systems.find((entry) => entry.system.systemId === anomaly.system_id)?.health || null,
    correlation: healthSnapshot.correlation,
    evidence: observations.filter((entry) => entry.systemId === anomaly.system_id).slice(0, tier === INTELLIGENCE_TIER.FAST ? 4 : 12),
  };
  if (tier !== INTELLIGENCE_TIER.FAST) {
    base.dependencies = healthSnapshot.systems
      .filter((entry) => entry.system.dependsOn.includes(anomaly.system_id) || entry.system.systemId === anomaly.system_id)
      .slice(0, 24)
      .map((entry) => ({ systemId: entry.system.systemId, health: entry.health }));
    base.previousEpisodes = anomalyHistory.slice(0, 10).map((entry) => ({ id: entry.id, status: entry.status, severity: entry.severity, firstObservedAt: entry.first_observed_at, resolvedAt: entry.resolved_at }));
  }
  if (tier === INTELLIGENCE_TIER.CRITICAL) {
    base.platformHealth = healthSnapshot.systems.slice(0, 33).map((entry) => ({ systemId: entry.system.systemId, health: entry.health }));
    base.openRecommendations = openRecommendations.slice(0, 20).map((entry) => ({ id: entry.id, operationId: entry.recommended_operation_id, scopeRef: entry.scope_ref, status: entry.status }));
  }
  const json = boundedJson(base, config.contextChars[tier]);
  return Object.freeze({ json, chars: json.length, fingerprint: fingerprint(JSON.parse(json)) });
}
