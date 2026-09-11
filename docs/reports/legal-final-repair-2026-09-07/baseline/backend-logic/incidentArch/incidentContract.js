// RORA CONTROL PLANE — Phase 5. THE INCIDENT CONTRACT.
//
// §11 is the sentence this file is built around:
//
//     ANOMALY    something unusual was observed.
//     INCIDENT   Rora has entered an operational response process.
//
// "Do not rename anomalies into incidents." So an incident LINKS anomalies —
// `anomaly_ids` is a reference list and `platform_anomalies` remains the
// evidence of record. Nothing here copies an anomaly's fields, and nothing
// here can be created without naming the deterministic evidence that caused
// it.
//
// Pure: no database, no clock of its own. Severity, correlation and promotion
// are all functions of evidence, so all three are testable with no I/O — which
// is what §14 means by "intelligence must not be the sole source of severity
// for objectively measurable failures". A model cannot reach these functions.

import { getSystem, hasSystem, dependentsOf } from "../controlPlaneArch/systemRegistry.js";

// ─── Lifecycle (§13) ────────────────────────────────────────────────
//
// Seven states, not the eight the brief sketched, and the difference is
// deliberate. The sketch had `triage` between `declared` and `investigating`;
// Rora has no triage step — there is no rota, no on-call queue and no
// human who picks incidents up before someone looks at them. A state nobody
// ever moves out of by doing something real is a state that becomes a lie in
// the timeline, so it is not here.
//
// What IS here that the sketch did not name: `monitoring` is separated from
// `recovering` because §42's failure mode ("restart worked for six seconds →
// incident closed → failure returns") needs a state that means "the fix is in
// and we are watching", distinct from "we are applying the fix".

export const INCIDENT_STATE = Object.freeze({
  /** Rora has decided this is a response process. Nobody has acted yet. */
  DECLARED: "declared",
  /** Somebody or something is establishing what happened. */
  INVESTIGATING: "investigating",
  /** The blast radius has been bounded — a scheduler paused, a Verse contained. */
  CONTAINED: "contained",
  /** A fix has been applied and its effect verified. */
  RECOVERING: "recovering",
  /** The fix holds so far. A clock is running before this may resolve. */
  MONITORING: "monitoring",
  /** The failure condition no longer exists. */
  RESOLVED: "resolved",
  /** The operational record has been reviewed and finalized. */
  CLOSED: "closed",
});

/**
 * Legal transitions.
 *
 * Note the ones that are ABSENT and why:
 *   · nothing returns from `closed` — a closed record is finished; a
 *     recurrence is a new incident with the same correlation key;
 *   · `monitoring → investigating` EXISTS, because the whole point of a
 *     monitoring window is that it can fail;
 *   · `resolved → monitoring` exists for the same reason: §43 separates
 *     resolution from closure precisely so a premature resolve is recoverable.
 */
const TRANSITIONS = Object.freeze({
  [INCIDENT_STATE.DECLARED]: [INCIDENT_STATE.INVESTIGATING, INCIDENT_STATE.CONTAINED, INCIDENT_STATE.RECOVERING, INCIDENT_STATE.RESOLVED],
  [INCIDENT_STATE.INVESTIGATING]: [INCIDENT_STATE.CONTAINED, INCIDENT_STATE.RECOVERING, INCIDENT_STATE.MONITORING, INCIDENT_STATE.RESOLVED],
  [INCIDENT_STATE.CONTAINED]: [INCIDENT_STATE.INVESTIGATING, INCIDENT_STATE.RECOVERING, INCIDENT_STATE.RESOLVED],
  [INCIDENT_STATE.RECOVERING]: [INCIDENT_STATE.MONITORING, INCIDENT_STATE.INVESTIGATING, INCIDENT_STATE.CONTAINED, INCIDENT_STATE.RESOLVED],
  [INCIDENT_STATE.MONITORING]: [INCIDENT_STATE.RESOLVED, INCIDENT_STATE.INVESTIGATING, INCIDENT_STATE.CONTAINED, INCIDENT_STATE.RECOVERING],
  [INCIDENT_STATE.RESOLVED]: [INCIDENT_STATE.CLOSED, INCIDENT_STATE.MONITORING, INCIDENT_STATE.INVESTIGATING],
  [INCIDENT_STATE.CLOSED]: [],
});

