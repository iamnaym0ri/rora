import crypto from "crypto";
import { getDeployedVersion } from "../shared/deploymentVersion.js";
import { OBSERVER_IDENTITY, isObserver } from "../controlPlaneArch/observerContract.js";
import { INTELLIGENCE_TIER, ANALYSIS_SEVERITY, shouldEscalate } from "../controlPlaneArch/intelligence.js";
import { observerActor } from "../controlPlaneArch/actor.js";
import { collectAll } from "./collectors/index.js";
import { observerConfig, OBSERVER_RUNTIME_VERSION } from "./config.js";
import { fingerprint } from "./fingerprint.js";
import { buildHealthSnapshot } from "./healthService.js";
import { reconcileAnomalies } from "./anomalyEngine.js";
import { buildIntelligenceContext } from "./contextBuilder.js";
import { analyzeInfrastructure } from "./intelligenceAdapter.js";
import { observerModel } from "./model.js";
import { persistRecommendation } from "./recommendationService.js";
import { redactOperationalData } from "./redaction.js";

function retainUntil(now, days) {
  return new Date(new Date(now).getTime() + days * 86_400_000).toISOString();
}

function analysisSeverity(anomalySeverity) {
  if (anomalySeverity === "critical") return ANALYSIS_SEVERITY.CRITICAL;
  if (anomalySeverity === "high") return ANALYSIS_SEVERITY.ANOMALOUS;
  if (anomalySeverity === "moderate") return ANALYSIS_SEVERITY.NOTEWORTHY;
  return ANALYSIS_SEVERITY.ORDINARY;
}

function nextTier(tier) {
  if (tier === INTELLIGENCE_TIER.FAST) return INTELLIGENCE_TIER.REASONING;
  if (tier === INTELLIGENCE_TIER.REASONING) return INTELLIGENCE_TIER.CRITICAL;
  return null;
}

function validateSweepId(value) {
  if (!value) return crypto.randomUUID();
  const normalized = String(value).trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(normalized)) {
    throw Object.assign(new Error("sweepId must be a UUID"), { code: "observer_sweep_id_invalid", status: 400 });
  }
  return normalized;
}

async function persistAnalysis({ model, anomaly, tier, depth, context, evidenceRefs, intelligence = analyzeInfrastructure, env, now }) {
  const startedAt = new Date(now).toISOString();
  const inputFingerprint = fingerprint({ anomalyId: anomaly.id, tier, context: context.fingerprint });

  // DEDUPLICATE BEFORE SPENDING.
  //
  // The provider call used to precede the deduplicating upsert, so a repeated
  // fingerprint paid for a fresh analysis, had that row silently discarded by
  // `ignoreDuplicates`, and was then handed the previous row relabelled
  // "cached". The cache sat downstream of the money: it could never save a
  // call, only throw one away — and because a "cached" status also skips
  // recommendation creation and breaks the escalation loop, a duplicate both
  // paid AND degraded.
  //
  // A read failure here is NOT fatal: if the cache cannot be consulted the
  // right answer is to do the work, not to fail the sweep.
  try {
    const cached = await model.findAnalysisByFingerprint(inputFingerprint, tier);
    if (cached) return { ...cached, providerCalled: false };
  } catch {
    // fall through and analyse
  }

  const result = await intelligence({ tier, context, env });
  const stored = await model.recordAnalysis({
    anomaly_id: anomaly.id,
    report_id: null,
    tier,
    provider: result.provider,
    model: result.model,
    status: result.status,
    started_at: startedAt,
    completed_at: new Date().toISOString(),
    wall_ms: result.wallMs,
    result: result.result,
    evidence_refs: evidenceRefs,
    confidence: result.result?.confidence ?? null,
    escalation_depth: depth,
    input_fingerprint: inputFingerprint,
    failure_reason: result.failureReason,
    usage: result.usage,
  });
  return { ...stored, providerCalled: result.providerCalled === true };
}

