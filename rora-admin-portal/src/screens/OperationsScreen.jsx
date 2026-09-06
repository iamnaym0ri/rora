import { useCallback, useEffect, useMemo, useState } from "react";
import StatusBadge from "../components/StatusBadge.jsx";
import { api, errorPayload } from "../lib/api.js";

// PHASE 4, §49 + §35 + §36 + §37 — the human operations surface.
//
// Four things this screen exists to make true, and each one is a rule the
// server enforces and the browser only renders:
//
//   §36  RISK-CONSISTENT UX. The confirmation an operator faces is derived
//        from the server's risk policy, not from a table in this file. A
//        read_only operation runs on one click; a security_critical one is not
//        runnable here at all and says which route serves it.
//
//   §49  DISTINGUISH THE FOUR KINDS OF NO. `unauthorized`, `unsupported`,
//        `not_implemented` and `dependency_unavailable` render differently and
//        always carry the server's reason token. An operation the operator
//        cannot legitimately perform is never shown as actionable.
//
//   §37  SHOW THE REAL OUTCOME. The result panel renders the two-axis run
//        state — `completed`, `failed_after_effect`, `reconciliation_required`
//        — and never collapses them into success/error. That collapse is
//        precisely what the effect axis exists to prevent.
//
//   §38  RECONCILIATION IS WORK, NOT A DISMISS BUTTON. The open-runs list
//        offers six outcomes, three of which leave the run open, and the
//        default is "still unknown".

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

const LIFECYCLE_TONE = {
  completed: "accent",
  reconciled: "accent",
  executed: "accent",
  started: "neutral",
  cancelled: "neutral",
  failed_before_effect: "warning",
  failed_after_effect: "danger",
  verification_failed: "danger",
  reconciliation_required: "danger",
};

const label = (token) => String(token || "—").replaceAll("_", " ");

/**
 * Which operations this screen will actually run.
 *
 * Deliberately narrow and derived from the SERVER's `genericInvocation`, not
 * from risk alone: the registry refuses generic invocation above a routine
 * mutation, and the browser must not offer a button the server will refuse.
 */
