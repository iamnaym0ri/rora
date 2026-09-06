import { useCallback, useEffect, useMemo, useState } from "react";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import PortalTime from "../components/PortalTime.jsx";

// PHASE 5, §75 + §76 — the incident surface.
//
// §76 lists the six questions an operator arrives with, and the server answers
// all six in the payload rather than leaving this file to infer them:
//
//     what is broken · when did it begin · who detected it
//     did automation act · did a human act · what still needs attention
//
// So the detail view renders `incident.answers` verbatim at the top. That is
// deliberate and slightly unusual: computing them here would put the definition
// of "did automation act" in a React component, where nothing tests it, and
// where it would drift from the run ledger that actually knows.
//
// ─── AND WHY THE TIMELINE IS NOT SORTED HERE ────────────────────────────────
//
// It arrives ordered by `(occurred_at, id)` and is rendered in that order. A
// client-side re-sort would silently reorder two events written in the same
// millisecond — which, for an automated action followed immediately by its
// verification, is exactly the pair an operator most needs in the right order.

const STATE_TONE = {
  declared: "warning",
  investigating: "warning",
  contained: "accent",
  recovering: "accent",
  monitoring: "accent",
  resolved: "neutral",
  closed: "neutral",
};

const SEVERITY_TONE = { low: "neutral", moderate: "accent", high: "warning", critical: "danger" };

const ACTOR_LABEL = {
  privileged_account: "Operator",
  automation: "Automation",
  observer: "Observer",
  system: "System",
};

// F-10 — this row had FIVE cells in the shared table's FOUR-column track list,
// so the timestamp wrapped onto a phantom second row and the routed-tier column
// had no header to explain what "root" / "unrouted" meant. index.css already
// carries `--cols5` for exactly this; the cells are `<span>` rather than `<div>`
// so the row's own layout rule (a flex column with a gap and word-break)
// applies — that rule is `> span` only, which is why the title used to run
// straight into the system id: "EMBED WORKER LEASE NOT RELEASEDmoderation.queue".
function IncidentRow({ incident, onOpen }) {
  return (
    <div className="control-plane-table__row" role="row">
      <span role="cell">
        <button type="button" className="button button--link control-plane-table__title" onClick={() => onOpen(incident.id)}>
          {incident.title}
        </button>
        <code className="control-plane-reason">{incident.primary_system_id} · {incident.origin.replaceAll("_", " ")}</code>
      </span>
      <span role="cell"><StatusBadge tone={SEVERITY_TONE[incident.severity] || "neutral"}>{incident.severity}</StatusBadge></span>
      <span role="cell">
        <StatusBadge tone={STATE_TONE[incident.state] || "neutral"}>{incident.state}</StatusBadge>
        {incident.severity_basis === "human_override"
          ? <code className="control-plane-reason">severity set by a person</code>
          : null}
      </span>
      <span role="cell">
        <code className="control-plane-reason">{incident.assigned_tier || "unrouted"}</code>
      </span>
      <span role="cell"><PortalTime value={incident.declared_at} /></span>
    </div>
  );
}

function Timeline({ events }) {
  if (!events.length) return <div className="empty-state">No timeline entries.</div>;
  return (
    <ol className="control-plane-timeline">
      {events.map((event) => (
        <li key={event.id} className="control-plane-timeline__entry">
          <div className="control-plane-timeline__head">
            <StatusBadge tone={event.actor_kind === "automation" ? "accent" : "neutral"} outlined>
              {ACTOR_LABEL[event.actor_kind] || event.actor_kind}
            </StatusBadge>
            <code className="control-plane-reason">{event.event_type.replaceAll("_", " ")}</code>
            <span className="control-plane-timeline__at"><PortalTime value={event.occurred_at} /></span>
          </div>
          <p>{event.summary}</p>
          {event.evidence_refs?.length
            ? <code className="control-plane-reason">{event.evidence_refs.join(" · ")}</code>
            : null}
        </li>
      ))}
    </ol>
  );
}

