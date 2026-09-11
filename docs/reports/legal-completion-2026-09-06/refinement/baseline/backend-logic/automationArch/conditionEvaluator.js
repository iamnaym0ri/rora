// RORA CONTROL PLANE — Phase 5. THE DETERMINISTIC CONDITION EVALUATOR.
//
// Ten named evaluators over an evidence bundle. Pure — no database, no clock
// of its own, no network — so every policy decision in this system can be
// driven in a unit test with fabricated evidence and no I/O.
//
// ═══════════════════════════════════════════════════════════════════════════
// §33 — WHY THERE IS NO `model_confidence_above` CONDITION
// ═══════════════════════════════════════════════════════════════════════════
//
//     if model.confidence > 0.92: execute
//
// is forbidden as sufficient authority, and the way to make that structural
// rather than aspirational is to give the evaluator no way to read a model at
// all. The evidence bundle this file accepts contains health, anomalies, runs,
// job queues, incidents and policy state. It does not contain an analysis, a
// hypothesis, or a confidence — not because reading one is checked and
// refused, but because there is no parameter for it.
//
// An analysis can still cause an incident to exist, and a recommendation can
// still point a human at an operation. What neither can do is satisfy a
// condition, because conditions are computed here and this file cannot see
// them.
//
// ═══════════════════════════════════════════════════════════════════════════
// AND WHY EVERY EVALUATOR RETURNS A REASON
// ═══════════════════════════════════════════════════════════════════════════
//
// §78's simulation has to answer "which conditions pass, which fail, and why"
// before a human arms a policy. A boolean cannot answer that, so each returns
// `{ met, reason, observed }` and the observed value is the number the decision
// rests on — the same discipline the Verse health plane uses for its claims.

import { dependenciesOf, hasSystem } from "../controlPlaneArch/systemRegistry.js";
import { CONDITION_KIND, CONDITION_SPEC } from "../controlPlaneArch/automationContract.js";
import { severityAtLeast } from "../incidentArch/incidentContract.js";

const HEALTHY_ENOUGH = new Set(["healthy", "degraded"]);

function outcome(met, reason, observed = null) {
  return { met, reason, observed };
}

/** Missing evidence is never a pass. §67: stale/unknown/never_observed → no action. */
function requireEvidence(value, reason) {
  return value == null ? outcome(false, reason) : null;
}