async function analyzeConfirmedAnomaly({ model, actor, anomaly, healthSnapshot, observations, config, callCounts, intelligence, env, now }) {
  const gate = shouldEscalate({ severity: analysisSeverity(anomaly.severity), deterministicAnswerAvailable: false });
  if (!gate.escalate) return { analyses: [], recommendations: [] };
  const history = (await model.listAnomalies({ systemId: anomaly.system_id, limit: 20 })).filter((entry) => entry.id !== anomaly.id);
  const openRecommendations = await model.listRecommendations({ status: "proposed", limit: 50 });
  const evidence = observations.filter((entry) => entry.systemId === anomaly.system_id).slice(0, 16);
  const evidenceRefs = evidence.map((entry) => `observation:${entry.id}`);
  const analyses = [];
  const recommendations = [];
  let tier = gate.tier;
  let depth = 0;
  while (tier && depth <= config.maxEscalationDepth && callCounts[tier] < config.maxCallsPerSweep[tier]) {
    const context = buildIntelligenceContext({ tier, anomaly, healthSnapshot, observations: evidence, anomalyHistory: history, openRecommendations });
    const analysis = await persistAnalysis({ model, anomaly, tier, depth, context, evidenceRefs, intelligence, env, now });
    if (analysis.providerCalled) callCounts[tier] += 1;
    analyses.push(analysis);
    const output = analysis.result;
    if (analysis.status === "completed" && output && (output.recommendedOperationId || output.recommendedInspection)) {
      const recommendation = await persistRecommendation({
        model,
        actor,
        anomaly,
        analysis,
        rationale: output.recommendedInspection || output.summary,
        confidence: output.confidence,
        evidenceRefs: output.evidenceRefs?.length ? output.evidenceRefs : evidenceRefs,
        recommendedOperationId: output.recommendedOperationId,
      });
      recommendations.push(recommendation);
    }
    if (analysis.status !== "completed" || !output?.escalationRequested) break;
    tier = nextTier(tier);
    depth += 1;
  }
  if (analyses.length || recommendations.length) {
    await model.updateAnomaly(anomaly.id, {
      analysis_ids: [...new Set([...(anomaly.analysis_ids || []), ...analyses.map((entry) => entry.id)])],
      recommendation_ids: [...new Set([...(anomaly.recommendation_ids || []), ...recommendations.map((entry) => entry.id)])],
    });
  }
  return { analyses, recommendations };
}

async function writeEventReports({ model, anomalyResult, healthSnapshot, analyses, now }) {
  const reports = [];
  for (const anomaly of anomalyResult.newCandidates) {
    reports.push(await model.createReport({
      report_type: "change", status: "attention", title: `${anomaly.system_id} health changed`,
      summary: `${anomaly.classification} became a candidate episode; a repeat signal is required before confirmation.`,
      window_started_at: anomaly.first_observed_at, window_ended_at: new Date(now).toISOString(),
      evidence_refs: anomaly.evidence_refs || [], anomaly_ids: [anomaly.id], analysis_ids: [],
      health_counts: healthSnapshot.counts, intelligence_used: false,
    }));
  }
  for (const anomaly of anomalyResult.newlyConfirmed) {
    const analysisIds = analyses.filter((entry) => entry.anomaly_id === anomaly.id).map((entry) => entry.id);
    reports.push(await model.createReport({
      report_type: "anomaly", status: "attention", title: `${anomaly.system_id} anomaly confirmed`,
      summary: `${anomaly.classification} was confirmed after ${anomaly.occurrence_count} observations.`,
      window_started_at: anomaly.first_observed_at, window_ended_at: new Date(now).toISOString(),
      evidence_refs: anomaly.evidence_refs || [], anomaly_ids: [anomaly.id], analysis_ids: analysisIds,
      health_counts: healthSnapshot.counts, intelligence_used: analyses.some((entry) => entry.anomaly_id === anomaly.id && entry.status === "completed"),
    }));
  }
  for (const anomaly of anomalyResult.recovered) {
    reports.push(await model.createReport({
      report_type: "recovery", status: "nothing_unusual", title: `${anomaly.system_id} recovered`,
      summary: `${anomaly.classification} resolved after two consecutive healthy sweeps.`,
      window_started_at: anomaly.first_observed_at, window_ended_at: new Date(now).toISOString(),
      evidence_refs: anomaly.evidence_refs || [], anomaly_ids: [anomaly.id], analysis_ids: anomaly.analysis_ids || [],
      health_counts: healthSnapshot.counts, intelligence_used: false,
    }));
  }
  return reports;
}