export const OPEN_INCIDENT_STATES = Object.freeze(new Set([
  INCIDENT_STATE.DECLARED, INCIDENT_STATE.INVESTIGATING, INCIDENT_STATE.CONTAINED,
  INCIDENT_STATE.RECOVERING, INCIDENT_STATE.MONITORING,
]));

export const INCIDENT_SEVERITY = Object.freeze({ LOW: "low", MODERATE: "moderate", HIGH: "high", CRITICAL: "critical" });
const SEVERITY_RANK = Object.freeze({ low: 0, moderate: 1, high: 2, critical: 3 });

export const INCIDENT_ORIGIN = Object.freeze({
  ANOMALY_PROMOTION: "anomaly_promotion",
  CORRELATED_ANOMALIES: "correlated_anomalies",
  MANUAL_DECLARATION: "manual_declaration",
  SECURITY_SIGNAL: "security_signal",
});

/** §16. The append-only timeline vocabulary. Mirrors the database CHECK. */
export const TIMELINE_EVENT = Object.freeze({
  DECLARED: "incident_declared",
  SEVERITY_CHANGED: "severity_changed",
  STATE_CHANGED: "state_changed",
  ASSIGNED: "assigned",
  ANOMALY_LINKED: "anomaly_linked",
  ANALYSIS_COMPLETED: "analysis_completed",
  RECOMMENDATION_CREATED: "recommendation_created",
  HUMAN_ACKNOWLEDGED: "human_acknowledged",
  POLICY_EVALUATED: "policy_evaluated",
  AUTOMATION_BLOCKED: "automation_blocked",
  OPERATION_ATTEMPTED: "operation_attempted",
  OPERATION_VERIFIED: "operation_verified",
  OPERATION_FAILED: "operation_failed",
  CONTAINMENT_APPLIED: "containment_applied",
  CONTAINMENT_LIFTED: "containment_lifted",
  RECOVERY_STARTED: "recovery_started",
  SYSTEM_RECOVERED: "system_recovered",
  RECONCILIATION_RECORDED: "reconciliation_recorded",
  UNCERTAINTY_ACCEPTED: "uncertainty_accepted",
  RESOLVED: "incident_resolved",
  CLOSED: "incident_closed",
  POSTMORTEM: "postmortem_recorded",
});

export class IncidentError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = "IncidentError";
    this.code = code;
    this.status = status;
    this.preEffect = true;
  }
}

export function canTransition(from, to) {
  return (TRANSITIONS[from] || []).includes(to);
}

export function assertTransition(from, to) {
  if (!canTransition(from, to)) {
    throw new IncidentError("incident_transition_invalid",
      from === INCIDENT_STATE.CLOSED
        ? "This incident is closed. A recurrence is a new incident, not a reopening of the record."
        : `An incident cannot move from ${from} to ${to}.`,
      409);
  }
}

export function severityAtLeast(actual, floor) {
  return (SEVERITY_RANK[actual] ?? -1) >= (SEVERITY_RANK[floor] ?? 99);
}

// ─── Deterministic severity (§14) ───────────────────────────────────

/**
 * Severity from evidence, never from prose.
 *
 * §14 lists nine possible inputs; five of them exist as measurable facts in
 * Rora today and the other four do not, so only five are used. Naming the
 * omissions matters more than quietly dropping them:
 *
 *   USED       system criticality (registry `domain` + dependents count)
 *              health state
 *              anomaly severity
 *              duration
 *              repeat occurrence
 *
 *   NOT USED   user impact          — Rora measures no per-incident user impact
 *              data-integrity risk  — no integrity classifier exists
 *              security class       — carried by ORIGIN instead, see below
 *              dependency centrality — approximated by the dependents count
 *
 * A security-origin incident gets a floor rather than a computed value,
 * because a security signal's severity is not a function of how many systems
 * it touched.
 */