const EVALUATOR = Object.freeze({
  [CONDITION_KIND.ANOMALY_CONFIRMED]: (params, evidence) => {
    const anomalies = evidence.anomalies;
    if (!Array.isArray(anomalies)) return outcome(false, "anomaly_evidence_unavailable");
    const matches = anomalies.filter((anomaly) => {
      if (anomaly.status !== "confirmed") return false;
      if (params.systemId && anomaly.system_id !== params.systemId) return false;
      if (params.classification && anomaly.classification !== params.classification) return false;
      if (params.severityAtLeast && !severityAtLeast(anomaly.severity, params.severityAtLeast)) return false;
      return true;
    });
    return matches.length
      ? outcome(true, "confirmed_anomaly_present", { count: matches.length, ids: matches.map((a) => a.id).slice(0, 8) })
      : outcome(false, "no_confirmed_anomaly_matches");
  },

  [CONDITION_KIND.SYSTEM_HEALTH_IS]: (params, evidence) => {
    const health = evidence.healthBySystem?.[params.systemId];
    const missing = requireEvidence(health, "system_health_never_observed");
    if (missing) return missing;
    const states = Array.isArray(params.states) ? params.states : [params.states];
    return states.includes(health.state)
      ? outcome(true, "system_health_matches", { state: health.state, source: health.source })
      : outcome(false, "system_health_does_not_match", { state: health.state, expected: states });
  },

  [CONDITION_KIND.SYSTEM_HEALTH_FOR_DURATION]: (params, evidence) => {
    const health = evidence.healthBySystem?.[params.systemId];
    const missing = requireEvidence(health, "system_health_never_observed");
    if (missing) return missing;
    const states = Array.isArray(params.states) ? params.states : [params.states];
    if (!states.includes(health.state)) {
      return outcome(false, "system_health_does_not_match", { state: health.state, expected: states });
    }
    // Duration comes from the ANOMALY EPISODE, not from the health row: health
    // is a fold of the latest observations and has no memory, while an episode
    // records when the condition first appeared. Using the health row's
    // `observedAt` would measure how recently we looked, not how long it has
    // been wrong.
    const episode = (evidence.anomalies || []).find(
      (anomaly) => anomaly.system_id === params.systemId && ["candidate", "confirmed"].includes(anomaly.status),
    );
    if (!episode) return outcome(false, "no_open_episode_to_measure_duration_from");
    const firstAt = new Date(episode.first_observed_at).getTime();
    if (!Number.isFinite(firstAt)) return outcome(false, "episode_has_no_usable_start_time");
    const heldSeconds = Math.max(0, Math.round((evidence.nowMs - firstAt) / 1000));
    return heldSeconds >= Number(params.seconds)
      ? outcome(true, "state_held_long_enough", { heldSeconds, required: Number(params.seconds) })
      : outcome(false, "state_has_not_held_long_enough", { heldSeconds, required: Number(params.seconds) });
  },

  [CONDITION_KIND.DEPENDENCY_HEALTH_IS]: (params, evidence) => {
    if (!hasSystem(params.systemId)) return outcome(false, "system_not_registered");
    const dependencies = dependenciesOf(params.systemId).map((system) => system.systemId);
    if (!dependencies.length) return outcome(true, "system_has_no_registered_dependencies", { dependencies: [] });
    const states = Array.isArray(params.states) ? params.states : [...HEALTHY_ENOUGH];
    const mode = params.mode === "any" ? "any" : "all";
    const observed = dependencies.map((systemId) => ({
      systemId,
      state: evidence.healthBySystem?.[systemId]?.state ?? "never_observed",
    }));
    // An UNOBSERVED dependency is not a satisfied one. §67 again: unknown is
    // not healthy, and automation must not act because it failed to look.
    const satisfied = observed.filter((entry) => states.includes(entry.state));
    const met = mode === "any" ? satisfied.length > 0 : satisfied.length === observed.length;
    return met
      ? outcome(true, "dependencies_sufficiently_healthy", { observed, mode })
      : outcome(false, "dependency_not_healthy_enough", { observed, mode, expected: states });
  },

  [CONDITION_KIND.JOB_ERROR_COUNT_ABOVE]: (params, evidence) => {
    const queue = evidence.jobQueue;
    const missing = requireEvidence(queue, "job_queue_evidence_unavailable");
    if (missing) return missing;
    const errors = Number(queue.counts?.error ?? 0);
    return errors > Number(params.threshold)
      ? outcome(true, "job_error_count_above_threshold", { errors, threshold: Number(params.threshold) })
      : outcome(false, "job_error_count_at_or_below_threshold", { errors, threshold: Number(params.threshold) });
  },

  [CONDITION_KIND.OPERATION_NOT_RUN_WITHIN]: (params, evidence) => {
    const runs = evidence.recentRuns;
    if (!Array.isArray(runs)) return outcome(false, "run_evidence_unavailable");
    const cutoff = evidence.nowMs - Number(params.seconds) * 1000;
    const recent = runs.filter((run) =>
      run.operation_id === evidence.operationId && new Date(run.started_at).getTime() >= cutoff);
    return recent.length
      ? outcome(false, "operation_ran_inside_the_window", { count: recent.length, seconds: Number(params.seconds) })
      : outcome(true, "operation_has_not_run_inside_the_window", { seconds: Number(params.seconds) });
  },

  [CONDITION_KIND.INCIDENT_SEVERITY_AT_LEAST]: (params, evidence) => {
    const incident = evidence.incident;
    const missing = requireEvidence(incident, "no_incident_context");
    if (missing) return missing;
    return severityAtLeast(incident.severity, params.severity)
      ? outcome(true, "incident_severity_meets_floor", { severity: incident.severity, floor: params.severity })
      : outcome(false, "incident_severity_below_floor", { severity: incident.severity, floor: params.severity });
  },

  [CONDITION_KIND.COOLDOWN_ELAPSED]: (_params, evidence) => {
    const policy = evidence.policy;
    const missing = requireEvidence(policy, "policy_state_unavailable");
    if (missing) return missing;
    if (!policy.last_fired_at) return outcome(true, "policy_has_never_fired");
    const elapsed = Math.round((evidence.nowMs - new Date(policy.last_fired_at).getTime()) / 1000);
    return elapsed >= Number(policy.cooldown_seconds)
      ? outcome(true, "cooldown_elapsed", { elapsedSeconds: elapsed, cooldownSeconds: policy.cooldown_seconds })
      : outcome(false, "cooldown_has_not_elapsed", { elapsedSeconds: elapsed, cooldownSeconds: policy.cooldown_seconds });
  },

  [CONDITION_KIND.NO_OPEN_RUN_FOR_SCOPE]: (_params, evidence) => {
    const runs = evidence.openRuns;
    if (!Array.isArray(runs)) return outcome(false, "run_evidence_unavailable");
    const conflicting = runs.filter((run) => run.scope_ref === evidence.scopeRef);
    return conflicting.length
      ? outcome(false, "an_open_run_already_exists_for_this_scope", { runIds: conflicting.map((run) => String(run.id)) })
      : outcome(true, "no_open_run_for_this_scope");
  },

  [CONDITION_KIND.EVIDENCE_FRESH_WITHIN]: (params, evidence) => {
    const newest = evidence.newestEvidenceAtMs;
    const missing = requireEvidence(newest, "no_evidence_timestamp");
    if (missing) return missing;
    const ageSeconds = Math.max(0, Math.round((evidence.nowMs - newest) / 1000));
    return ageSeconds <= Number(params.seconds)
      ? outcome(true, "evidence_is_fresh", { ageSeconds, maxSeconds: Number(params.seconds) })
      : outcome(false, "evidence_is_stale", { ageSeconds, maxSeconds: Number(params.seconds) });
  },
});

