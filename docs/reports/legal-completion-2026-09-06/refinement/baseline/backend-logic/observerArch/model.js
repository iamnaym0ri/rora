import { supabase } from "../shared/db.js";

export const OBSERVER_TABLE = Object.freeze({
  OBSERVATIONS: "platform_observations",
  RUNS: "platform_observer_runs",
  STATE: "platform_observer_state",
  ANOMALIES: "platform_anomalies",
  ANALYSES: "platform_analyses",
  REPORTS: "platform_observer_reports",
  RECOMMENDATIONS: "platform_recommendations",
});

function requireOk(error, code) {
  if (!error) return;
  const failure = new Error(error.message || code);
  failure.code = code;
  failure.status = 503;
  throw failure;
}

function cap(value, fallback = 100, max = 500) {
  return Math.max(1, Math.min(max, Number.parseInt(value, 10) || fallback));
}

function observationRow(observation, { observerId, sweepId, evidenceHash, dedupeKey, retainUntil }) {
  return {
    observer_id: observerId,
    sweep_id: sweepId || null,
    system_id: observation.systemId,
    source_id: observation.sourceId,
    mechanism: observation.mechanism,
    kind: observation.kind,
    observed_at: observation.observedAt,
    value: observation.value,
    health_implication: observation.healthImplication,
    freshness_seconds: observation.freshnessSeconds,
    evidence_ref: observation.evidenceRef,
    detail: observation.detail,
    source_status: observation.sourceStatus,
    evidence_hash: evidenceHash,
    dedupe_key: dedupeKey,
    retain_until: retainUntil,
  };
}

function projectObservation(row) {
  return {
    id: row.id,
    observerId: row.observer_id,
    sweepId: row.sweep_id,
    systemId: row.system_id,
    sourceId: row.source_id,
    mechanism: row.mechanism,
    kind: row.kind,
    observedAt: row.observed_at,
    value: row.value,
    healthImplication: row.health_implication,
    freshnessSeconds: row.freshness_seconds,
    evidenceRef: row.evidence_ref,
    detail: row.detail,
    sourceStatus: row.source_status,
    evidenceHash: row.evidence_hash,
    createdAt: row.created_at,
  };
}