export function deriveSeverity({
  systemId,
  healthState = null,
  anomalySeverity = null,
  durationSeconds = 0,
  occurrenceCount = 1,
  origin = INCIDENT_ORIGIN.ANOMALY_PROMOTION,
}) {
  let rank = 0;

  // 1. The anomaly engine's own severity is the floor. It already encodes
  //    "unavailable core system is critical", and re-deriving it here would be
  //    two implementations of one judgement.
  if (anomalySeverity && SEVERITY_RANK[anomalySeverity] != null) {
    rank = Math.max(rank, SEVERITY_RANK[anomalySeverity]);
  }

  // 2. Health state, for a manually declared incident that has no anomaly.
  if (healthState === "unavailable") rank = Math.max(rank, 2);
  else if (healthState === "degraded" || healthState === "stale") rank = Math.max(rank, 1);

  // 3. CENTRALITY. A system many others depend on fails bigger. Computed from
  //    the registered dependency graph — the same graph Phase 2 built and
  //    Phase 3 correlates over — and never from a model's opinion of
  //    importance.
  if (hasSystem(systemId)) {
    const dependents = dependentsOf(systemId).length;
    const domain = getSystem(systemId).domain;
    if (dependents >= 3 || domain === "infrastructure") rank = Math.max(rank, 2);
    if (dependents >= 6) rank = Math.max(rank, 3);
  }

  // 4. DURATION. Something broken for an hour is worse than the same thing
  //    broken for a minute, whatever its initial classification.
  if (durationSeconds >= 3600) rank = Math.min(3, rank + 1);

  // 5. REPETITION. A fifth occurrence is a different problem from a first.
  if (occurrenceCount >= 5) rank = Math.min(3, rank + 1);

  // 6. SECURITY FLOOR. Not additive — a floor, for the reason above.
  if (origin === INCIDENT_ORIGIN.SECURITY_SIGNAL) rank = Math.max(rank, 2);

  return ["low", "moderate", "high", "critical"][Math.min(3, rank)];
}

// ─── Deterministic correlation (§18) ────────────────────────────────

/**
 * The incident's durable identity.
 *
 * §18: "Do not use AI prose as incident identity." So the key is a function of
 * structural facts only — system, classification family, origin — and two
 * anomalies that produce the same key are the same incident by construction
 * rather than by a model deciding they look similar.
 *
 * Note what is NOT in the key: time. A partial unique index makes the key
 * unique only among OPEN incidents, so a recurrence after closure opens a
 * second incident with the same key and the pair reads as a history.
 */
export function correlationKeyFor({ systemId, classification = null, origin = INCIDENT_ORIGIN.ANOMALY_PROMOTION }) {
  const family = String(classification || "unclassified").replace(/[^a-z0-9_]+/gi, "_").toLowerCase();
  return `${origin}:${systemId}:${family}`;
}

/**
 * Should these anomalies be ONE incident?
 *
 * Deterministic, and deliberately conservative: same system, or a shared
 * registered dependency AND an overlapping time window. §18 permits AI to
 * SUGGEST that two episodes are related; this function is what establishes the
 * durable relationship, and it never consults an analysis.
 */
export function anomaliesCorrelate(a, b, { commonDependencies, windowSeconds = 900 }) {
  if (!a || !b) return { correlated: false, reason: "missing_anomaly" };
  if (a.system_id === b.system_id) return { correlated: true, reason: "same_system" };

  const aAt = new Date(a.last_observed_at).getTime();
  const bAt = new Date(b.last_observed_at).getTime();
  if (!Number.isFinite(aAt) || !Number.isFinite(bAt)) return { correlated: false, reason: "unusable_timestamps" };
  if (Math.abs(aAt - bAt) > windowSeconds * 1000) return { correlated: false, reason: "outside_time_window" };

  const shared = commonDependencies([a.system_id, b.system_id]).map((system) => system.systemId);
  if (shared.length) return { correlated: true, reason: "shared_dependency", shared };
  return { correlated: false, reason: "no_shared_dependency" };
}

// ─── Automatic promotion (§17) ──────────────────────────────────────

/**
 * May this anomaly become an incident by itself?
 *
 * §17 asks for deterministic conditions and warns against incident spam. The
 * rules are deliberately narrow — three, not "every confirmed anomaly":
 *
 *   1. a CONFIRMED CRITICAL anomaly;
 *   2. a CONFIRMED HIGH anomaly on a system others depend on;
 *   3. a CONFIRMED anomaly of any severity that has PERSISTED past the
 *      persistence floor — because something moderate that will not go away
 *      is an operational problem even though no single sample was alarming.
 *
 * A candidate anomaly never promotes: candidates are one bad sweep, and the
 * anomaly engine already requires two for confirmation. Moderate and low
 * anomalies that come and go produce nothing, which is the anti-spam property.
 */
export const PROMOTION_PERSISTENCE_SECONDS = 1800;