async function maybeWriteRoutineReport({ model, healthSnapshot, analyses, now, config }) {
  const latest = await model.latestRoutineReport();
  if (latest && new Date(now).getTime() - new Date(latest.created_at).getTime() < config.routineReportIntervalMs) return null;
  const open = await model.listAnomalies({ limit: 500 });
  const active = open.filter((entry) => ["candidate", "confirmed"].includes(entry.status));
  const confirmed = active.filter((entry) => entry.status === "confirmed");
  return model.createReport({
    report_type: "routine",
    status: confirmed.length ? "attention" : "nothing_unusual",
    title: confirmed.length ? "Routine platform report — attention required" : "Routine platform report — nothing unusual",
    summary: confirmed.length
      ? `${confirmed.length} confirmed anomaly episode(s) remain open across ${new Set(confirmed.map((entry) => entry.system_id)).size} system(s).`
      : `No confirmed anomalies. ${healthSnapshot.counts.healthy || 0} of ${healthSnapshot.systems.length} registered systems currently derive healthy.`,
    window_started_at: latest?.window_ended_at || new Date(new Date(now).getTime() - config.routineReportIntervalMs).toISOString(),
    window_ended_at: new Date(now).toISOString(),
    evidence_refs: healthSnapshot.systems.flatMap((entry) => entry.observations.slice(0, 1).map((obs) => `observation:${obs.id}`)).slice(0, 64),
    anomaly_ids: active.map((entry) => entry.id).slice(0, 64),
    analysis_ids: analyses.map((entry) => entry.id).slice(0, 64),
    health_counts: healthSnapshot.counts,
    intelligence_used: analyses.some((entry) => entry.status === "completed"),
  });
}