function runnableHere(operation) {
  return operation.genericInvocation === "allowed"
    && operation.migrationStatus === "engine"
    && operation.availability?.state === "available";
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
      {availability.detail?.servedBy ? (
        <code className="control-plane-reason">served by {availability.detail.servedBy}</code>
      ) : null}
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

/** §37 — the two-axis outcome, never reduced to success/error. */
function RunOutcome({ outcome }) {
  if (!outcome) return null;
  const state = outcome.state || {};
  return (
    <div className="ops-outcome">
      <div className="detail-meta-grid">
        <div>
          <span className="detail-meta-grid__label">Lifecycle</span>
          <span>
            <StatusBadge tone={LIFECYCLE_TONE[state.lifecycleState] || "neutral"}>
              {label(state.lifecycleState).toUpperCase()}
            </StatusBadge>
          </span>
        </div>
        <div>
          <span className="detail-meta-grid__label">Effect</span>
          <span><StatusBadge tone={state.effectState === "effect_possible" ? "warning" : "neutral"}>
            {label(state.effectState).toUpperCase()}
          </StatusBadge></span>
        </div>
        <div style={{ gridColumn: "1 / -1" }}>
          <span className="detail-meta-grid__label">What that means</span>
          <span>{state.lifecycleText} {state.effectText}</span>
        </div>
        {outcome.verification ? (
          <div style={{ gridColumn: "1 / -1" }}>
            <span className="detail-meta-grid__label">Verification</span>
            <span>
              <StatusBadge tone={outcome.verification.outcome === "verified" ? "accent" : "warning"}>
                {outcome.verification.outcome.toUpperCase()}
              </StatusBadge>{" "}
              <code className="control-plane-reason">{JSON.stringify(outcome.verification.evidence)}</code>
            </span>
          </div>
        ) : null}
        <div style={{ gridColumn: "1 / -1" }}>
          <span className="detail-meta-grid__label">Correlation</span>
          <span><code className="control-plane-reason">{outcome.evidence?.correlationId}</code></span>
        </div>
      </div>
      <details><summary>Result</summary><pre className="mono">{JSON.stringify(outcome.result, null, 2)}</pre></details>
    </div>
  );
}

function OperationRunner({ operation, riskPolicy, onDone }) {
  const [paramsText, setParamsText] = useState("{}");
  const [reason, setReason] = useState("");
  const [preview, setPreview] = useState(null);
  const [outcome, setOutcome] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // A 409 that carries no run is a different fact from a 409 that does: the
  // first means the request was refused, the second means something may have
  // happened. They must not read the same.
  const [conflictWithoutRun, setConflictWithoutRun] = useState(false);
  const policy = riskPolicy?.[operation.risk] || {};

  function parsedParams() {
    try { return JSON.parse(paramsText || "{}"); } catch { throw new Error("Parameters must be valid JSON."); }
  }

  async function run(action) {
    setBusy(true); setError(""); setConflictWithoutRun(false); if (action === "preview") setOutcome(null);
    try {
      const body = { params: parsedParams(), reason: reason || undefined };
      if (action === "preview") {
        setPreview(await api.post(`/control-plane/operations/${operation.operationId}/preview`, body));
      } else {
        const result = await api.post(`/control-plane/operations/${operation.operationId}/execute`, body);
        setOutcome(result);
        onDone?.();
      }
    } catch (err) {
      // A 409 carries a real outcome, not a failure: the run may have landed
      // open. Render it rather than showing only the message.
      //
      // F-11 — this read `err.body`, a property ApiError has never had, so the
      // outcome was silently discarded on every conflict and the operator saw
      // only a message. `errorPayload()` reads the real contract.
      const payload = errorPayload(err);
      if (payload?.state) setOutcome(payload);
      setConflictWithoutRun(err?.status === 409 && !payload?.state);
      setError(err?.message || "Operation failed.");
    } finally { setBusy(false); }
  }

  return (
    <div className="ops-runner">
      <div className="ops-runner__field">
        <label htmlFor={`params-${operation.operationId}`}>Parameters (JSON)</label>
        <textarea
          id={`params-${operation.operationId}`}
          className="mono" rows={3} value={paramsText}
          onChange={(e) => setParamsText(e.target.value)}
        />
      </div>
      {policy.requiresReason ? (
        <div className="ops-runner__field">
          <label htmlFor={`reason-${operation.operationId}`}>
            {operation.risk === "sensitive_read" ? "Purpose (recorded before anything is read)" : "Reason"}
          </label>
          <input
            id={`reason-${operation.operationId}`} type="text" value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Why this is being done"
          />
        </div>
      ) : null}
      <div className="ops-runner__actions">
        {operation.previewSupported ? (
          <button type="button" className="button button--ghost" disabled={busy} onClick={() => run("preview")}>
            Preview
          </button>
        ) : null}
        <button
          type="button"
          className={`button ${operation.risk === "read_only" ? "button--accent" : "button--danger"}`}
          disabled={busy || (policy.requiresReason && !reason.trim())}
          onClick={() => run("execute")}
        >
          {busy ? "Working…" : operation.risk === "read_only" ? "Run" : "Execute"}
        </button>
      </div>
      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      {conflictWithoutRun ? (
        <div className="inline-hint">
          The server refused this as a conflict and recorded <strong>no run</strong>. Nothing was started, so there is
          nothing to reconcile — re-read the current state and try again.
        </div>
      ) : null}
      {preview ? (
        <details open><summary>Preview</summary><pre className="mono">{JSON.stringify(preview, null, 2)}</pre></details>
      ) : null}
      <RunOutcome outcome={outcome} />
    </div>
  );
}

/** §38/§39 — the reconciliation workflow. */
function ReconcilePanel({ run, onDone }) {
  const [detail, setDetail] = useState(null);
  const [outcome, setOutcome] = useState("still_unknown");
  const [finding, setFinding] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [conflictWithoutRun, setConflictWithoutRun] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api.get(`/control-plane/runs/${run.id}`)
      .then((payload) => { if (!cancelled) setDetail(payload); })
      .catch((err) => { if (!cancelled) setError(err?.message || "Could not load this run."); });
    return () => { cancelled = true; };
  }, [run.id]);

  const chosen = detail?.outcomes?.find((entry) => entry.outcome === outcome);

  async function submit() {
    setBusy(true); setError(""); setConflictWithoutRun(false);
    try {
      setResult(await api.post(`/control-plane/runs/${run.id}/reconcile`, { outcome, finding }));
      onDone?.();
    } catch (err) {
      // Same contract as the runner above (F-11).
      const payload = errorPayload(err);
      if (payload?.state) setResult(payload);
      setConflictWithoutRun(err?.status === 409 && !payload?.state);
      setError(err?.message || "Reconciliation failed.");
    } finally { setBusy(false); }
  }

  return (
    <div className="ops-runner">
      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      {conflictWithoutRun ? (
        <div className="inline-hint">
          Conflict with <strong>no run recorded</strong>. This reconciliation was refused rather than partially
          applied; the run below is unchanged.
        </div>
      ) : null}
      {detail?.run ? (
        <div className="detail-meta-grid">
          <div><span className="detail-meta-grid__label">Operation</span><span>{detail.run.operationId || detail.run.commandKey}</span></div>
          <div><span className="detail-meta-grid__label">Scope</span><span><code className="control-plane-reason">{detail.run.scopeRef || "—"}</code></span></div>
          <div><span className="detail-meta-grid__label">By</span><span>{detail.run.actorTier}</span></div>
          <div><span className="detail-meta-grid__label">Started</span><span>{detail.run.startedAt}</span></div>
          <div style={{ gridColumn: "1 / -1" }}>
            <span className="detail-meta-grid__label">Known evidence</span>
            <span><code className="control-plane-reason">{JSON.stringify(detail.run.error || detail.run.verification || detail.run.summary || null)}</code></span>
          </div>
        </div>
      ) : null}

      <div className="ops-runner__field">
        <label htmlFor={`outcome-${run.id}`}>What did you establish?</label>
        <select id={`outcome-${run.id}`} value={outcome} onChange={(e) => setOutcome(e.target.value)}>
          {(detail?.outcomes || []).map((entry) => (
            <option key={entry.outcome} value={entry.outcome}>
              {label(entry.outcome)}{entry.terminal ? "" : " — leaves the run open"}
            </option>
          ))}
        </select>
      </div>
      {chosen ? <p className="screen-note">{chosen.text}</p> : null}
      <div className="ops-runner__field">
        <label htmlFor={`finding-${run.id}`}>What did you check, and what did it show?</label>
        <textarea id={`finding-${run.id}`} rows={3} value={finding} onChange={(e) => setFinding(e.target.value)} />
      </div>
      <div className="ops-runner__actions">
        <button
          type="button" className="button button--danger" disabled={busy || finding.trim().length < (chosen?.findingMinimumLength || 20)}
          onClick={submit}
        >
          {busy ? "Recording…" : "Record reconciliation"}
        </button>
      </div>
      <RunOutcome outcome={result} />
    </div>
  );
}