/**
 * How stale the evidence may be before an anomaly stops being promotable.
 *
 * ─── THIS CONSTANT EXISTS BECAUSE A LIVE RUN FOUND IT MISSING ───────────────
 *
 * The first read-only derivation against production found six confirmed
 * anomalies that all satisfied `shouldPromote` and would have opened six
 * CRITICAL incidents routed to Root. Every one was correct by its own terms —
 * confirmed, persistent, on an infrastructure system, hours old. And every one
 * rested on observations that were 2.3 hours old, because the observer had
 * stopped sweeping.
 *
 * That is the failure this phase is supposed to refuse. An incident asserts
 * that something is broken NOW. An incident derived from evidence nobody has
 * refreshed asserts that something WAS broken, and that nobody has looked
 * since — which is a real problem, but a different one, and paging Root about
 * the wrong one is how an operator learns to ignore the pager.
 *
 * §67 already says stale evidence means no automatic action. Declaring an
 * incident is an automatic action. Fifteen minutes is three of the observer's
 * default five-minute sweeps: long enough that one missed pass is not an
 * outage, short enough that "nobody has looked" is the honest reading.
 */
export const PROMOTION_EVIDENCE_MAX_AGE_SECONDS = 900;

export function shouldPromote(anomaly, { now = new Date() } = {}) {
  if (!anomaly) return { promote: false, reason: "no_anomaly" };
  if (anomaly.status !== "confirmed") {
    return { promote: false, reason: "anomaly_not_confirmed" };
  }
  if (anomaly.flapping) {
    // A flapping episode is real but it is not a stable enough signal to open
    // a response process on; the anomaly surface already shows it.
    return { promote: false, reason: "anomaly_is_flapping" };
  }

  const firstAt = new Date(anomaly.first_observed_at).getTime();
  const durationSeconds = Number.isFinite(firstAt)
    ? Math.max(0, Math.round((new Date(now).getTime() - firstAt) / 1000))
    : 0;

  if (anomaly.severity === INCIDENT_SEVERITY.CRITICAL) {
    return { promote: true, reason: "confirmed_critical_anomaly", durationSeconds };
  }
  if (anomaly.severity === INCIDENT_SEVERITY.HIGH && hasSystem(anomaly.system_id) && dependentsOf(anomaly.system_id).length >= 1) {
    return { promote: true, reason: "confirmed_high_anomaly_on_a_depended_upon_system", durationSeconds };
  }
  if (durationSeconds >= PROMOTION_PERSISTENCE_SECONDS) {
    return { promote: true, reason: "confirmed_anomaly_persisted_past_the_floor", durationSeconds };
  }
  return { promote: false, reason: "does_not_meet_any_promotion_rule", durationSeconds };
}

// ─── Routing (§35, §60) ─────────────────────────────────────────────

/**
 * Which human tier should look at this?
 *
 * Derived from the capability of the operations that could respond, not from
 * severity — a critical incident whose only response is an admin-tier
 * operation should route to admin, not to Root, because routing to a tier that
 * cannot act is the same as not routing.
 */
export function routeToTier({ severity, requiredTiers = [] }) {
  const ranked = ["mod", "admin", "root"];
  const highest = requiredTiers.reduce(
    (acc, tier) => (ranked.indexOf(tier) > ranked.indexOf(acc) ? tier : acc),
    requiredTiers.length ? requiredTiers[0] : null,
  );
  if (highest) return highest;
  // No candidate operation. Severity decides who should know.
  if (severity === INCIDENT_SEVERITY.CRITICAL) return "root";
  if (severity === INCIDENT_SEVERITY.HIGH) return "admin";
  return "mod";
}

/** Operator-facing text, by token. Nothing assembled at runtime. */
export const INCIDENT_STATE_TEXT = Object.freeze({
  [INCIDENT_STATE.DECLARED]: "Rora has opened a response process. Nothing has been done yet.",
  [INCIDENT_STATE.INVESTIGATING]: "Somebody or something is establishing what happened.",
  [INCIDENT_STATE.CONTAINED]: "The blast radius has been bounded. The underlying fault may still be present.",
  [INCIDENT_STATE.RECOVERING]: "A fix has been applied and verified. Recovery is in progress.",
  [INCIDENT_STATE.MONITORING]: "The fix is holding so far. A window is running before this may resolve.",
  [INCIDENT_STATE.RESOLVED]: "The failure condition no longer exists. The record is not yet finalized.",
  [INCIDENT_STATE.CLOSED]: "The operational record has been reviewed and finalized.",
});

/** §42. How long a recovery must hold before an incident may resolve. */
export const MONITORING_WINDOW_SECONDS = Object.freeze({
  low: 300,
  moderate: 600,
  high: 1800,
  critical: 3600,
});
