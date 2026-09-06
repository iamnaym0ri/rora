// Intelligence economics, health and routing truth.
//
// One screen, five views, driven by a `view` prop — the same shape
// ObservabilityScreen uses for ten routes, so the portal keeps one pattern
// rather than gaining a second.
//
// The discipline this screen exists to preserve: `ok`, `unavailable` and
// `not_applicable` are DIFFERENT answers and none of them is zero. An empty
// window is not free, and a total that excludes unpriced calls says so on the
// tile rather than quietly under-reporting.

import { useEffect, useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import ErrorBoundary from "../components/ErrorBoundary.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import JsonBlock from "../components/JsonBlock.jsx";
import TimeRangeControl from "../components/TimeRangeControl.jsx";
import CategoryBars from "../components/CategoryBars.jsx";
import AccountingBadge from "../components/AccountingBadge.jsx";
import InlineConfirmPanel from "../components/InlineConfirmPanel.jsx";
import InlineStepUpPanel from "../components/InlineStepUpPanel.jsx";
import { obtainExecutionIntent } from "../lib/stepUp.js";
import { usePortal } from "../portal/PortalContext.jsx";
import { api } from "../lib/api.js";
import { formatDateTime } from "../lib/format.js";
import { formatMoney, formatUnitCost, formatTokens, formatMs } from "../lib/money.js";

const VIEWS = [
  ["economics", "Economics"],
  ["reliability", "Reliability"],
  ["routing", "Routing"],
  ["health", "Provider Health"],
  ["accounting", "Accounting"],
];

const HEALTH_TONE = {
  healthy: "accent",
  degraded: "warning",
  unavailable: "danger",
  idle: "neutral",
  unknown: "warning",
};

// Keyed in camelCase because that is what the service returns. The first
// version used snake_case, so every lookup missed and `possiblyProcessed` —
// the one state that means "this may already have cost money and we cannot
// value it" — rendered in neutral grey like a routine counter.
const BILLING_TONE = {
  knownUsage: "accent",
  knownUnbilled: "neutral",
  usageUnavailable: "warning",
  possiblyProcessed: "danger",
  indeterminate: "danger",
};

// Labels arrive in two shapes: snake_case from the database (billing_state,
// known_unbilled) and camelCase from the service layer (possiblyProcessed).
// Handling only the first rendered "possiblyProcessed" verbatim in the UI.
function words(v) {
  return String(v ?? "")
    .replace(/_/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase();
}

function Subnav() {
  return (
    <nav className="subnav" aria-label="Intelligence views">
      {VIEWS.map(([slug, label]) => (
        <NavLink key={slug} to={`/control-plane/intelligence/${slug}`}
          className={({ isActive }) => `subnav__link${isActive ? " subnav__link--active" : ""}`}>
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

function Empty({ children }) {
  return <div className="empty-state empty-state--compact">{children}</div>;
}

// This screen used to carry a private `ViewBoundary`. It is now the shared
// ErrorBoundary in compact mode — same behaviour, one implementation (F-01).

function StateGate({ payload, children }) {
  if (!payload) return null;
  if (payload.state === "unavailable") {
    return <div className="inline-error" role="alert">Evidence unavailable: {payload.reason || "unknown reason"}</div>;
  }
  if (payload.state === "not_applicable") {
    return <Empty>{payload.reason || "No intelligence activity in this range."}</Empty>;
  }
  return children;
}

function Stat({ label, value, hint, tone }) {
  return (
    <div className="stat-tile">
      <span className="stat-tile__label">{label}</span>
      <strong className="stat-tile__value">{value}</strong>
      {hint ? <span className={`stat-tile__hint${tone ? ` is-${tone}` : ""}`}>{hint}</span> : null}
    </div>
  );
}

function EconomicsView({ payload, gaps }) {
  return (
    <StateGate payload={payload}>
      {payload?.state === "ok" ? (
        <>
          <div className="stat-grid stat-grid--quad">
            <Stat label="Total spend" value={formatMoney(payload.spend?.amount)}
              hint={payload.spend?.isComplete ? "all attempts priced" : "excludes unpriced attempts"}
              tone={payload.spend?.isComplete ? null : "warn"} />
            <Stat label="Attempts" value={payload.totalAttempts} hint={`${payload.windowHours}h window`} />
            <Stat label="Priced" value={payload.spend?.pricedAttempts ?? 0} />
            <Stat label="Unpriced" value={payload.spend?.unpricedAttempts ?? 0}
              hint={payload.spend?.indeterminateAttempts ?? 0
                ? `${payload.spend?.indeterminateAttempts ?? 0} possibly billed` : null}
              tone={payload.spend?.unpricedAttempts ?? 0 ? "warn" : null} />
          </div>
          <div className="panel-note">
            <AccountingBadge isComplete={payload.spend?.isComplete}
              unpriced={payload.spend?.unpricedAttempts ?? 0}
              indeterminate={payload.spend?.indeterminateAttempts ?? 0}
              gaps={gaps?.totalLostAttempts || 0} />
            <span className="muted">
              {payload.spend?.isComplete
                ? "Every attempt in this window has a price."
                : "This is a FLOOR, not a total — unpriced attempts are excluded from it."}
            </span>
          </div>

          {/* R3 / F-31 — was a line-and-area sparkline. Model names are
              unordered categories: a line between `claude-sonnet-5` and
              `gpt-5.5-mini` draws a slope, and a slope is a claim about a trend
              that cannot exist between two names. Bars compare magnitudes and
              assert nothing about the space between them.

              Keyed on workload|provider|model, matching the table below, so a
              model that serves two workloads is two bars rather than one bar
              silently summing two different things. */}
          <h3 className="section-subheading">Spend by workload and model</h3>
          <CategoryBars
            label="Spend by workload, provider and model"
            format={(value) => formatMoney(value)}
            entries={(payload.byWorkloadProviderModel || []).map((bucket) => ({
              key: `${bucket.workload}|${bucket.provider}|${bucket.model}`,
              label: `${bucket.model} · ${words(bucket.workload)}`,
              value: bucket.amount,
              hint: bucket.unpricedAttempts
                ? `${bucket.unpricedAttempts} of ${bucket.attempts} attempts unpriced — this bar is a floor`
                : null,
            }))}
          />

          <div className="control-plane-table control-plane-table--cols5" role="table">
            <div className="control-plane-table__head" role="row">
              <span role="columnheader">Workload</span>
              <span role="columnheader">Provider</span>
              <span role="columnheader">Model</span>
              <span role="columnheader">Attempts</span>
              <span role="columnheader">Spend</span>
            </div>
            {(payload.byWorkloadProviderModel || []).map((b) => (
              <div className="control-plane-table__row" role="row" key={`${b.workload}|${b.provider}|${b.model}`}>
                <span role="cell">{words(b.workload)}</span>
                <span role="cell">{b.provider}</span>
                <span role="cell" className="mono">{b.model}</span>
                <span role="cell">
                  {b.attempts}
                  {b.unpricedAttempts ? <em className="muted"> ({b.unpricedAttempts} unpriced)</em> : null}
                </span>
                <span role="cell">{formatUnitCost(b.amount)}</span>
              </div>
            ))}
          </div>
        </>
      ) : null}
    </StateGate>
  );
}

function ReliabilityView({ payload }) {
  return (
    <StateGate payload={payload}>
      {payload?.state === "ok" ? (
        <>
          <div className="stat-grid stat-grid--quad">
            <Stat label="Attempts" value={payload.attempts} hint={`${payload.windowHours}h window`} />
            <Stat label="p50 latency" value={formatMs(payload.latencyMs?.p50)} />
            <Stat label="p95 latency" value={formatMs(payload.latencyMs?.p95)} />
            <Stat label="Failed" value={payload.outcomes?.failed ?? 0}
              tone={payload.outcomes?.failed ?? 0 ? "warn" : null} />
          </div>

          <div className="list-card">
            <div className="list-card__header"><h2>Outcomes</h2></div>
            <div className="detail-meta-grid">
              {Object.entries(payload.outcomes || {}).map(([k, v]) => (
                <div key={k}>
                  <span className="detail-meta-grid__label">{words(k)}</span>
                  <strong>{v}</strong>
                </div>
              ))}
            </div>
          </div>

          <div className="list-card">
            <div className="list-card__header">
              <h2>Billing state</h2>
              <span className="muted">an HTTP attempt is not a billable attempt</span>
            </div>
            <div className="detail-meta-grid">
              {Object.entries(payload.billing || {}).map(([k, v]) => (
                <div key={k}>
                  <span className="detail-meta-grid__label">{words(k)}</span>
                  <strong>
                    <StatusBadge tone={v ? (BILLING_TONE[k] || "neutral") : "neutral"}>{v}</StatusBadge>
                  </strong>
                </div>
              ))}
            </div>
            {payload.billing?.possiblyProcessed ? (
              <p className="panel-note muted">
                {payload.billing?.possiblyProcessed} attempt(s) were submitted and never answered.
                They may already have been billed and are never valued at zero.
              </p>
            ) : null}
          </div>
        </>
      ) : null}
    </StateGate>
  );
}

/**
 * Root-only routing controls.
 *
 * The ladder is the backend's; this is the surface that feeds it. An operator
 * types the acknowledgement and a reason, then proves execution intent — and
 * for an activation they approve a DIFF rather than a revision number, because
 * "revision 2" tells you nothing about which models are about to change.
 *
 * Halting needs no intent, deliberately: an emergency stop nobody can reach is
 * not an emergency stop.
 */
function RoutingControls({ activeSeq, onDone }) {
  const { can } = usePortal();
  const [pending, setPending] = useState(null);     // { kind, seq, reason }
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [seqDraft, setSeqDraft] = useState("");

  const mayArm = can("manage_intelligence_routing");
  const mayHalt = can("halt_intelligence_routing");
  if (!mayArm && !mayHalt) return null;

  async function beginActivate() {
    setError(""); setNotice("");
    const seq = Number(seqDraft);
    if (!Number.isInteger(seq) || seq < 1) { setError("Enter a revision number."); return; }
    try {
      setBusy(true);
      setPreview(await api.get(`/intelligence/routing/${seq}/preview`));
      setPending({ kind: "activate", seq });
    } catch (e) { setError(e?.message || "Could not preview that revision."); }
    finally { setBusy(false); }
  }

  async function submitConfirm(reason) {
    if (pending.kind === "halt") {
      setBusy(true);
      try {
        const r = await api.post("/intelligence/routing/rollback", {
          typedAck: "HALT ROUTING", reason,
        });
        setNotice(`Routing stood down. Revision ${r.rolledBack.supersededSeq} superseded; the environment bootstrap is effective.`);
        setPending(null); await onDone();
      } catch (e) { setError(e?.message || "Rollback failed."); throw e; }
      finally { setBusy(false); }
      return;
    }
    // Arming needs execution intent, so the reason is carried to the step-up.
    setPending({ ...pending, reason });
  }

  async function submitStepUp({ password, totpCode, typedAck }) {
    setBusy(true);
    try {
      const scope = { revisionSeq: pending.seq };
      const intentToken = await obtainExecutionIntent({
        password, totpCode,
        action: "manage_intelligence_routing",
        targetType: "policy",
        targetId: `intelligence_routing:${pending.seq}`,
        scope,
      });
      // The acknowledgement the OPERATOR typed, not a literal supplied on their
      // behalf. `requireStrongApproval` on the server has always demanded this
      // string; until now the client filled it in itself, so the typed
      // acknowledgement existed in the protocol and never in anyone's hands.
      // Arming is the expensive direction; halting deliberately stays cheap.
      const r = await api.post(`/intelligence/routing/${pending.seq}/activate`, {
        typedAck, reason: pending.reason, intentToken,
      });
      setNotice(`Revision ${pending.seq} armed. ${r.activated.changedRoutes} route(s) changed. Run ${r.runId}.`);
      setPending(null); setPreview(null); setSeqDraft(""); await onDone();
    } catch (e) { setError(e?.message || "Activation failed."); throw e; }
    finally { setBusy(false); }
  }

  return (
    <div className="list-card">
      <div className="list-card__header">
        <h2>Routing controls</h2>
        <StatusBadge tone="danger">root</StatusBadge>
      </div>
      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      {notice ? <div className="inline-notice">{notice}</div> : null}

      {!pending ? (
        <div className="intel-controls">
          {mayArm ? (
            <>
              <input className="input" style={{ maxWidth: "9rem" }} value={seqDraft}
                onChange={(e) => setSeqDraft(e.target.value)}
                placeholder="revision seq" inputMode="numeric" aria-label="Revision to activate" />
              <button type="button" className="button" disabled={busy} onClick={beginActivate}>
                {busy ? "Previewing…" : "Preview & arm"}
              </button>
            </>
          ) : null}
          {mayHalt && activeSeq ? (
            <button type="button" className="button button--ghost" disabled={busy}
              onClick={() => { setError(""); setPending({ kind: "halt" }); }}>
              Halt to bootstrap
            </button>
          ) : null}
        </div>
      ) : null}

      {pending?.kind === "activate" && !pending.reason && preview ? (
        <>
          <div className="control-plane-table control-plane-table--cols3" role="table">
            <div className="control-plane-table__head" role="row">
              <span role="columnheader">Route</span>
              <span role="columnheader">Now</span>
              <span role="columnheader">After activation</span>
            </div>
            {preview.diff.map((d) => (
              <div className="control-plane-table__row" role="row" key={d.route}>
                <span role="cell" className="mono">{d.route}</span>
                <span role="cell" className="mono">{d.before}</span>
                <span role="cell" className="mono">
                  {d.after}{d.changed ? <StatusBadge tone="warning">changed</StatusBadge> : null}
                </span>
              </div>
            ))}
          </div>
          {preview.problems?.length ? (
            <div className="inline-error" role="alert">This revision does not validate: {preview.problems.join("; ")}</div>
          ) : null}
          <InlineConfirmPanel
            title={`Arm routing revision ${pending.seq}`}
            description={`${preview.changedCount} of ${preview.diff.length} routes change. This decides which provider serves live traffic.`}
            confirmLabel="ACTIVATE ROUTING" tone="danger"
            reasonLabel="Reason" reasonRequired busy={busy}
            onSubmit={submitConfirm}
            onCancel={() => { setPending(null); setPreview(null); }} />
        </>
      ) : null}

      {pending?.kind === "activate" && pending.reason ? (
        // F-46 — this was rendered with only `busy` (a prop the component does
        // not accept) and no title, so the final confirmation for changing
        // which vendor serves live traffic showed an empty heading. It now
        // names the revision, the number of routes that change, and the reason
        // already approved, so the step-up restates what is being authorised.
        <InlineStepUpPanel
          title={`Arm intelligence routing revision ${pending.seq}`}
          description={
            `${preview?.changedCount ?? 0} of ${preview?.diff?.length ?? 0} route(s) change. `
            + "This decides which provider serves live traffic and which model answers it. "
            + `Reason recorded: "${pending.reason}".`
          }
          confirmLabel={busy ? "Arming…" : "Verify and arm routing"}
          typedAckLabel="Type ACTIVATE ROUTING"
          typedAckExpected="ACTIVATE ROUTING"
          onSubmit={submitStepUp}
          onCancel={() => setPending(null)} />
      ) : null}

      {pending?.kind === "halt" ? (
        <InlineConfirmPanel
          title="Stand routing down to the environment bootstrap"
          description="Every workload falls back to its bootstrap provider. This needs no deploy and no database."
          confirmLabel="HALT ROUTING" tone="warning"
          reasonLabel="Reason" reasonRequired busy={busy}
          onSubmit={submitConfirm} onCancel={() => setPending(null)} />
      ) : null}
    </div>
  );
}

function RoutingView({ payload, onDone }) {
  if (!payload) return null;
  const rev = payload.activeRevision;
  return (
    <>
      <RoutingControls activeSeq={rev?.seq ?? null} onDone={onDone} />
      <div className="list-card">
        <div className="list-card__header">
          <h2>Effective routing</h2>
          <StatusBadge tone={payload.effectiveSource === "policy" ? "accent" : "warning"}>
            {payload.effectiveSource === "policy" ? `revision ${rev.seq}` : "environment bootstrap"}
          </StatusBadge>
        </div>
        {rev ? (
          <>
            <p className="muted">Activated {formatDateTime(rev.activatedAt)}</p>
            <div className="control-plane-table control-plane-table--cols4" role="table">
              <div className="control-plane-table__head" role="row">
                <span role="columnheader">Workload</span>
                <span role="columnheader">Call role</span>
                <span role="columnheader">Provider</span>
                <span role="columnheader">Model policy</span>
              </div>
              {(rev.rules || []).map((r, i) => (
                <div className="control-plane-table__row" role="row" key={i}>
                  <span role="cell">{words(r.workload)}</span>
                  <span role="cell">{r.call_role ?? <em className="muted">all roles</em>}</span>
                  <span role="cell">{r.provider_id}</span>
                  <span role="cell" className="mono">{r.model_policy_key}</span>
                </div>
              ))}
            </div>
            <p className="panel-note muted">{rev.note}</p>
          </>
        ) : (
          <Empty>No active revision — routing falls back to the environment bootstrap.</Empty>
        )}
      </div>

      <div className="list-card">
        <div className="list-card__header">
          <h2>Registered models</h2>
          <span className="muted">capability revision {payload.capabilityRevision}</span>
        </div>
        <div className="control-plane-table control-plane-table--cols3" role="table">
          <div className="control-plane-table__head" role="row">
            <span role="columnheader">Provider</span>
            <span role="columnheader">Model</span>
            <span role="columnheader">Provenance</span>
          </div>
          {(payload.models || []).map((m) => (
            <div className="control-plane-table__row" role="row" key={`${m.provider}:${m.id}`}>
              <span role="cell">{m.provider}</span>
              <span role="cell" className="mono">{m.id}</span>
              <span role="cell" className="muted">{m.provenance}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="list-card">
        <div className="list-card__header"><h2>Model &amp; execution policy</h2></div>
        <JsonBlock value={{ modelPolicy: payload.modelPolicy, executionPolicy: payload.executionPolicy }} />
      </div>
    </>
  );
}

function HealthView({ payload }) {
  return (
    <StateGate payload={payload}>
      {payload?.state === "ok" ? (
        <>
          <div className="list-card">
            <div className="list-card__header">
              <h2>Providers</h2>
              <span className="muted">{payload.evidenceWindowCalls} recent attempts as evidence</span>
            </div>
            <div className="control-plane-table control-plane-table--cols5" role="table">
              <div className="control-plane-table__head" role="row">
                <span role="columnheader">Provider</span>
                <span role="columnheader">Configured</span>
                <span role="columnheader">Routed</span>
                <span role="columnheader">Reachable</span>
                <span role="columnheader">State</span>
              </div>
              {(payload.providers || []).map((p) => (
                <div className="control-plane-table__row" role="row" key={p.providerId}>
                  <span role="cell">{p.label}</span>
                  <span role="cell">{p.configured ? "yes" : "no"}</span>
                  <span role="cell">{p.routed ? "yes" : "no"}</span>
                  <span role="cell">{p.reachable ? "yes" : "—"}</span>
                  <span role="cell">
                    <StatusBadge tone={HEALTH_TONE[p.state] || "neutral"}>{words(p.state)}</StatusBadge>
                  </span>
                </div>
              ))}
            </div>
            <p className="panel-note muted">
              A configured provider with no route is <strong>idle</strong>, not unhealthy. A routed
              provider with no recent evidence is <strong>unknown</strong>, not healthy.
            </p>
          </div>

          <div className="list-card">
            <div className="list-card__header"><h2>Workload routes</h2></div>
            <div className="control-plane-table control-plane-table--cols5" role="table">
              <div className="control-plane-table__head" role="row">
                <span role="columnheader">Route</span>
                <span role="columnheader">Provider</span>
                <span role="columnheader">Model</span>
                <span role="columnheader">Source</span>
                <span role="columnheader">State</span>
              </div>
              {(payload.routes || []).map((r) => (
                <div className="control-plane-table__row" role="row" key={r.route}>
                  <span role="cell" className="mono">{r.route}</span>
                  <span role="cell">{r.provider}</span>
                  <span role="cell" className="mono">{r.model}</span>
                  <span role="cell">{r.source}</span>
                  <span role="cell">
                    <StatusBadge tone={HEALTH_TONE[r.state] || "neutral"}>{words(r.state)}</StatusBadge>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : null}
    </StateGate>
  );
}

function AccountingView({ payload }) {
  if (!payload) return null;
  const clean = payload.state === "not_applicable";
  return (
    <>
      <div className="stat-grid stat-grid--quad">
        <Stat label="Accounting gaps" value={payload.totalLostAttempts ?? 0}
          hint={clean ? "no evidence lost" : "attempts not recorded"}
          tone={clean ? null : "warn"} />
        <Stat label="Guarantee" value={clean ? "holding" : "breached"}
          hint={words(payload.guarantee)} />
        <Stat label="Oldest loss" value={payload.oldestLossAt ? formatDateTime(payload.oldestLossAt) : "—"} />
      </div>
      <p className="panel-note muted">
        Rora records an attempt durably if PostgreSQL is reachable at call time, or becomes reachable
        before the process exits without the buffer overflowing. It does <strong>not</strong> claim
        at-least-once delivery. This view is what makes the gaps observable.
      </p>
      {clean ? <Empty>No accounting gaps recorded in this range.</Empty> : (
        <div className="control-plane-table control-plane-table--cols5" role="table">
          <div className="control-plane-table__head" role="row">
            <span role="columnheader">Detected</span>
            <span role="columnheader">Reason</span>
            <span role="columnheader">Workload</span>
            <span role="columnheader">Provider / model</span>
            <span role="columnheader">Attempts</span>
          </div>
          {(payload.gaps || []).map((g) => (
            <div className="control-plane-table__row" role="row" key={g.id}>
              <span role="cell">{formatDateTime(g.detected_at)}</span>
              <span role="cell"><StatusBadge tone="danger">{words(g.reason)}</StatusBadge></span>
              <span role="cell">{words(g.workload) || "—"}</span>
              <span role="cell" className="mono">{g.provider ? `${g.provider} / ${g.model}` : "—"}</span>
              <span role="cell">{g.attempt_count}</span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export default function IntelligenceScreen({ view }) {
  const [payload, setPayload] = useState(null);
  const [gaps, setGaps] = useState(null);
  const [hours, setHours] = useState(24);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const endpoint = useMemo(() => {
    const q = `?hours=${hours}`;
    if (view === "accounting") return `/control-plane/intelligence/accounting-gaps?hours=${Math.max(hours, 168)}`;
    if (view === "routing") return "/control-plane/intelligence/routing";
    return `/control-plane/intelligence/${view}${q}`;
  }, [view, hours]);

  async function load() {
    setLoading(true); setError("");
    try {
      const next = await api.get(endpoint);
      setPayload(next);
      // Economics needs the gap count to label its own completeness honestly.
      if (view === "economics") {
        setGaps(await api.get("/control-plane/intelligence/accounting-gaps?hours=720").catch(() => null));
      }
    } catch (loadError) {
      setError(loadError?.message || "Intelligence evidence load failed.");
    } finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [endpoint]);

  let content = null;
  if (view === "economics") content = <EconomicsView payload={payload} gaps={gaps} />;
  if (view === "reliability") content = <ReliabilityView payload={payload} />;
  if (view === "routing") content = <RoutingView payload={payload} onDone={load} />;
  if (view === "health") content = <HealthView payload={payload} />;
  if (view === "accounting") content = <AccountingView payload={payload} />;

  const showRange = view !== "routing";

  return (
    <section className="screen-panel screen-panel--system">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Control plane</p>
          <h1>Intelligence</h1>
        </div>
        <div className="toolbar__action">
          {showRange ? <TimeRangeControl hours={hours} onChange={setHours} disabled={loading} /> : null}
          <button type="button" className="button button--ghost" onClick={load} disabled={loading}>
            {loading ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      </div>

      <Subnav />

      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      {loading && !payload
        ? <div className="empty-state">Loading durable evidence…</div>
        : <ErrorBoundary key={view} compact title="This view could not render">{content}</ErrorBoundary>}
    </section>
  );
}