export default function OperationsScreen() {
  const [operations, setOperations] = useState([]);
  const [riskPolicy, setRiskPolicy] = useState(null);
  const [runs, setRuns] = useState({ recent: [], open: [] });
  const [coverage, setCoverage] = useState([]);
  const [expanded, setExpanded] = useState(null);
  const [reconciling, setReconciling] = useState(null);
  const [riskFilter, setRiskFilter] = useState("");
  const [systemFilter, setSystemFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [ops, runPayload, coveragePayload] = await Promise.all([
        api.get("/control-plane/operations"),
        api.get("/control-plane/runs"),
        api.get("/control-plane/coverage"),
      ]);
      setOperations(ops?.operations || []);
      setRiskPolicy(ops?.riskPolicy || null);
      setRuns({ recent: runPayload?.recent || [], open: runPayload?.open || [] });
      setCoverage(coveragePayload?.systems || []);
    } catch (err) {
      setError(err?.message || "Operations could not be loaded.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const systems = useMemo(
    () => [...new Set(operations.map((op) => op.system))].sort(),
    [operations],
  );
  const visible = useMemo(() => operations.filter(
    (op) => (!riskFilter || op.risk === riskFilter) && (!systemFilter || op.system === systemFilter),
  ), [operations, riskFilter, systemFilter]);

  return (
    <section className="screen-panel screen-panel--system">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Admin + root</p>
          <h1>Operations</h1>
        </div>
        <button type="button" className="button button--ghost" onClick={load} disabled={loading}>
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      {loading && !operations.length ? <div className="empty-state">Loading operations…</div> : null}

      {operations.length ? (
        <div className="emergency-stack">
          {/* ── Open runs first: they are work, not history ─────────────── */}
          <div className="emergency-panel">
            <h2>Runs needing an operator ({runs.open.length})</h2>
            <p className="screen-note">
              These runs may have changed something and nobody established what. Reconcile one only when evidence
              settles it — <strong>still unknown is a legitimate answer</strong> and leaves the run open.
            </p>
            {runs.open.length === 0 ? <div className="empty-state">Nothing is open.</div> : (
              <div className="control-plane-list">
                {runs.open.map((run) => (
                  <div key={run.id} className="ops-open-run">
                    <div>
                      <StatusBadge tone={LIFECYCLE_TONE[run.lifecycle_state] || "danger"}>
                        {label(run.lifecycle_state).toUpperCase()}
                      </StatusBadge>{" "}
                      <strong>{run.operation_id || run.command_key}</strong>{" "}
                      <code className="control-plane-reason">
                        run {run.id} · {run.effect_state} · {run.started_at}
                      </code>
                    </div>
                    <button
                      type="button" className="button button--ghost"
                      onClick={() => setReconciling(reconciling === run.id ? null : run.id)}
                    >
                      {reconciling === run.id ? "Close" : "Reconcile"}
                    </button>
                    {reconciling === run.id ? <ReconcilePanel run={run} onDone={load} /> : null}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ── §47 — can Admin operate each system? ─────────────────────── */}
          <div className="emergency-panel">
            <h2>Operational coverage</h2>
            <div className="control-plane-table" role="table">
              <div className="control-plane-table__head" role="row">
                <span role="columnheader">System</span>
                <span role="columnheader">Observable</span>
                <span role="columnheader">Operable</span>
                <span role="columnheader">Operations</span>
              </div>
              {coverage.map((entry) => (
                <div className="control-plane-table__row" role="row" key={entry.systemId}>
                  <span role="cell">
                    <strong>{entry.displayName}</strong>
                    <code className="control-plane-reason">{entry.systemId}</code>
                  </span>
                  <span role="cell">
                    <StatusBadge tone={entry.implementedSources ? "accent" : "neutral"}>
                      {entry.implementedSources ? `${entry.implementedSources} SOURCE${entry.implementedSources > 1 ? "S" : ""}` : "NONE"}
                    </StatusBadge>
                  </span>
                  <span role="cell">
                    <StatusBadge tone={entry.operable ? "accent" : "neutral"}>
                      {entry.operable ? `${entry.engineOperations} OPERATION${entry.engineOperations > 1 ? "S" : ""}` : "OBSERVE ONLY"}
                    </StatusBadge>
                  </span>
                  <span role="cell"><code className="control-plane-reason">{entry.operations.join(", ") || "—"}</code></span>
                </div>
              ))}
            </div>
          </div>

          {/* ── The catalog ──────────────────────────────────────────────── */}
          <div className="emergency-panel">
            <h2>Operations ({visible.length} of {operations.length})</h2>
            <div className="ops-filters">
              <select value={systemFilter} onChange={(e) => setSystemFilter(e.target.value)} aria-label="Filter by system">
                <option value="">All systems</option>
                {systems.map((system) => <option key={system} value={system}>{system}</option>)}
              </select>
              <select value={riskFilter} onChange={(e) => setRiskFilter(e.target.value)} aria-label="Filter by risk">
                <option value="">All risk levels</option>
                {Object.keys(riskPolicy || {}).map((risk) => <option key={risk} value={risk}>{label(risk)}</option>)}
              </select>
            </div>
            <div className="control-plane-table" role="table">
              <div className="control-plane-table__head" role="row">
                <span role="columnheader">Operation</span>
                <span role="columnheader">Risk</span>
                <span role="columnheader">Requires</span>
                <span role="columnheader">Availability</span>
              </div>
              {visible.map((operation) => (
                <div className="control-plane-table__row" role="row" key={operation.operationId}>
                  <span role="cell">
                    <strong>{operation.displayName}</strong>
                    <code className="control-plane-reason">{operation.operationId}</code>
                    <span className="control-plane-reason">{operation.description}</span>
                    {operation.requiresOwnerGrant ? (
                      <StatusBadge tone="warning">NEEDS AN OWNER GRANT</StatusBadge>
                    ) : null}
                    {runnableHere(operation) ? (
                      <button
                        type="button" className="button button--ghost"
                        onClick={() => setExpanded(expanded === operation.operationId ? null : operation.operationId)}
                      >
                        {expanded === operation.operationId ? "Close" : "Open control"}
                      </button>
                    ) : (
                      <span className="control-plane-reason">
                        {operation.migrationStatus === "declared"
                          ? `Served by ${operation.httpPath} — ${operation.blockedBy}`
                          : operation.genericInvocation === "denied"
                            ? `Dedicated route only: ${operation.httpPath || "not exposed here"}`
                            : "Not available to you"}
                      </span>
                    )}
                    {expanded === operation.operationId ? (
                      <OperationRunner operation={operation} riskPolicy={riskPolicy} onDone={load} />
                    ) : null}
                  </span>
                  <span role="cell">
                    <StatusBadge tone={RISK_TONE[operation.risk] || "neutral"}>{label(operation.risk).toUpperCase()}</StatusBadge>
                    {operation.recovery ? (
                      <code className="control-plane-reason">
                        {operation.reversible ? "reversible" : "not reversible"} · {operation.idempotent ? "idempotent" : "not idempotent"}
                      </code>
                    ) : null}
                  </span>
                  <span role="cell"><Requirements risk={operation.risk} riskPolicy={riskPolicy} /></span>
                  <span role="cell"><Availability availability={operation.availability} /></span>
                </div>
              ))}
            </div>
          </div>

          {/* ── Recent history ───────────────────────────────────────────── */}
          <div className="emergency-panel">
            <h2>Recent runs</h2>
            <div className="control-plane-list">
              {runs.recent.slice(0, 20).map((run) => (
                <div key={run.id}>
                  <StatusBadge tone={LIFECYCLE_TONE[run.lifecycle_state] || "neutral"}>
                    {label(run.lifecycle_state).toUpperCase()}
                  </StatusBadge>{" "}
                  <code className="control-plane-reason">
                    {run.operation_id || run.command_key} · {run.effect_state} · {run.started_at}
                    {run.correlation_id ? ` · ${run.correlation_id}` : ""}
                  </code>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
