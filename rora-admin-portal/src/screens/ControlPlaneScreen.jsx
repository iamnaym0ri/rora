import { useEffect, useMemo, useState } from "react";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";

// PHASE 2, §32 — a BOUNDED frontend surface.
//
// This is not the Admin redesign, and it deliberately performs no operation. It
// exists to prove three contracts are real by rendering them from the server's
// own answer rather than from anything hardcoded here:
//
//   1. AVAILABILITY IS NOT A BOOLEAN. Each operation renders its state AND the
//      machine-readable reason behind it, so "unavailable" and "not built" and
//      "you may not" are visibly three different things.
//   2. RISK IS A PROPERTY OF THE OPERATION, and what it costs — intent, typed
//      acknowledgement, reason, verification — is derived from the risk policy
//      the server sent, not from a table in this file.
//   3. THE MOAT IS RENDERED, not asserted. The Verse boundary panel shows the
//      server's actual authority decision for an owner-internal scope, taken
//      with this operator's real session.
//
// Nothing here is an authority source. Every decision shown was computed
// server-side; the browser is displaying it.

const RISK_TONE = {
  read_only: "neutral",
  sensitive_read: "accent",
  routine_mutation: "accent",
  moderated_subject_mutation: "warning",
  sensitive_mutation: "warning",
  high_blast: "warning",
  security_critical: "danger",
};

const AVAILABILITY_TONE = {
  available: "accent",
  degraded: "warning",
  stale: "warning",
  unavailable: "danger",
  dependency_unavailable: "danger",
  unauthorized: "warning",
  not_implemented: "neutral",
  unsupported: "neutral",
  unknown: "danger",
};

function label(token) {
  return String(token || "—").replaceAll("_", " ");
}

function Availability({ availability }) {
  if (!availability) return <StatusBadge tone="neutral">UNKNOWN</StatusBadge>;
  return (
    <span className="control-plane-availability">
      {/* R1 / F-22 + R2 — the explanation is attached only where it explains
          something. `available` carries the same generic sentence for every
          operation, so surfacing it as a control on all 44 rows added 44 tab
          stops and told nobody anything. A non-available answer is exactly
          where the server's sentence matters. */}
      <StatusBadge
        tone={AVAILABILITY_TONE[availability.state] || "neutral"}
        explanation={availability.state === "available" ? "" : availability.text || ""}
      >
        {label(availability.state).toUpperCase()}
      </StatusBadge>
      <code className="control-plane-reason">{availability.reason}</code>
    </span>
  );
}

function Requirements({ risk, riskPolicy }) {
  const policy = riskPolicy?.[risk];
  if (!policy) return <span>—</span>;
  const parts = [];
  if (policy.requiresExecutionIntent) parts.push("bound intent");
  if (policy.requiresTypedAck) parts.push("typed ack");
  if (policy.requiresReason) parts.push("reason");
  if (policy.requiresDurableRun) parts.push("durable run");
  if (policy.verification === "required") parts.push("verification");
  if (policy.previewBinding === "required") parts.push("preview");
  return <span>{parts.length ? parts.join(" · ") : "none"}</span>;
}

