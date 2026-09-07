import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import LiveStatus, { NewDataBanner } from "../components/LiveStatus.jsx";
import PageHeading from "../components/PageHeading.jsx";
import { useLiveTopic } from "../portal/PortalLiveContext.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import { Availability, LIFECYCLE_TONE, Requirements, RISK_TONE, label } from "../components/OperationMeta.jsx";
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

/**
 * R4 / F-39 — Operations & Runs, one destination with two views.
 *
 * `view="runs"` is the run-history view: open runs needing reconciliation, then
 * the full recent history. The default view is the working console — open runs
 * plus the catalog filtered to what this operator can actually run. Both read
 * the same load, so switching between them costs nothing and neither can drift
 * from the other's numbers.
 */
export default function OperationsScreen({ view = "console" }) {
  const [searchParams, setSearchParams] = useSearchParams();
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

  // R5 — the run ledger's dimensions, in the URL so a filtered history is a
  // shareable view. All four are closed-vocabulary or system-issued ids; no
  // free text and nothing sensitive is written to browser history.
  const runFilters = {
    operationId: searchParams.get("operationId") || "",
    actorAccountId: searchParams.get("actorAccountId") || "",
    scopeRef: searchParams.get("scopeRef") || "",
    correlationId: searchParams.get("correlationId") || "",
    lifecycleState: searchParams.get("lifecycleState") || "",
  };
  const runFilterKey = JSON.stringify(runFilters);
  const [runPage, setRunPage] = useState({ offset: 0, limit: 50 });
  // Drafts for the free-text filters, so typing does not query.
  const [scopeDraft, setScopeDraft] = useState(searchParams.get("scopeRef") || "");
  const [correlationDraft, setCorrelationDraft] = useState(searchParams.get("correlationId") || "");
  const [runPageInfo, setRunPageInfo] = useState(null);
  const [runFacets, setRunFacets] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [ops, runPayload, coveragePayload] = await Promise.all([
        api.get("/control-plane/operations"),
        api.get("/control-plane/runs", {
          query: {
            ...Object.fromEntries(Object.entries(runFilters).filter(([, value]) => value)),
            limit: runPage.limit,
            offset: runPage.offset,
          },
        }),
        api.get("/control-plane/coverage"),
      ]);
      setOperations(ops?.operations || []);
      setRiskPolicy(ops?.riskPolicy || null);
      // `open` arrives on every response regardless of the filters: runs
      // needing reconciliation are work, not history, and a filtered view must
      // not be able to hide them.
      setRuns({ recent: runPayload?.recent || [], open: runPayload?.open || [] });
      setRunPageInfo(runPayload?.page || null);
      if (runPayload?.facets) setRunFacets(runPayload.facets);
      setCoverage(coveragePayload?.systems || []);
    } catch (err) {
      setError(err?.message || "Operations could not be loaded.");
    } finally { setLoading(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runFilterKey, runPage.limit, runPage.offset]);

  function updateRunFilter(key, value) {
    if ((searchParams.get(key) || "") === (value || "")) return;
    const params = new URLSearchParams(searchParams);
    if (value) params.set(key, value); else params.delete(key);
    if (key === "scopeRef") setScopeDraft(value || "");
    if (key === "correlationId") setCorrelationDraft(value || "");
    setRunPage((current) => ({ ...current, offset: 0 }));
    setSearchParams(params);
  }

  function clearRunFilters() {
    setScopeDraft("");
    setCorrelationDraft("");
    setRunPage((current) => ({ ...current, offset: 0 }));
    setSearchParams(new URLSearchParams());
  }

  const activeRunFilters = Object.entries(runFilters).filter(([, value]) => value);

  // ── R6 — LIVE RUN ATTENTION ─────────────────────────────────────────────
  //
  // Runs needing an operator change without this operator doing anything: a
  // scheduled operation on another instance can land `reconciliation_required`
  // at any moment. But this screen is where a reconciliation is TYPED, and an
  // automatic reload would discard a half-written finding and move the row the
  // operator was reading.
  //
  // So a change is announced and waited on. The operator decides when the list
  // moves. The exception is the run they are actively reconciling, which is
  // refetched immediately — its state is the thing their form is about, and a
  // stale one is what makes a reconciliation land on a run that already moved.
  const [pendingChanges, setPendingChanges] = useState(0);
  useLiveTopic("open_runs", () => { setPendingChanges((current) => current + 1); });
  useLiveTopic(reconciling ? `run:${reconciling}` : null, () => { load(); });

  // A finished request is not a closed run. Both axes stay visible until the
  // run reaches a state needing no further attention.
  useEffect(() => { setPendingChanges(0); }, [runFilterKey, runPage.offset]);

  useEffect(() => { load(); }, [load]);

  const systems = useMemo(
    () => [...new Set(operations.map((op) => op.system))].sort(),
    [operations],
  );
  const visible = useMemo(() => operations.filter(
    (op) => (!riskFilter || op.risk === riskFilter) && (!systemFilter || op.system === systemFilter),
  ), [operations, riskFilter, systemFilter]);

  const isRunHistory = view === "runs";

  return (
    <section className="screen-panel screen-panel--system">
      <PageHeading>
        <LiveStatus topic="open_runs" />
        <button type="button" className="button button--ghost" onClick={load} disabled={loading}>
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </PageHeading>

      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      {loading && !operations.length ? <div className="empty-state">Loading operations…</div> : null}

      {operations.length ? (
        <div className="emergency-stack">
          {/* ── Open runs first: they are work, not history ─────────────── */}
          <div className="emergency-panel">
            <h2>Runs needing an operator ({runs.open.length})</h2>
            <NewDataBanner
              count={pendingChanges}
              label="runs"
              onRefresh={() => { setPendingChanges(0); load(); }}
            />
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
          {isRunHistory ? null : (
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
          )}

          {/* ── The catalog ──────────────────────────────────────────────── */}
          {isRunHistory ? null : (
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
          )}

          {/* ── Recent history ───────────────────────────────────────────── */}
          <div className="emergency-panel">
            <h2>{isRunHistory ? "Run history" : "Recent runs"}</h2>

            {isRunHistory ? (
              <>
                <div className="ops-filters">
                  <select
                    value={runFilters.operationId}
                    onChange={(event) => updateRunFilter("operationId", event.target.value)}
                    aria-label="Filter runs by operation"
                  >
                    <option value="">All operations</option>
                    {(runFacets?.operations || []).map((entry) => (
                      <option key={entry.operationId} value={entry.operationId}>{entry.displayName}</option>
                    ))}
                  </select>
                  <select
                    value={runFilters.lifecycleState}
                    onChange={(event) => updateRunFilter("lifecycleState", event.target.value)}
                    aria-label="Filter runs by lifecycle state"
                  >
                    <option value="">All lifecycle states</option>
                    {(runFacets?.lifecycleStates || []).map((state) => (
                      <option key={state} value={state}>{label(state)}</option>
                    ))}
                  </select>
                  {/* Submitted on Enter or blur, not per keystroke: filtering
                      on every character re-queried the ledger nine times for a
                      nine-character id and changed the list's height under the
                      operator's scroll position while they were still typing. */}
                  <input
                    type="text"
                    value={scopeDraft}
                    onChange={(event) => setScopeDraft(event.target.value)}
                    onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); updateRunFilter("scopeRef", scopeDraft.trim()); } }}
                    onBlur={() => updateRunFilter("scopeRef", scopeDraft.trim())}
                    placeholder="scope, e.g. incident:412"
                    aria-label="Filter runs by scope reference"
                    autoComplete="off"
                  />
                  <input
                    type="text"
                    value={correlationDraft}
                    onChange={(event) => setCorrelationDraft(event.target.value)}
                    onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); updateRunFilter("correlationId", correlationDraft.trim()); } }}
                    onBlur={() => updateRunFilter("correlationId", correlationDraft.trim())}
                    placeholder="correlation id"
                    aria-label="Filter runs by correlation id"
                    autoComplete="off"
                  />
                  {activeRunFilters.length ? (
                    <button type="button" className="button button--ghost button--small" onClick={clearRunFilters}>
                      Clear {activeRunFilters.length} filter{activeRunFilters.length === 1 ? "" : "s"}
                    </button>
                  ) : null}
                </div>
                <p className="screen-note">
                  {runPageInfo?.totalIsKnown
                    ? `${runPageInfo.total.toLocaleString()} ${runPageInfo.total === 1 ? "run matches" : "runs match"} these filters.`
                    : `${runs.recent.length} runs on this page.`}
                  {" "}Runs needing an operator are listed above regardless of what is filtered here.
                </p>
              </>
            ) : null}

            <div className="control-plane-list">
              {(isRunHistory ? runs.recent : runs.recent.slice(0, 20)).map((run) => (
                <div key={run.id}>
                  <StatusBadge tone={LIFECYCLE_TONE[run.lifecycle_state] || "neutral"}>
                    {label(run.lifecycle_state).toUpperCase()}
                  </StatusBadge>{" "}
                  <code className="control-plane-reason">
                    {run.operation_id || run.command_key} · {run.effect_state} · {run.started_at}
                  </code>
                  {/* R5 — the audit link carries the correct scope with it, so
                      "what else happened in this act" is one click rather than
                      a retyped id. */}
                  {run.correlation_id ? (
                    <span className="run-row__links">
                      <button
                        type="button"
                        className="link-button"
                        onClick={() => updateRunFilter("correlationId", run.correlation_id)}
                        title="Show every run sharing this correlation id"
                      >
                        {run.correlation_id}
                      </button>
                      <Link
                        to={`/audit?correlationId=${encodeURIComponent(run.correlation_id)}`}
                        className="link-button"
                        title="Open the audit log filtered to this act"
                      >
                        audit trail
                      </Link>
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
