// RORA CONTROL PLANE — Phase 5. THE INCIDENT ADAPTERS.
//
// Thin, exactly like every adapter before them: they translate a control-plane
// operation's params into an incident-service call and translate the answer
// back. All authority lives in the engine, all invariants live in the service,
// and this file owns neither.
//
// The one non-obvious thing here is the ACTOR THREADING. An incident timeline
// records who did each thing, and the engine's actor — human, delegate or
// automation — is exactly the right input for that. So every adapter takes the
// actor from the engine's call and passes it through unchanged rather than
// re-deriving a person from the session, which is how a delegate's action would
// have ended up attributed to the delegate instead of the operator behind it.

import { incidentService } from "../../incidentArch/incidentService.js";
import { INCIDENT_ORIGIN, INCIDENT_STATE } from "../../incidentArch/incidentContract.js";

export function inspectIncidents({ params = {} } = {}) {
  return incidentService.list({
    state: params.state || null,
    open: params.open === undefined ? null : Boolean(params.open),
    severity: params.severity || null,
    systemId: params.systemId || null,
    limit: params.limit,
  });
}

export function inspectIncident({ params = {} } = {}) {
  return incidentService.detail(String(params.incidentId || ""));
}

export async function executeDeclareIncident({ actor, params = {}, ctx = {} }) {
  const { incident, deduplicated } = await incidentService.declareIncident({
    actor,
    origin: INCIDENT_ORIGIN.MANUAL_DECLARATION,
    systemId: String(params.systemId || ""),
    classification: params.classification || null,
    title: String(params.title || "").slice(0, 300),
    summary: params.summary ? String(params.summary).slice(0, 4000) : null,
    severity: params.severity || null,
    affectedSystems: Array.isArray(params.affectedSystems) ? params.affectedSystems : [],
    anomalyIds: Array.isArray(params.anomalyIds) ? params.anomalyIds : [],
    requiredTiers: Array.isArray(params.requiredTiers) ? params.requiredTiers : [],
    correlationId: ctx.correlationId || null,
  });
  return { incidentId: incident.id, state: incident.state, severity: incident.severity, deduplicated };
}

/**
 * Verify a declaration by RE-READING the incident.
 *
 * `deduplicated` verifies too, and that is the point: dedupe is the correct
 * outcome of declaring an incident that already exists, not a failure. What
 * would be a failure is claiming to have declared one and finding nothing.
 */
export async function verifyDeclareIncident({ result }) {
  if (!result?.incidentId) return { outcome: "failed", evidence: { reason: "no_incident_id_returned" } };
  const found = await incidentService.detail(result.incidentId).catch(() => null);
  return found
    ? { outcome: "verified", evidence: { incidentId: result.incidentId, state: found.incident.state, deduplicated: result.deduplicated } }
    : { outcome: "failed", evidence: { reason: "incident_not_readable_after_declaration", incidentId: result.incidentId } };
}

export async function executeTransitionIncident({ actor, params = {}, ctx = {} }) {
  const incidentId = String(params.incidentId || "");
  const next = String(params.state || "");
  if (next === INCIDENT_STATE.RESOLVED) {
    const resolved = await incidentService.resolveIncident(incidentId, {
      actor,
      note: params.note || null,
      acceptOpenRuns: params.acceptOpenRuns === true,
      correlationId: ctx.correlationId || null,
    });
    return { incidentId, state: resolved.state, acceptedOpenRuns: Boolean(resolved.open_run_acceptance) };
  }
  if (next === INCIDENT_STATE.CLOSED) {
    const closed = await incidentService.closeIncident(incidentId, {
      actor, note: params.note || null, correlationId: ctx.correlationId || null,
    });
    return { incidentId, state: closed.state };
  }
  const moved = await incidentService.transition(incidentId, next, {
    actor,
    summary: String(params.summary || "").slice(0, 1000) || `Moved to ${next}.`,
    correlationId: ctx.correlationId || null,
  });
  return { incidentId, state: moved.state };
}

export async function verifyTransitionIncident({ params, result }) {
  const found = await incidentService.detail(String(params.incidentId || "")).catch(() => null);
  if (!found) return { outcome: "inconclusive", evidence: { reason: "incident_not_readable_after_transition" } };
  return found.incident.state === result.state
    ? { outcome: "verified", evidence: { incidentId: result.incidentId, state: found.incident.state } }
    : { outcome: "failed", evidence: { expected: result.state, observed: found.incident.state } };
}

export async function executeChangeIncidentSeverity({ actor, params = {}, ctx = {} }) {
  const changed = await incidentService.changeSeverity(String(params.incidentId || ""), String(params.severity || ""), {
    actor, reason: String(params.reason || "").slice(0, 2000), correlationId: ctx.correlationId || null,
  });
  return { incidentId: changed.id, severity: changed.severity };
}

export async function verifyChangeIncidentSeverity({ params, result }) {
  const found = await incidentService.detail(String(params.incidentId || "")).catch(() => null);
  if (!found) return { outcome: "inconclusive", evidence: { reason: "incident_not_readable" } };
  return found.incident.severity === result.severity
    ? { outcome: "verified", evidence: { severity: found.incident.severity } }
    : { outcome: "failed", evidence: { expected: result.severity, observed: found.incident.severity } };
}

export function previewDeclareIncident(params = {}) {
  return {
    systemId: params.systemId || null,
    title: String(params.title || "").slice(0, 300),
    severity: params.severity || "derived from the system, its health and how long it has held",
    note: "Declaring an incident writes a record and a timeline entry. It changes nothing about the platform's behaviour.",
  };
}

export function previewTransitionIncident(params = {}) {
  return {
    incidentId: params.incidentId || null,
    to: params.state || null,
    note: params.state === INCIDENT_STATE.RESOLVED
      ? "Resolving refuses while runs attached to this incident are still open, unless a person explicitly accepts that uncertainty."
      : "A transition appends to the timeline; it never rewrites what is already there.",
  };
}