export default function ControlPlaneScreen() {
  const [overview, setOverview] = useState(null);
  const [systems, setSystems] = useState([]);
  const [operations, setOperations] = useState([]);
  const [riskPolicy, setRiskPolicy] = useState(null);
  const [contracts, setContracts] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [overviewPayload, systemsPayload, operationsPayload, contractsPayload] = await Promise.all([
        api.get("/control-plane/overview"),
        api.get("/control-plane/systems"),
        api.get("/control-plane/operations"),
        api.get("/control-plane/contracts"),
      ]);
      setOverview(overviewPayload);
      setSystems(systemsPayload?.systems || []);
      setOperations(operationsPayload?.operations || []);
      setRiskPolicy(operationsPayload?.riskPolicy || null);
      setContracts(contractsPayload || null);
    } catch (err) {
      setError(err?.message || "Control-plane registry load failed.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const systemsByDomain = useMemo(() => {
    const grouped = new Map();
    for (const system of systems) {
      if (!grouped.has(system.domain)) grouped.set(system.domain, []);
      grouped.get(system.domain).push(system);
    }
    return [...grouped.entries()];
  }, [systems]);

  const moat = contracts?.verseBoundary?.platformTiersReaching || null;

  return (
    <section className="screen-panel screen-panel--system">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Admin + root</p>
          <h1>Control Plane</h1>
        </div>
        <button type="button" className="button button--ghost" onClick={load} disabled={loading}>
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      {loading && !overview ? <div className="empty-state">Loading registry…</div> : null}

      {overview ? (
        <div className="emergency-stack">
          {/* ── The moat, shown as a live server decision ─────────────── */}
          {moat ? (
            <div className="emergency-panel">
              <h2>Verse sovereignty</h2>
              <p className="screen-note">{contracts.verseBoundary.rule}</p>
              <div className="detail-meta-grid">
                <div>
                  <span className="detail-meta-grid__label">Your authority over an owner-internal scope</span>
                  <span>
                    <StatusBadge tone={moat.allowed ? "danger" : "accent"}>
                      {moat.allowed ? "REACHES — MOAT BREACH" : "DOES NOT REACH"}
                    </StatusBadge>
                  </span>
                </div>
                <div>
                  <span className="detail-meta-grid__label">Reason</span>
                  <span><code className="control-plane-reason">{moat.reason}</code></span>
                </div>
              </div>
            </div>
          ) : null}

          {/* ── Counts ────────────────────────────────────────────────── */}
          <div className="emergency-panel">
            <h2>Registry</h2>
            <div className="detail-meta-grid">
              <div><span className="detail-meta-grid__label">Systems</span><span>{overview.counts.systems}</span></div>
              <div><span className="detail-meta-grid__label">Capabilities</span><span>{overview.counts.capabilities}</span></div>
              <div><span className="detail-meta-grid__label">Operations</span><span>{overview.counts.operations}</span></div>
              <div>
                <span className="detail-meta-grid__label">Run by the engine</span>
                <span>{overview.counts.engineMigratedOperations} of {overview.counts.operations}</span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Observation sources</span>
                <span>
                  {overview.counts.implementedObservationSources} implemented,
                  {" "}{overview.counts.observationSources - overview.counts.implementedObservationSources} declared for Phase 3
                </span>
              </div>
            </div>
          </div>

          {/* ── Operations, with availability and what each costs ─────── */}
          <div className="emergency-panel">
            <h2>Operations</h2>
            <p className="screen-note">
              Availability is computed on the server for your session. A reason token accompanies every
              answer so “unavailable”, “not built” and “not permitted” stay distinguishable.
            </p>
            <div className="control-plane-table" role="table">
              <div className="control-plane-table__head" role="row">
                <span role="columnheader">Operation</span>
                <span role="columnheader">Risk</span>
                <span role="columnheader">Requires</span>
                <span role="columnheader">Availability</span>
              </div>
              {operations.map((operation) => (
                <div className="control-plane-table__row" role="row" key={operation.operationId}>
                  <span role="cell">
                    <strong>{operation.displayName}</strong>
                    <code className="control-plane-reason">{operation.operationId}</code>
                  </span>
                  <span role="cell">
                    <StatusBadge tone={RISK_TONE[operation.risk] || "neutral"}>{label(operation.risk).toUpperCase()}</StatusBadge>
                  </span>
                  <span role="cell"><Requirements risk={operation.risk} riskPolicy={riskPolicy} /></span>
                  <span role="cell"><Availability availability={operation.availability} /></span>
                </div>
              ))}
            </div>
          </div>

          {/* ── The migration path, as data ───────────────────────────── */}
          {overview.migrationBacklog?.length ? (
            <div className="emergency-panel">
              <h2>Not yet run by the engine</h2>
              <p className="screen-note">
                These operations are registered so the catalog is complete, and are still served by their
                Phase 1 routes. Each says why it was left behind.
              </p>
              <ul className="control-plane-list">
                {overview.migrationBacklog.map((entry) => (
                  <li key={entry.operationId}>
                    <code className="control-plane-reason">{entry.operationId}</code>
                    <span> — {entry.httpPath || "no route"} — {entry.note}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {/* ── Systems and dependencies ──────────────────────────────── */}
          <div className="emergency-panel">
            <h2>Systems</h2>
            {systemsByDomain.map(([domain, entries]) => (
              <div key={domain} className="control-plane-domain">
                <h3>{label(domain)}</h3>
                <div className="control-plane-table" role="table">
                  <div className="control-plane-table__head" role="row">
                    <span role="columnheader">System</span>
                    <span role="columnheader">Authority</span>
                    <span role="columnheader">Control</span>
                    <span role="columnheader">Depends on</span>
                  </div>
                  {entries.map((system) => (
                    <div className="control-plane-table__row" role="row" key={system.systemId}>
                      <span role="cell">
                        <strong>{system.displayName}</strong>
                        <code className="control-plane-reason">{system.systemId}</code>
                      </span>
                      <span role="cell">
                        <StatusBadge tone={system.authorityBoundary === "verse_owner" ? "warning" : "neutral"}>
                          {label(system.authorityBoundary).toUpperCase()}
                        </StatusBadge>
                      </span>
                      <span role="cell">{label(system.controllability)}</span>
                      <span role="cell">
                        {system.dependsOn.length ? system.dependsOn.join(", ") : "—"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* ── Phase 3 contracts ─────────────────────────────────────── */}
          {contracts ? (
            <div className="emergency-panel">
              <h2>Phase 3 contracts</h2>
              <div className="detail-meta-grid">
                <div>
                  <span className="detail-meta-grid__label">Observer identity</span>
                  <span><code className="control-plane-reason">{contracts.observer.identity.actorId}</code></span>
                </div>
                <div>
                  <span className="detail-meta-grid__label">Observer may execute</span>
                  <span>
                    <StatusBadge tone={contracts.observer.mayExecuteOperations ? "danger" : "accent"}>
                      {contracts.observer.mayExecuteOperations ? "YES" : "NO"}
                    </StatusBadge>
                  </span>
                </div>
                <div>
                  <span className="detail-meta-grid__label">Observer verbs</span>
                  <span>{contracts.observer.verbs.join(" · ")}</span>
                </div>
                <div>
                  <span className="detail-meta-grid__label">Intelligence tiers</span>
                  <span>
                    {contracts.intelligence.configuration.map((tier) => (
                      <StatusBadge key={tier.tier} tone={tier.configured ? "accent" : "neutral"}>
                        {tier.tier.toUpperCase()} {tier.configured ? "SET" : "UNSET"}
                      </StatusBadge>
                    ))}
                  </span>
                </div>
                <div style={{ gridColumn: "1 / -1" }}>
                  <span className="detail-meta-grid__label">Recommendation rule</span>
                  <span>{contracts.recommendation.rule}</span>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
