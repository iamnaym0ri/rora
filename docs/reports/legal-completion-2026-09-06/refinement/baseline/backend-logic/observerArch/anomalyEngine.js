import { HEALTH_STATE } from "../controlPlaneArch/observation.js";
import { fingerprint } from "./fingerprint.js";

export const ANOMALY_STATUS = Object.freeze({ CANDIDATE: "candidate", CONFIRMED: "confirmed", RESOLVED: "resolved", SUPPRESSED: "suppressed" });
export const ANOMALY_SEVERITY = Object.freeze({ LOW: "low", MODERATE: "moderate", HIGH: "high", CRITICAL: "critical" });

const BAD_STATES = new Set([HEALTH_STATE.UNAVAILABLE, HEALTH_STATE.DEGRADED, HEALTH_STATE.STALE, HEALTH_STATE.UNKNOWN]);
const CRITICAL_SYSTEMS = new Set(["postgres.primary", "backend.api", "admin.control_plane"]);

export function severityForHealth(health) {
  if (health.state === HEALTH_STATE.UNAVAILABLE && CRITICAL_SYSTEMS.has(health.systemId)) return ANOMALY_SEVERITY.CRITICAL;
  if (health.state === HEALTH_STATE.UNAVAILABLE) return ANOMALY_SEVERITY.HIGH;
  if (health.state === HEALTH_STATE.DEGRADED || health.state === HEALTH_STATE.STALE) return ANOMALY_SEVERITY.MODERATE;
  return ANOMALY_SEVERITY.LOW;
}

export function anomalyCandidate(health) {
  if (!BAD_STATES.has(health.state)) return null;
  // An unintegrated source is coverage debt, displayed as unknown, not an
  // anomaly episode. Likewise a measurement with no health implication is
  // evidence without a verdict. Collector failures still arrive as
  // `observed_unknown` and may become episodes after hysteresis.
  if (health.state === HEALTH_STATE.UNKNOWN && [
    "declared_sources_returned_nothing",
    "observations_carry_no_health_implication",
  ].includes(health.reason)) return null;
  const classification = `system_health_${health.state}`;
  const stableFingerprint = fingerprint({ systemId: health.systemId, sourceId: health.source || null, classification });
  return Object.freeze({
    fingerprint: stableFingerprint,
    classification,
    severity: severityForHealth(health),
    systemId: health.systemId,
    sourceId: health.source || null,
    reason: health.reason,
    evidenceHash: fingerprint({ state: health.state, reason: health.reason, source: health.source, observedAt: health.observedAt, basis: health.basis }),
  });
}

export async function reconcileAnomalies({ healthSnapshot, model, now = new Date() }) {
  const at = new Date(now).toISOString();
  const existingRows = await model.listAnomalies({ limit: 500 });
  const open = new Map(existingRows.filter((row) => ["candidate", "confirmed", "suppressed"].includes(row.status)).map((row) => [row.fingerprint, row]));
  const candidates = healthSnapshot.systems.map((entry) => {
    const candidate = anomalyCandidate(entry.health);
    if (!candidate) return null;
    return {
      ...candidate,
      evidenceRefs: entry.observations
        .map((observation) => observation.id && `observation:${observation.id}`)
        .filter(Boolean)
        .slice(0, 64),
    };
  }).filter(Boolean);
  const present = new Set(candidates.map((candidate) => candidate.fingerprint));
  const touched = [];
  const newCandidates = [];
  const newlyConfirmed = [];
  const recovered = [];

  for (const candidate of candidates) {
    const current = open.get(candidate.fingerprint);
    if (!current) {
      const created = await model.createAnomaly({
        fingerprint: candidate.fingerprint,
        classification: candidate.classification,
        status: ANOMALY_STATUS.CANDIDATE,
        severity: candidate.severity,
        system_id: candidate.systemId,
        source_id: candidate.sourceId,
        reason: candidate.reason,
        first_observed_at: at,
        last_observed_at: at,
        occurrence_count: 1,
        consecutive_bad: 1,
        consecutive_good: 0,
        transition_count: 0,
        flapping: false,
        evidence_refs: candidate.evidenceRefs,
        last_evidence_hash: candidate.evidenceHash,
      });
      touched.push(created);
      newCandidates.push(created);
      continue;
    }
    const consecutiveBad = Number(current.consecutive_good) > 0 ? 1 : Number(current.consecutive_bad || 0) + 1;
    const transitions = Number(current.transition_count || 0) + (Number(current.consecutive_good) > 0 ? 1 : 0);
    const shouldConfirm = current.status === ANOMALY_STATUS.CANDIDATE && consecutiveBad >= 2;
    const nextStatus = current.status === ANOMALY_STATUS.SUPPRESSED ? current.status : shouldConfirm ? ANOMALY_STATUS.CONFIRMED : current.status;
    const updated = await model.updateAnomaly(current.id, {
      status: nextStatus,
      severity: candidate.severity,
      reason: candidate.reason,
      last_observed_at: at,
      confirmed_at: shouldConfirm ? at : current.confirmed_at,
      occurrence_count: Number(current.occurrence_count || 0) + 1,
      consecutive_bad: consecutiveBad,
      consecutive_good: 0,
      transition_count: transitions,
      flapping: transitions >= 4,
      evidence_refs: [...new Set([...(current.evidence_refs || []), ...candidate.evidenceRefs])].slice(-64),
      last_evidence_hash: candidate.evidenceHash,
    });
    touched.push(updated);
    if (shouldConfirm) newlyConfirmed.push(updated);
  }

  for (const current of open.values()) {
    if (present.has(current.fingerprint) || current.status === ANOMALY_STATUS.SUPPRESSED) continue;
    const good = Number(current.consecutive_good || 0) + 1;
    const resolves = good >= 2;
    const updated = await model.updateAnomaly(current.id, {
      status: resolves ? ANOMALY_STATUS.RESOLVED : current.status,
      resolved_at: resolves ? at : null,
      consecutive_good: good,
      consecutive_bad: 0,
      transition_count: Number(current.transition_count || 0) + (Number(current.consecutive_bad || 0) > 0 ? 1 : 0),
    });
    touched.push(updated);
    if (resolves) recovered.push(updated);
  }

  return { touched, newCandidates, newlyConfirmed, recovered, candidates };
}