export function createObserverModel({ db = supabase } = {}) {
  async function recordObservations(entries) {
    if (!entries.length) return [];
    const rows = entries.map((entry) => observationRow(entry.observation, entry));
    const written = await db.from(OBSERVER_TABLE.OBSERVATIONS)
      .upsert(rows, { onConflict: "dedupe_key", ignoreDuplicates: true });
    requireOk(written.error, "observer_observation_write_failed");
    const keys = rows.map((row) => row.dedupe_key);
    const read = await db.from(OBSERVER_TABLE.OBSERVATIONS)
      .select("id,observer_id,sweep_id,system_id,source_id,mechanism,kind,observed_at,value,health_implication,freshness_seconds,evidence_ref,detail,source_status,evidence_hash,created_at")
      .in("dedupe_key", keys);
    requireOk(read.error, "observer_observation_readback_failed");
    return (read.data || []).map(projectObservation);
  }

  async function listObservations({ systemId = null, sourceId = null, limit = 200, before = null } = {}) {
    let query = db.from(OBSERVER_TABLE.OBSERVATIONS)
      .select("id,observer_id,sweep_id,system_id,source_id,mechanism,kind,observed_at,value,health_implication,freshness_seconds,evidence_ref,detail,source_status,evidence_hash,created_at")
      .order("observed_at", { ascending: false })
      .limit(cap(limit, 200, 1_000));
    if (systemId) query = query.eq("system_id", systemId);
    if (sourceId) query = query.eq("source_id", sourceId);
    if (before) query = query.lt("observed_at", new Date(before).toISOString());
    const { data, error } = await query;
    requireOk(error, "observer_observation_read_failed");
    return (data || []).map(projectObservation);
  }

  async function startRun(row) {
    const result = await db.from(OBSERVER_TABLE.RUNS).upsert(row, { onConflict: "id" });
    requireOk(result.error, "observer_run_start_failed");
  }

  async function completeRun(id, patch) {
    const result = await db.from(OBSERVER_TABLE.RUNS).update(patch).eq("id", id);
    requireOk(result.error, "observer_run_complete_failed");
  }

  async function writeState(row) {
    const result = await db.from(OBSERVER_TABLE.STATE).upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: "observer_id" });
    requireOk(result.error, "observer_state_write_failed");
  }

  async function readState() {
    const { data, error } = await db.from(OBSERVER_TABLE.STATE).select("*").order("updated_at", { ascending: false }).limit(1).maybeSingle();
    requireOk(error, "observer_state_read_failed");
    return data || null;
  }

  async function listRuns({ limit = 50 } = {}) {
    const { data, error } = await db.from(OBSERVER_TABLE.RUNS).select("*").order("started_at", { ascending: false }).limit(cap(limit, 50, 200));
    requireOk(error, "observer_runs_read_failed");
    return data || [];
  }

  async function getRun(id) {
    const { data, error } = await db.from(OBSERVER_TABLE.RUNS).select("*").eq("id", id).maybeSingle();
    requireOk(error, "observer_run_read_failed");
    return data || null;
  }

  async function findOpenAnomaly(fingerprintValue) {
    const { data, error } = await db.from(OBSERVER_TABLE.ANOMALIES).select("*")
      .eq("fingerprint", fingerprintValue).in("status", ["candidate", "confirmed", "suppressed"]).maybeSingle();
    requireOk(error, "observer_anomaly_read_failed");
    return data || null;
  }

  async function createAnomaly(row) {
    const { data, error } = await db.from(OBSERVER_TABLE.ANOMALIES).insert(row).select("*").single();
    requireOk(error, "observer_anomaly_create_failed");
    return data;
  }

  async function updateAnomaly(id, patch) {
    const { data, error } = await db.from(OBSERVER_TABLE.ANOMALIES).update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id).select("*").single();
    requireOk(error, "observer_anomaly_update_failed");
    return data;
  }

  async function listAnomalies({ systemId = null, status = null, limit = 100 } = {}) {
    let query = db.from(OBSERVER_TABLE.ANOMALIES).select("*").order("last_observed_at", { ascending: false }).limit(cap(limit, 100, 500));
    if (systemId) query = query.eq("system_id", systemId);
    if (status) query = query.eq("status", status);
    const { data, error } = await query;
    requireOk(error, "observer_anomalies_read_failed");
    return data || [];
  }

  /**
   * The cached analysis for a fingerprint+tier, if one already exists.
   *
   * Exists so deduplication can happen BEFORE the provider call instead of
   * after it. `recordAnalysis` deduplicates on write, which is the wrong side of
   * the money: a duplicate used to pay for a fresh call, have its row discarded
   * by `ignoreDuplicates`, and then be handed the OLD row relabelled "cached" —
   * so the cache could never save a call, only throw one away.
   */
  async function findAnalysisByFingerprint(inputFingerprint, tier) {
    const { data, error } = await db
      .from(OBSERVER_TABLE.ANALYSES)
      .select("*")
      .eq("input_fingerprint", inputFingerprint)
      .eq("tier", tier)
      .maybeSingle();
    requireOk(error, "observer_analysis_cache_read_failed");
    if (!data) return null;
    return { ...data, status: data.status === "completed" ? "cached" : data.status };
  }

  async function recordAnalysis(row) {
    const { data, error } = await db.from(OBSERVER_TABLE.ANALYSES).upsert(row, { onConflict: "input_fingerprint,tier", ignoreDuplicates: true }).select("*").maybeSingle();
    requireOk(error, "observer_analysis_write_failed");
    if (data) return data;
    const cached = await db.from(OBSERVER_TABLE.ANALYSES).select("*").eq("input_fingerprint", row.input_fingerprint).eq("tier", row.tier).single();
    requireOk(cached.error, "observer_analysis_cache_read_failed");
    return { ...cached.data, status: cached.data.status === "completed" ? "cached" : cached.data.status };
  }

  async function listAnalyses({ anomalyId = null, limit = 100 } = {}) {
    let query = db.from(OBSERVER_TABLE.ANALYSES).select("*").order("started_at", { ascending: false }).limit(cap(limit, 100, 500));
    if (anomalyId) query = query.eq("anomaly_id", anomalyId);
    const { data, error } = await query;
    requireOk(error, "observer_analyses_read_failed");
    return data || [];
  }

  async function createReport(row) {
    const { data, error } = await db.from(OBSERVER_TABLE.REPORTS).insert(row).select("*").single();
    requireOk(error, "observer_report_write_failed");
    return data;
  }

  async function listReports({ limit = 100 } = {}) {
    const { data, error } = await db.from(OBSERVER_TABLE.REPORTS).select("*").order("created_at", { ascending: false }).limit(cap(limit, 100, 500));
    requireOk(error, "observer_reports_read_failed");
    return data || [];
  }

  async function latestRoutineReport() {
    const { data, error } = await db.from(OBSERVER_TABLE.REPORTS).select("*").eq("report_type", "routine").order("created_at", { ascending: false }).limit(1).maybeSingle();
    requireOk(error, "observer_report_read_failed");
    return data || null;
  }

  async function createRecommendation(row) {
    const { data, error } = await db.from(OBSERVER_TABLE.RECOMMENDATIONS).upsert(row, { onConflict: "fingerprint", ignoreDuplicates: true }).select("*").maybeSingle();
    requireOk(error, "observer_recommendation_write_failed");
    if (data) return data;
    const existing = await db.from(OBSERVER_TABLE.RECOMMENDATIONS).select("*").eq("fingerprint", row.fingerprint).single();
    requireOk(existing.error, "observer_recommendation_read_failed");
    return existing.data;
  }

  async function listRecommendations({ status = null, systemScope = null, limit = 100 } = {}) {
    let query = db.from(OBSERVER_TABLE.RECOMMENDATIONS).select("*").order("recommended_at", { ascending: false }).limit(cap(limit, 100, 500));
    if (status) query = query.eq("status", status);
    if (systemScope) query = query.eq("scope_ref", `system:${systemScope}`);
    const { data, error } = await query;
    requireOk(error, "observer_recommendations_read_failed");
    return data || [];
  }

  async function getRecommendation(id) {
    const { data, error } = await db.from(OBSERVER_TABLE.RECOMMENDATIONS).select("*").eq("id", id).maybeSingle();
    requireOk(error, "observer_recommendation_read_failed");
    return data || null;
  }

  async function updateRecommendation(id, patch) {
    const { data, error } = await db.from(OBSERVER_TABLE.RECOMMENDATIONS).update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id).select("*").single();
    requireOk(error, "observer_recommendation_update_failed");
    return data;
  }

  async function pruneExpired({ now = new Date() } = {}) {
    const at = new Date(now).toISOString();
    const tables = [OBSERVER_TABLE.OBSERVATIONS, OBSERVER_TABLE.RUNS, OBSERVER_TABLE.ANALYSES, OBSERVER_TABLE.REPORTS, OBSERVER_TABLE.ANOMALIES, OBSERVER_TABLE.RECOMMENDATIONS];
    const results = {};
    for (const table of tables) {
      const { data, error } = await db.from(table).delete().lt("retain_until", at).select("id");
      requireOk(error, `observer_retention_${table}_failed`);
      results[table] = (data || []).length;
    }
    return results;
  }

  return Object.freeze({
    recordObservations, listObservations, startRun, completeRun, writeState, readState, listRuns, getRun,
    findOpenAnomaly, createAnomaly, updateAnomaly, listAnomalies,
    recordAnalysis,
    findAnalysisByFingerprint, listAnalyses, createReport, listReports, latestRoutineReport,
    createRecommendation, listRecommendations, getRecommendation, updateRecommendation, pruneExpired,
  });
}

export const observerModel = createObserverModel();