export function createObserverService({ model = observerModel, collect = collectAll, intelligence = analyzeInfrastructure } = {}) {
  async function runSweep({ actor = observerActor(OBSERVER_IDENTITY.actorId, OBSERVER_IDENTITY.displayName), sweepId = null, now = new Date(), dependencies = {}, env = process.env } = {}) {
    if (!isObserver(actor)) throw Object.assign(new Error("Resident observer identity required"), { code: "observer_identity_required", status: 403 });
    const config = observerConfig({ env });
    const id = validateSweepId(sweepId);
    const existing = await model.getRun(id);
    if (existing?.lifecycle_state === "completed" || existing?.lifecycle_state === "partial") {
      return { ok: existing.lifecycle_state === "completed", idempotentReplay: true, run: existing };
    }
    const at = new Date(now);
    const nextSweepAt = new Date(at.getTime() + config.sweepIntervalMs).toISOString();
    const deployedVersion = getDeployedVersion().short;
    const version = deployedVersion && deployedVersion !== "unknown" ? deployedVersion : OBSERVER_RUNTIME_VERSION;
    await model.startRun({
      id, observer_id: OBSERVER_IDENTITY.actorId, runtime_version: version, lifecycle_state: "started",
      started_at: at.toISOString(), heartbeat_at: at.toISOString(), next_sweep_at: nextSweepAt,
      sources_expected: 0, sources_succeeded: 0, sources_failed: 0, observations_written: 0,
      intelligence_used: false, intelligence_calls: {}, failure_summary: [],
    });
    await model.writeState({
      observer_id: OBSERVER_IDENTITY.actorId, status: "alive", heartbeat_at: at.toISOString(), last_sweep_id: id,
      last_sweep_started_at: at.toISOString(), runtime_version: version, next_sweep_at: nextSweepAt, behind: false,
    });

    let collection;
    let persisted = [];
    const allAnalyses = [];
    const allRecommendations = [];
    const callCounts = { fast: 0, reasoning: 0, critical: 0 };
    try {
      collection = await collect({ now: at, config, dependencies });
      const observationRetention = retainUntil(at, config.observationRetentionDays);
      persisted = await model.recordObservations(collection.observations.map((normalized) => {
        const evidenceHash = fingerprint({ systemId: normalized.systemId, sourceId: normalized.sourceId, kind: normalized.kind, value: normalized.value, healthImplication: normalized.healthImplication, detail: normalized.detail });
        return {
          observation: normalized,
          observerId: actor.id,
          sweepId: id,
          evidenceHash,
          dedupeKey: fingerprint({ sweepId: id, systemId: normalized.systemId, sourceId: normalized.sourceId, kind: normalized.kind, observedAt: normalized.observedAt }),
          retainUntil: observationRetention,
        };
      }));
      const recent = await model.listObservations({ limit: 1_000 });
      const healthSnapshot = buildHealthSnapshot({ observations: recent, now: at });
      const anomalyResult = await reconcileAnomalies({ healthSnapshot, model, now: at });
      for (const anomaly of anomalyResult.newlyConfirmed) {
        const outcome = await analyzeConfirmedAnomaly({ model, actor, anomaly, healthSnapshot, observations: recent, config, callCounts, intelligence, env, now: at });
        allAnalyses.push(...outcome.analyses);
        allRecommendations.push(...outcome.recommendations);
      }
      const eventReports = await writeEventReports({ model, anomalyResult, healthSnapshot, analyses: allAnalyses, now: at });
      const routineReport = await maybeWriteRoutineReport({ model, healthSnapshot, analyses: allAnalyses, now: at, config });
      await model.pruneExpired({ now: at });

      const completedAt = new Date().toISOString();
      const lifecycle = collection.sourcesFailed ? "partial" : "completed";
      const highestTier = callCounts.critical ? "critical" : callCounts.reasoning ? "reasoning" : callCounts.fast ? "fast" : null;
      const runPatch = {
        lifecycle_state: lifecycle,
        completed_at: completedAt,
        heartbeat_at: completedAt,
        next_sweep_at: nextSweepAt,
        sources_expected: collection.sourcesExpected,
        sources_succeeded: Math.max(0, collection.sourcesExpected - collection.sourcesFailed),
        sources_failed: collection.sourcesFailed,
        observations_written: persisted.length,
        intelligence_used: allAnalyses.some((entry) => entry.status === "completed"),
        highest_tier: highestTier,
        intelligence_calls: callCounts,
        failure_summary: redactOperationalData(collection.failures),
      };
      await model.completeRun(id, runPatch);
      await model.writeState({
        observer_id: OBSERVER_IDENTITY.actorId, status: "alive", heartbeat_at: completedAt, last_sweep_id: id,
        last_sweep_started_at: at.toISOString(), last_sweep_completed_at: completedAt, runtime_version: version,
        sources_expected: collection.sourcesExpected, sources_succeeded: runPatch.sources_succeeded,
        sources_failed: collection.sourcesFailed, intelligence_used: runPatch.intelligence_used,
        highest_tier: highestTier, next_sweep_at: nextSweepAt, behind: false,
      });
      return {
        ok: lifecycle === "completed", idempotentReplay: false, sweepId: id, lifecycle,
        observations: persisted.length, sourcesExpected: collection.sourcesExpected, sourcesFailed: collection.sourcesFailed,
        healthCounts: healthSnapshot.counts, correlation: healthSnapshot.correlation,
        anomalies: { touched: anomalyResult.touched.length, confirmed: anomalyResult.newlyConfirmed.length, recovered: anomalyResult.recovered.length },
        analyses: allAnalyses.length, intelligenceCalls: callCounts, recommendations: allRecommendations.length,
        reports: eventReports.length + (routineReport ? 1 : 0),
      };
    } catch (error) {
      const failedAt = new Date().toISOString();
      const summary = redactOperationalData([{ code: error?.code || "observer_sweep_failed", message: error?.message || "Observer sweep failed" }]);
      await model.completeRun(id, { lifecycle_state: "failed", completed_at: failedAt, heartbeat_at: failedAt, failure_summary: summary }).catch(() => {});
      await model.writeState({
        observer_id: OBSERVER_IDENTITY.actorId, status: "unavailable", heartbeat_at: failedAt, last_sweep_id: id,
        last_sweep_started_at: at.toISOString(), last_sweep_completed_at: failedAt, runtime_version: version,
        sources_expected: collection?.sourcesExpected || 0, sources_succeeded: 0,
        sources_failed: collection?.sourcesExpected || 0, intelligence_used: false, next_sweep_at: nextSweepAt, behind: false,
      }).catch(() => {});
      throw error;
    }
  }

  async function runtimeStatus({ now = new Date(), env = process.env } = {}) {
    const state = await model.readState();
    if (!state?.heartbeat_at) return { status: "never_observed", alive: false, reason: "observer_has_never_heartbeat", state };
    const config = observerConfig({ env });
    const ageMs = new Date(now).getTime() - new Date(state.heartbeat_at).getTime();
    const behind = ageMs > config.sweepIntervalMs * 1.5;
    const alive = ageMs <= config.sweepIntervalMs * 2.5;
    return {
      status: alive ? (behind ? "behind" : "alive") : "unavailable",
      alive,
      behind,
      heartbeatAgeSeconds: Math.max(0, Math.round(ageMs / 1_000)),
      reason: alive ? (behind ? "observer_heartbeat_behind_cadence" : "observer_heartbeat_fresh") : "observer_heartbeat_stale",
      state,
    };
  }

  async function health({ now = new Date() } = {}) {
    const observations = await model.listObservations({ limit: 1_000 });
    return buildHealthSnapshot({ observations, now });
  }

  return Object.freeze({ runSweep, runtimeStatus, health });
}

export const observerService = createObserverService();
