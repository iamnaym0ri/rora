// RORA CONTROL PLANE — Phase 5. THE INCIDENT SERVICE.
//
// Declaration, promotion, timeline, state movement, resolution and closure.
//
// ─── THE RULE THAT SHAPES EVERY FUNCTION HERE ───────────────────────────────
//
// §16: "Do not rewrite history when state changes."
//
// So every mutation is a PAIR: the row moves, and an event is appended saying
// it moved and who moved it. The event is written even when the caller is a
// machine, and the event's `actor_kind` distinguishes all four — §74's
// "do not flatten them into `Admin did things`".
//
// ─── AND THE ONE THAT SHAPES RESOLUTION ─────────────────────────────────────
//
// §84: an incident is not operationally resolved while a relevant operation
// sits in `effect_possible`, `reconciliation_required` or `verification_failed`
// — unless an authorized human explicitly accepts the remaining uncertainty.
// `resolveIncident` refuses by default and records the acceptance when it is
// given, so "we closed it because the dashboard was noisy" leaves a trace with
// a name on it.

import { logger } from "../shared/logger.js";
import { commonDependencies, hasSystem } from "../controlPlaneArch/systemRegistry.js";
import { OPEN_STATES as OPEN_RUN_STATES } from "../controlPlaneArch/runState.js";
import { incidentModel } from "./incidentModel.js";
import {
  INCIDENT_ORIGIN,
  INCIDENT_SEVERITY,
  INCIDENT_STATE,
  INCIDENT_STATE_TEXT,
  IncidentError,
  MONITORING_WINDOW_SECONDS,
  OPEN_INCIDENT_STATES,
  TIMELINE_EVENT,
  anomaliesCorrelate,
  assertTransition,
  correlationKeyFor,
  deriveSeverity,
  routeToTier,
  severityAtLeast,
  shouldPromote,
} from "./incidentContract.js";

/** Normalize any actor — human, observer, automation, system — for the timeline. */
function timelineActor(actor) {
  if (!actor) return { actor_kind: "system", actor_ref: "control_plane", actor_tier: null };
  switch (actor.kind) {
    case "privileged_account":
      return { actor_kind: "privileged_account", actor_ref: String(actor.id), actor_tier: actor.tier };
    case "verse_owner_delegate":
      // A delegate is a human acting under a grant; the timeline records the
      // human, because that is who did it.
      return { actor_kind: "privileged_account", actor_ref: String(actor.onBehalfOf?.id ?? actor.id), actor_tier: actor.onBehalfOf?.tier ?? null };
    case "observer":
      return { actor_kind: "observer", actor_ref: String(actor.id), actor_tier: null };
    case "automation":
      return { actor_kind: "automation", actor_ref: String(actor.id), actor_tier: null };
    default:
      return { actor_kind: "system", actor_ref: actor.id ? String(actor.id) : "control_plane", actor_tier: null };
  }
}