/** Validate a condition against its spec. Used at policy creation, before storage. */
export function validateCondition(condition) {
  const spec = CONDITION_SPEC[condition?.kind];
  if (!spec) {
    throw Object.assign(new Error(`Unknown automation condition: ${condition?.kind}`), {
      code: "automation_condition_unknown", status: 400, preEffect: true,
    });
  }
  const params = condition.params || {};
  for (const key of spec.required) {
    if (params[key] === undefined || params[key] === null || params[key] === "") {
      throw Object.assign(new Error(`Condition ${condition.kind} requires "${key}".`), {
        code: "automation_condition_param_missing", status: 400, preEffect: true,
      });
    }
  }
  const unknown = Object.keys(params).filter((key) => !spec.params.includes(key));
  if (unknown.length) {
    // An unrecognized parameter is refused rather than ignored: silently
    // dropping it would let a policy LOOK narrower than it evaluates.
    throw Object.assign(new Error(`Condition ${condition.kind} does not accept: ${unknown.join(", ")}`), {
      code: "automation_condition_param_unknown", status: 400, preEffect: true,
    });
  }
  return { kind: condition.kind, params };
}

/**
 * Evaluate every condition. Returns each result, not just the verdict.
 *
 * Deliberately evaluates ALL of them rather than short-circuiting on the first
 * failure: §78's simulation must show an operator which conditions pass and
 * which fail, and a short circuit would hide everything after the first no.
 */
export function evaluateConditions(conditions, evidence) {
  const results = (conditions || []).map((condition) => {
    const evaluator = EVALUATOR[condition.kind];
    if (!evaluator) {
      // Unreachable through the store — the DB CHECK and `validateCondition`
      // both refuse an unknown kind — so this can only be a code/data skew.
      // It denies, and says which kind it could not evaluate.
      return { kind: condition.kind, params: condition.params, met: false, reason: "condition_kind_not_implemented", observed: null };
    }
    const result = evaluator(condition.params || {}, evidence);
    return { kind: condition.kind, params: condition.params, ...result };
  });
  // A policy with NO conditions never fires. A condition-less auto_execute
  // policy would be "run this whenever you look", which is not a policy.
  const met = results.length > 0 && results.every((result) => result.met);
  return { met, results, failed: results.filter((result) => !result.met) };
}