function IncidentDetail({ incidentId, onClose }) {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setDetail(await api.get(`/control-plane/incidents/${incidentId}`));
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }, [incidentId]);

  useEffect(() => { load(); }, [load]);

  if (error && !detail) return <div className="inline-error" role="alert">{error}</div>;
  if (!detail) return <div className="empty-state">Loading incident…</div>;

  const { incident, timeline, runs, openRuns, answers } = detail;

  return (
    <div className="emergency-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Incident {incident.id.slice(0, 8)}</p>
          <h2>{incident.title}</h2>
        </div>
        <button type="button" className="button button--ghost" onClick={onClose}>Close</button>
      </div>

      <div className="detail-meta-grid">
        <div><span className="detail-meta-grid__label">State</span>
          <StatusBadge tone={STATE_TONE[incident.state]}>{incident.state}</StatusBadge></div>
        <div><span className="detail-meta-grid__label">Severity</span>
          <StatusBadge tone={SEVERITY_TONE[incident.severity]}>{incident.severity}</StatusBadge></div>
        <div><span className="detail-meta-grid__label">Routed to</span><span>{incident.assigned_tier || "—"}</span></div>
        <div><span className="detail-meta-grid__label">Severity basis</span><span>{incident.severity_basis}</span></div>
      </div>
      <p className="screen-note">{incident.stateText}</p>

      <h3>What an operator needs to know</h3>
      <div className="detail-meta-grid">
        <div><span className="detail-meta-grid__label">What is broken</span><span>{answers.whatIsBroken}</span></div>
        <div><span className="detail-meta-grid__label">When it began</span>
          <span><PortalTime value={answers.whenDidItBegin} /></span></div>
        <div><span className="detail-meta-grid__label">Who detected it</span>
          <span>{answers.whoDetectedIt.replaceAll("_", " ")}</span></div>
        <div><span className="detail-meta-grid__label">Automation acted</span>
          <span>{answers.didAutomationAct ? "yes" : "no"}</span></div>
        <div><span className="detail-meta-grid__label">A person acted</span>
          <span>{answers.didAHumanAct ? "yes" : "no"}</span></div>
        <div><span className="detail-meta-grid__label">Still needs attention</span>
          <span>{answers.whatStillNeedsAttention || "nothing outstanding"}</span></div>
      </div>

      {openRuns.length ? (
        <div className="inline-hint inline-hint--warning">
          {openRuns.length} operation run{openRuns.length === 1 ? "" : "s"} attached to this incident
          {openRuns.length === 1 ? " has" : " have"} an unresolved effect. This incident cannot be resolved
          until they are reconciled, or until a person explicitly accepts the remaining uncertainty.
        </div>
      ) : null}

      <h3>Runs performed under this incident</h3>
      {runs.length ? (
        <div className="control-plane-table control-plane-table--cols4" role="table">
          <div className="control-plane-table__head" role="row">
            <span role="columnheader">Operation</span>
            <span role="columnheader">Performed by</span>
            <span role="columnheader">Lifecycle × effect</span>
            <span role="columnheader">Started</span>
          </div>
          {runs.map((run) => (
            <div className="control-plane-table__row" role="row" key={run.id}>
              <span role="cell"><code className="control-plane-reason">{run.operation_id || run.command_key}</code></span>
              <span role="cell">
                <StatusBadge tone={run.actor_kind === "automation" ? "accent" : "neutral"} outlined>
                  {ACTOR_LABEL[run.actor_kind] || run.actor_kind}
                </StatusBadge>
                {run.automation_policy_id
                  ? <code className="control-plane-reason">policy #{run.automation_policy_id}</code>
                  : null}
              </span>
              <span role="cell"><code className="control-plane-reason">{run.lifecycle_state} · {run.effect_state}</code></span>
              <span role="cell"><PortalTime value={run.started_at} /></span>
            </div>
          ))}
        </div>
      ) : <div className="empty-state">No operation has been performed under this incident.</div>}

      <h3>Timeline</h3>
      <Timeline events={timeline} />
    </div>
  );
}

export default function IncidentsScreen() {
  const [payload, setPayload] = useState(null);
  const [error, setError] = useState("");
  const [openOnly, setOpenOnly] = useState(true);
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    try {
      setPayload(await api.get(`/control-plane/incidents?open=${openOnly ? "true" : "false"}`));
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }, [openOnly]);

  useEffect(() => { load(); }, [load]);

  const counts = payload?.counts;
  const incidents = useMemo(() => payload?.incidents || [], [payload]);

  return (
    <section className="screen-panel screen-panel--system">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Control plane</p>
          <h1>Incidents</h1>
        </div>
        <button type="button" className="button button--secondary" onClick={load}>Refresh</button>
      </div>

      <p className="screen-note">
        An incident is a platform failure with a lifecycle, an owner and a timeline. An anomaly is an observation.
        Confirmed anomalies that persist become incidents; most anomalies never do.
      </p>

      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      {counts ? (
        <div className="detail-meta-grid">
          <div><span className="detail-meta-grid__label">Open</span><span>{counts.open}</span></div>
          <div><span className="detail-meta-grid__label">Resolved</span><span>{counts.resolved}</span></div>
          <div><span className="detail-meta-grid__label">Closed</span><span>{counts.closed}</span></div>
          <div><span className="detail-meta-grid__label">Open critical</span>
            <span>{counts.openBySeverity?.critical ?? 0}</span></div>
        </div>
      ) : null}

      <div className="toolbar toolbar--compact">
        <label className="checkbox-field checkbox-field--inline">
          <input type="checkbox" checked={openOnly} onChange={(event) => setOpenOnly(event.target.checked)} />
          <span>Open incidents only</span>
        </label>
      </div>

      {selected
        ? <IncidentDetail incidentId={selected} onClose={() => { setSelected(null); load(); }} />
        : (
          <div className="control-plane-table control-plane-table--cols5" role="table">
            <div className="control-plane-table__head" role="row">
              <span role="columnheader">Incident</span>
              <span role="columnheader">Severity</span>
              <span role="columnheader">State</span>
              <span role="columnheader">Routed to</span>
              <span role="columnheader">Declared</span>
            </div>
            {incidents.length
              ? incidents.map((incident) => (
                <IncidentRow key={incident.id} incident={incident} onOpen={setSelected} />
              ))
              : <div className="empty-state">No incidents{openOnly ? " are open" : " have been recorded"}.</div>}
          </div>
        )}
    </section>
  );
}
