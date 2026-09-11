// RORA CONTROL PLANE — Phase 5. THE INCIDENT MODEL.
//
// The only reader and writer of `platform_incidents` and
// `platform_incident_events`. No authorization here — that lives in the
// service and, for anything operator-initiated, in the operation engine.
//
// The timeline has no update or delete path, and the service role has no
// UPDATE or DELETE grant on it either. §16's "do not rewrite history when
// state changes" is therefore not a discipline: it is the only thing the
// database will let this file do.

import { supabase } from "../shared/db.js";
import { OPEN_INCIDENT_STATES } from "./incidentContract.js";

const INCIDENT_COLUMNS =
  "id, correlation_key, title, summary, state, severity, severity_basis, origin, primary_system_id,"
  + " affected_systems, anomaly_ids, assigned_tier, declared_at, detected_at, contained_at,"
  + " recovering_since, monitoring_until, resolved_at, closed_at, closed_by_account_id, closure_note,"
  + " open_run_acceptance, declared_by_account_id, correlation_id, created_at, updated_at";

const EVENT_COLUMNS =
  "id, incident_id, event_type, actor_kind, actor_ref, actor_tier, summary, detail, evidence_refs, correlation_id, occurred_at";

function unwrap({ data, error }, code) {
  if (error) {
    throw Object.assign(new Error(error.message || code), { code, status: 503 });
  }
  return data;
}

export function createIncidentModel({ db = supabase } = {}) {
  async function createIncident(row) {
    return unwrap(await db.from("platform_incidents").insert(row).select(INCIDENT_COLUMNS).single(),
      "incident_create_failed");
  }

  async function getIncident(id) {
    return unwrap(await db.from("platform_incidents").select(INCIDENT_COLUMNS).eq("id", id).maybeSingle(),
      "incident_read_failed") || null;
  }

  /**
   * The open incident for a correlation key, if any.
   *
   * Filtered on the open states rather than on `NOT resolved/closed` so the
   * query and `OPEN_INCIDENT_STATES` cannot drift: adding a state to the
   * contract without adding it here would silently make that state invisible
   * to deduplication, and a duplicate incident is exactly what §18 forbids.
   */
  async function findOpenByCorrelationKey(correlationKey) {
    return unwrap(await db.from("platform_incidents").select(INCIDENT_COLUMNS)
      .eq("correlation_key", correlationKey)
      .in("state", [...OPEN_INCIDENT_STATES])
      .maybeSingle(), "incident_correlation_read_failed") || null;
  }

  async function updateIncident(id, patch) {
    return unwrap(await db.from("platform_incidents")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", id).select(INCIDENT_COLUMNS).single(), "incident_update_failed");
  }

  /**
   * Move an incident's state, guarded on the state it was read in.
   *
   * The `.eq("state", expectedState)` is the concurrency guard: two callers
   * racing to move one incident produce one winner and one null, rather than
   * two timeline entries claiming different transitions from the same origin.
   */
  async function transitionIncident(id, { expectedState, patch }) {
    return unwrap(await db.from("platform_incidents")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", id).eq("state", expectedState)
      .select(INCIDENT_COLUMNS).maybeSingle(), "incident_transition_failed");
  }

  async function listIncidents({ state = null, open = null, severity = null, systemId = null, limit = 100 } = {}) {
    let query = db.from("platform_incidents").select(INCIDENT_COLUMNS)
      .order("declared_at", { ascending: false })
      .limit(Math.max(1, Math.min(500, Number.parseInt(limit, 10) || 100)));
    if (state) query = query.eq("state", state);
    if (open === true) query = query.in("state", [...OPEN_INCIDENT_STATES]);
    if (open === false) query = query.in("state", ["resolved", "closed"]);
    if (severity) query = query.eq("severity", severity);
    if (systemId) query = query.eq("primary_system_id", systemId);
    return unwrap(await query, "incident_list_failed") || [];
  }

  async function appendEvent(row) {
    return unwrap(await db.from("platform_incident_events").insert(row).select(EVENT_COLUMNS).single(),
      "incident_event_write_failed");
  }

  async function listEvents(incidentId, { limit = 500 } = {}) {
    return unwrap(await db.from("platform_incident_events").select(EVENT_COLUMNS)
      .eq("incident_id", incidentId)
      .order("occurred_at", { ascending: true }).order("id", { ascending: true })
      .limit(Math.max(1, Math.min(1000, Number.parseInt(limit, 10) || 500))),
    "incident_events_read_failed") || [];
  }

  /** Runs attributed to this incident. §84 reads these before allowing resolution. */
  async function listIncidentRuns(incidentId) {
    return unwrap(await db.from("privileged_ops_runs")
      .select("id, operation_id, command_key, scope_ref, actor_kind, actor_tier, automation_policy_id, lifecycle_state, effect_state, started_at, completed_at, verification, reconciliation, correlation_id")
      .eq("incident_id", incidentId)
      .order("started_at", { ascending: true }), "incident_runs_read_failed") || [];
  }

  async function counts() {
    const [open, resolved, closed, bySeverity] = await Promise.all([
      db.from("platform_incidents").select("id", { count: "exact", head: true }).in("state", [...OPEN_INCIDENT_STATES]),
      db.from("platform_incidents").select("id", { count: "exact", head: true }).eq("state", "resolved"),
      db.from("platform_incidents").select("id", { count: "exact", head: true }).eq("state", "closed"),
      db.from("platform_incidents").select("severity").in("state", [...OPEN_INCIDENT_STATES]),
    ]);
    const severity = { low: 0, moderate: 0, high: 0, critical: 0 };
    for (const row of bySeverity.data || []) severity[row.severity] = (severity[row.severity] || 0) + 1;
    return { open: open.count ?? 0, resolved: resolved.count ?? 0, closed: closed.count ?? 0, openBySeverity: severity };
  }

  return Object.freeze({
    createIncident, getIncident, findOpenByCorrelationKey, updateIncident, transitionIncident,
    listIncidents, appendEvent, listEvents, listIncidentRuns, counts,
  });
}

export const incidentModel = createIncidentModel();