export function createIncidentService({ model = incidentModel } = {}) {
  async function record(incidentId, { actor, eventType, summary, detail = {}, evidenceRefs = [], correlationId = null }) {
    return model.appendEvent({
      incident_id: incidentId,
      event_type: eventType,
      ...timelineActor(actor),
      summary,
      detail,
      evidence_refs: evidenceRefs,
      correlation_id: correlationId,
    });
  }

  // ─── Declaration ──────────────────────────────────────────────────

  /**
   * Open an incident, or return the one already open for this correlation key.
   *
   * Deduplication is a plain read of the partial unique index's key, not a
   * similarity judgement (§18). A second call for the same key while one is
   * open LINKS its evidence into the existing incident and returns it — so a
   * flapping system produces one incident with a growing timeline rather than
   * a queue of near-identical rows.
   */
  async function declareIncident({
    actor = null,
    origin,
    systemId,
    classification = null,
    title,
    summary = null,
    detectedAt = new Date(),
    anomalyIds = [],
    affectedSystems = [],
    severity = null,
    severityInputs = {},
    requiredTiers = [],
    correlationId = null,
  }) {
    if (!systemId) throw new IncidentError("incident_system_required", "An incident must name the system it is about.");
    if (!Object.values(INCIDENT_ORIGIN).includes(origin)) {
      throw new IncidentError("incident_origin_unknown", `Unknown incident origin: ${origin}`);
    }
    if (origin === INCIDENT_ORIGIN.MANUAL_DECLARATION && actor?.kind !== "privileged_account") {
      throw new IncidentError("incident_manual_requires_operator",
        "A manual declaration must be made by a privileged operator.", 403);
    }

    const key = correlationKeyFor({ systemId, classification, origin });
    const existing = await model.findOpenByCorrelationKey(key);
    if (existing) {
      const merged = [...new Set([...(existing.anomaly_ids || []), ...anomalyIds])];
      if (merged.length !== (existing.anomaly_ids || []).length) {
        await model.updateIncident(existing.id, { anomaly_ids: merged });
        await record(existing.id, {
          actor, eventType: TIMELINE_EVENT.ANOMALY_LINKED,
          summary: "Further evidence was linked to this open incident rather than opening a second one.",
          detail: { correlationKey: key, addedAnomalies: anomalyIds }, correlationId,
        });
      }
      return { incident: existing, deduplicated: true };
    }

    const resolvedSeverity = severity || deriveSeverity({ systemId, origin, ...severityInputs });
    const tier = routeToTier({ severity: resolvedSeverity, requiredTiers });

    const incident = await model.createIncident({
      correlation_key: key,
      title,
      summary,
      state: INCIDENT_STATE.DECLARED,
      severity: resolvedSeverity,
      severity_basis: severity ? "human_override" : "deterministic",
      origin,
      primary_system_id: systemId,
      affected_systems: [...new Set([systemId, ...affectedSystems])],
      anomaly_ids: anomalyIds,
      assigned_tier: tier,
      detected_at: new Date(detectedAt).toISOString(),
      declared_by_account_id: actor?.kind === "privileged_account" ? actor.id : null,
      correlation_id: correlationId,
    });

    await record(incident.id, {
      actor, eventType: TIMELINE_EVENT.DECLARED,
      summary: `Incident declared at ${resolvedSeverity} severity from ${origin.replaceAll("_", " ")}.`,
      detail: { correlationKey: key, severityBasis: incident.severity_basis, severityInputs, routedTo: tier },
      evidenceRefs: anomalyIds.map((id) => `anomaly:${id}`),
      correlationId,
    });
    return { incident, deduplicated: false };
  }

  /**
   * §17 — deterministic promotion from confirmed anomalies.
   *
   * Called by the observer sweep. Creating an incident RECORD is
   * non-destructive, so §12 permits automating it; nothing here executes an
   * operation or evaluates a policy.
   *
   * Correlated anomalies (§18) are folded before promotion: two confirmed
   * anomalies sharing a registered dependency inside the window become one
   * incident whose origin says so, rather than two incidents a human has to
   * notice are the same thing.
   */
  async function promoteFromAnomalies({ anomalies, actor, now = new Date(), correlationId = null }) {
    const eligible = [];
    for (const anomaly of anomalies || []) {
      const verdict = shouldPromote(anomaly, { now });
      if (verdict.promote) eligible.push({ anomaly, verdict });
    }
    if (!eligible.length) return { declared: [], deduplicated: [], considered: (anomalies || []).length };

    // Fold correlated pairs into groups, deterministically.
    const groups = [];
    for (const entry of eligible) {
      const target = groups.find((group) => group.some(
        (member) => anomaliesCorrelate(member.anomaly, entry.anomaly, { commonDependencies }).correlated,
      ));
      if (target) target.push(entry);
      else groups.push([entry]);
    }

    const declared = [];
    const deduplicated = [];
    for (const group of groups) {
      // The most severe anomaly in a group names the incident.
      const lead = group.reduce((worst, entry) =>
        (severityAtLeast(entry.anomaly.severity, worst.anomaly.severity) ? entry : worst), group[0]);
      const origin = group.length > 1 ? INCIDENT_ORIGIN.CORRELATED_ANOMALIES : INCIDENT_ORIGIN.ANOMALY_PROMOTION;
      const outcome = await declareIncident({
        actor,
        origin,
        systemId: lead.anomaly.system_id,
        classification: lead.anomaly.classification,
        title: group.length > 1
          ? `${group.length} correlated anomalies across ${new Set(group.map((e) => e.anomaly.system_id)).size} systems`
          : `${lead.anomaly.system_id}: ${lead.anomaly.classification.replaceAll("_", " ")}`,
        summary: lead.anomaly.reason,
        detectedAt: lead.anomaly.first_observed_at,
        anomalyIds: group.map((entry) => entry.anomaly.id),
        affectedSystems: group.map((entry) => entry.anomaly.system_id),
        severityInputs: {
          anomalySeverity: lead.anomaly.severity,
          durationSeconds: lead.verdict.durationSeconds,
          occurrenceCount: lead.anomaly.occurrence_count,
        },
        correlationId,
      });
      (outcome.deduplicated ? deduplicated : declared).push(outcome.incident);
    }
    return { declared, deduplicated, considered: (anomalies || []).length };
  }

  // ─── Movement ─────────────────────────────────────────────────────

  async function transition(incidentId, nextState, { actor, summary, detail = {}, correlationId = null } = {}) {
    const incident = await model.getIncident(incidentId);
    if (!incident) throw new IncidentError("incident_not_found", "Incident not found.", 404);
    assertTransition(incident.state, nextState);

    const patch = { state: nextState };
    const at = new Date().toISOString();
    if (nextState === INCIDENT_STATE.CONTAINED) patch.contained_at = at;
    if (nextState === INCIDENT_STATE.RECOVERING) patch.recovering_since = at;
    if (nextState === INCIDENT_STATE.MONITORING) {
      // §42. A verified fix starts a clock; it does not end the incident.
      const seconds = MONITORING_WINDOW_SECONDS[incident.severity] ?? 600;
      patch.monitoring_until = new Date(Date.now() + seconds * 1000).toISOString();
    }

    const moved = await model.transitionIncident(incidentId, { expectedState: incident.state, patch });
    if (!moved) throw new IncidentError("incident_state_moved", "This incident changed state while you were acting on it.", 409);

    await record(incidentId, {
      actor, eventType: TIMELINE_EVENT.STATE_CHANGED,
      summary: summary || `${incident.state} → ${nextState}. ${INCIDENT_STATE_TEXT[nextState]}`,
      detail: { from: incident.state, to: nextState, ...detail, monitoringUntil: patch.monitoring_until ?? null },
      correlationId,
    });
    return moved;
  }

  async function changeSeverity(incidentId, severity, { actor, reason, correlationId = null }) {
    const incident = await model.getIncident(incidentId);
    if (!incident) throw new IncidentError("incident_not_found", "Incident not found.", 404);
    if (!Object.values(INCIDENT_SEVERITY).includes(severity)) {
      throw new IncidentError("incident_severity_unknown", `Unknown severity: ${severity}`);
    }
    if (incident.severity === severity) return incident;
    const updated = await model.updateIncident(incidentId, {
      severity,
      // A human raising severity is a human_override, forever. The deterministic
      // basis is not restored by a later automatic evaluation, because the fact
      // that a person disagreed with the computation is itself evidence.
      severity_basis: actor?.kind === "privileged_account" ? "human_override" : incident.severity_basis,
      assigned_tier: routeToTier({ severity, requiredTiers: [] }),
    });
    await record(incidentId, {
      actor, eventType: TIMELINE_EVENT.SEVERITY_CHANGED,
      summary: `Severity ${incident.severity} → ${severity}.`,
      detail: { from: incident.severity, to: severity, reason: reason || null }, correlationId,
    });
    return updated;
  }

  // ─── Resolution and closure (§43, §84) ────────────────────────────

  /**
   * Resolve, but only when the evidence permits it.
   *
   * Two refusals:
   *   1. an open run (§84). The incident cannot claim the failure is gone
   *      while an operation it performed may or may not have taken effect.
   *      A human may ACCEPT that uncertainty explicitly, and the acceptance is
   *      stored with their identity — §84's "defined closure rule".
   *   2. a monitoring window that has not elapsed (§42), unless a human
   *      overrides. Automation may never override it.
   */
  async function resolveIncident(incidentId, { actor, note = null, acceptOpenRuns = false, correlationId = null }) {
    const incident = await model.getIncident(incidentId);
    if (!incident) throw new IncidentError("incident_not_found", "Incident not found.", 404);

    const runs = await model.listIncidentRuns(incidentId);
    const open = runs.filter((run) => OPEN_RUN_STATES.has(run.lifecycle_state));
    if (open.length && !acceptOpenRuns) {
      throw new IncidentError("incident_has_open_runs",
        `${open.length} operation run(s) attached to this incident have an unresolved effect. Reconcile them, or accept the remaining uncertainty explicitly.`,
        409);
    }
    if (open.length && actor?.kind !== "privileged_account") {
      // §39/§84. Automation may never autonomously mark its own uncertainty
      // resolved. Only a person may accept it.
      throw new IncidentError("incident_uncertainty_needs_a_human",
        "Remaining operational uncertainty can only be accepted by a person.", 403);
    }

    if (incident.state === INCIDENT_STATE.MONITORING && incident.monitoring_until
      && new Date(incident.monitoring_until) > new Date()) {
      if (actor?.kind !== "privileged_account") {
        throw new IncidentError("incident_monitoring_window_open",
          "The recovery monitoring window has not elapsed. Automation may not shorten it.", 409);
      }
    }

    const at = new Date().toISOString();
    assertTransition(incident.state, INCIDENT_STATE.RESOLVED);
    const patch = { state: INCIDENT_STATE.RESOLVED, resolved_at: at };
    if (open.length) {
      patch.open_run_acceptance = {
        acceptedBy: { accountId: actor.id, tier: actor.tier },
        acceptedAt: at,
        runIds: open.map((run) => String(run.id)),
        note: note || null,
      };
    }
    const moved = await model.transitionIncident(incidentId, { expectedState: incident.state, patch });
    if (!moved) throw new IncidentError("incident_state_moved", "This incident changed state while you were acting on it.", 409);

    if (open.length) {
      await record(incidentId, {
        actor, eventType: TIMELINE_EVENT.UNCERTAINTY_ACCEPTED,
        summary: `${open.length} run(s) with an unresolved effect were explicitly accepted at resolution.`,
        detail: patch.open_run_acceptance, correlationId,
      });
    }
    await record(incidentId, {
      actor, eventType: TIMELINE_EVENT.RESOLVED,
      summary: note || "The failure condition no longer exists.",
      detail: { openRunsAccepted: open.length }, correlationId,
    });
    return moved;
  }

  /**
   * Close the record.
   *
   * §43: "Do not require human bureaucracy for trivial auto-resolved incidents
   * if that creates useless queues. But serious incidents should retain
   * explicit closure." So a low-severity resolved incident may be closed by
   * the system; moderate and above require a person, and the requirement is
   * enforced here rather than by hoping nobody automates it.
   */
  async function closeIncident(incidentId, { actor, note = null, correlationId = null }) {
    const incident = await model.getIncident(incidentId);
    if (!incident) throw new IncidentError("incident_not_found", "Incident not found.", 404);
    assertTransition(incident.state, INCIDENT_STATE.CLOSED);
    if (severityAtLeast(incident.severity, INCIDENT_SEVERITY.MODERATE) && actor?.kind !== "privileged_account") {
      throw new IncidentError("incident_closure_needs_a_human",
        "An incident at moderate severity or above is closed by a person, not by the system.", 403);
    }
    const moved = await model.transitionIncident(incidentId, {
      expectedState: incident.state,
      patch: {
        state: INCIDENT_STATE.CLOSED,
        closed_at: new Date().toISOString(),
        closed_by_account_id: actor?.kind === "privileged_account" ? actor.id : null,
        closure_note: note || null,
      },
    });
    if (!moved) throw new IncidentError("incident_state_moved", "This incident changed state while you were acting on it.", 409);
    await record(incidentId, {
      actor, eventType: TIMELINE_EVENT.CLOSED,
      summary: note || "The operational record was reviewed and finalized.", correlationId,
    });
    return moved;
  }

  /**
   * §42 — sweep monitoring windows that have elapsed.
   *
   * Deterministic and non-destructive: an incident whose window has passed and
   * whose systems are healthy resolves; one whose systems are not healthy goes
   * back to investigating with a timeline entry saying the recovery did not
   * hold. This is the function that stops "restart worked for six seconds".
   */
  async function sweepMonitoring({ healthSnapshot, actor, now = new Date() }) {
    const monitoring = await model.listIncidents({ state: INCIDENT_STATE.MONITORING, limit: 200 });
    const byId = new Map((healthSnapshot?.systems || []).map((entry) => [entry.system.systemId, entry.health]));
    const resolved = [];
    const regressed = [];
    for (const incident of monitoring) {
      if (incident.monitoring_until && new Date(incident.monitoring_until) > new Date(now)) continue;
      const affected = Array.isArray(incident.affected_systems) ? incident.affected_systems : [incident.primary_system_id];
      const unhealthy = affected.filter((systemId) => {
        const health = byId.get(systemId);
        return health && ["unavailable", "degraded"].includes(health.state);
      });
      if (unhealthy.length) {
        await transition(incident.id, INCIDENT_STATE.INVESTIGATING, {
          actor,
          summary: "The recovery did not hold through its monitoring window.",
          detail: { stillUnhealthy: unhealthy },
        });
        regressed.push(incident.id);
        continue;
      }
      try {
        await resolveIncident(incident.id, { actor, note: "Recovery held for the full monitoring window." });
        resolved.push(incident.id);
      } catch (error) {
        // An incident with an open run cannot auto-resolve. It stays in
        // monitoring and a person picks it up — which is correct, not a bug.
        logger.info({ incidentId: incident.id, code: error.code, context: "incidents" },
          "Monitoring window elapsed but the incident could not auto-resolve");
      }
    }
    return { resolved, regressed, considered: monitoring.length };
  }

  // ─── Projection ───────────────────────────────────────────────────

  async function detail(incidentId) {
    const incident = await model.getIncident(incidentId);
    if (!incident) throw new IncidentError("incident_not_found", "Incident not found.", 404);
    const [events, runs] = await Promise.all([
      model.listEvents(incidentId),
      model.listIncidentRuns(incidentId),
    ]);
    const openRuns = runs.filter((run) => OPEN_RUN_STATES.has(run.lifecycle_state));
    return {
      incident: {
        ...incident,
        stateText: INCIDENT_STATE_TEXT[incident.state],
        open: OPEN_INCIDENT_STATES.has(incident.state),
        systemsKnown: (incident.affected_systems || []).every((systemId) => hasSystem(systemId)),
      },
      timeline: events,
      runs,
      openRuns,
      // §76 — the operator's questions, answered in the payload rather than
      // left for the browser to infer.
      answers: {
        whatIsBroken: incident.title,
        whenDidItBegin: incident.detected_at,
        whoDetectedIt: incident.origin,
        didAutomationAct: runs.some((run) => run.actor_kind === "automation"),
        didAHumanAct: runs.some((run) => run.actor_kind === "privileged_account"),
        whatStillNeedsAttention: openRuns.length
          ? `${openRuns.length} operation run(s) have an unresolved effect.`
          : incident.state === "monitoring"
            ? `Watching until ${incident.monitoring_until}.`
            : null,
      },
    };
  }

  /** The Admin list. A projection, so the surface never reads raw column names. */
  async function list(filters = {}) {
    const rows = await model.listIncidents(filters);
    return {
      incidents: rows.map((row) => ({
        ...row,
        stateText: INCIDENT_STATE_TEXT[row.state],
        open: OPEN_INCIDENT_STATES.has(row.state),
      })),
      counts: await model.counts(),
    };
  }

  return Object.freeze({
    declareIncident, promoteFromAnomalies, transition, changeSeverity,
    resolveIncident, closeIncident, sweepMonitoring, detail, list, record, model,
  });
}

export const incidentService = createIncidentService();
