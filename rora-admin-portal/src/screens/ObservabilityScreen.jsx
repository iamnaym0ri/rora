import { useEffect, useMemo, useState } from "react";
import { Link, NavLink, useParams } from "react-router-dom";
import PageHeading from "../components/PageHeading.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import JsonBlock from "../components/JsonBlock.jsx";
import ConfirmDialog from "../components/ConfirmDialog.jsx";
import PortalTime from "../components/PortalTime.jsx";
import { api } from "../lib/api.js";
import { formatDateTime } from "../lib/format.js";
import { DESTINATIONS } from "../portal/destinations.js";
import { usePortal } from "../portal/PortalContext.jsx";

// R4 / F-38 + F-41 — the sub-nav reads the destination index, so a view cannot
// exist here and be missing from the sidebar. `health` is gone: it and
// `systems` were two chips onto the same endpoint rendering the same component
// with the same props, and `/control-plane/health` now redirects.
const OBSERVABILITY = DESTINATIONS.find((destination) => destination.id === "observability");
const VIEWS = OBSERVABILITY.children;

const HEALTH_TONE = {
  healthy: "accent",
  degraded: "warning",
  unavailable: "danger",
  stale: "warning",
  unknown: "danger",
  never_observed: "neutral",
};

const SEVERITY_TONE = { low: "neutral", moderate: "warning", high: "warning", critical: "danger" };
const STATUS_TONE = { completed: "accent", alive: "accent", resolved: "accent", nothing_unusual: "accent", partial: "warning", behind: "warning", candidate: "warning", confirmed: "danger", attention: "danger", failed: "danger", unavailable: "danger", refused: "danger", proposed: "warning", approved: "accent", acknowledged: "neutral", dismissed: "neutral" };

function words(value) {
  return String(value || "unknown").replaceAll("_", " ");
}

function Badge({ value, tone }) {
  return <StatusBadge tone={tone || STATUS_TONE[value] || HEALTH_TONE[value] || "neutral"}>{words(value).toUpperCase()}</StatusBadge>;
}

function Subnav() {
  return (
    <nav className="observer-nav" aria-label="Observability sections">
      {VIEWS.map((child) => (
        <NavLink key={child.id} to={child.path} end className={({ isActive }) => `observer-nav__link${isActive ? " observer-nav__link--active" : ""}`}>
          {child.label}
        </NavLink>
      ))}
    </nav>
  );
}

function Empty({ children = "No durable evidence has been recorded yet." }) {
  return <div className="empty-state empty-state--compact">{children}</div>;
}

function HealthRows({ systems, linkSystems = false }) {
  return (
    <div className="control-plane-table observer-table" role="table">
      <div className="control-plane-table__head" role="row">
        <span>System</span><span>State</span><span>Basis</span><span>Last evidence</span>
      </div>
      {systems.map((entry) => (
        <div className="control-plane-table__row" role="row" key={entry.system.systemId}>
          <span>
            {linkSystems ? <Link to={`/control-plane/systems/${entry.system.systemId}`}><strong>{entry.system.displayName}</strong></Link> : <strong>{entry.system.displayName}</strong>}
            <code className="control-plane-reason">{entry.system.systemId}</code>
          </span>
          <span><Badge value={entry.health.state} /><small>{entry.health.text}</small></span>
          <span><Badge value={entry.health.confidence} tone={entry.health.confidence === "measured" ? "neutral" : "warning"} /><code className="control-plane-reason">{entry.health.reason}</code></span>
          <span><span>{formatDateTime(entry.health.observedAt)}</span><code className="control-plane-reason">{entry.health.source || "no source"}</code></span>
        </div>
      ))}
    </div>
  );
}

function HealthView({ payload }) {
  const counts = payload?.counts || {};
  return (
    <div className="emergency-stack">
      <div className="emergency-panel">
        <h2>Current measured state</h2>
        <p className="screen-note">Unknown and never observed are explicit states. Stale evidence cannot produce a healthy claim.</p>
        <div className="observer-metrics">
          {Object.entries(counts).map(([state, count]) => <div key={state}><Badge value={state} /><strong>{count}</strong></div>)}
        </div>
      </div>
      {payload?.correlation?.correlated ? (
        <div className="emergency-panel">
          <h2>Deterministic dependency correlation</h2>
          <p>{payload.correlation.systems.join(", ")} share {payload.correlation.shared.join(", ")}.</p>
          <Badge value="derived_high" tone="warning" />
        </div>
      ) : null}
      <div className="emergency-panel"><HealthRows systems={payload?.systems || []} linkSystems /></div>
    </div>
  );
}

function SystemView({ payload }) {
  if (!payload?.system) return <Empty>System not found.</Empty>;
  return (
    <div className="emergency-stack">
      <div className="emergency-panel">
        <div className="panel-header panel-header--compact">
          <div><p className="eyebrow">{payload.system.domain}</p><h2>{payload.system.displayName}</h2></div>
          <Badge value={payload.health?.state} />
        </div>
        <p>{payload.system.description}</p>
        <div className="detail-meta-grid">
          <div><span className="detail-meta-grid__label">System id</span><code>{payload.system.systemId}</code></div>
          <div><span className="detail-meta-grid__label">Authority boundary</span><span>{words(payload.system.authorityBoundary)}</span></div>
          <div><span className="detail-meta-grid__label">Depends on</span><span>{payload.system.dependsOn.join(", ") || "None"}</span></div>
          <div><span className="detail-meta-grid__label">Health basis</span><span>{payload.health?.confidence || "unknown"} / {payload.health?.reason || "unknown"}</span></div>
        </div>
      </div>
      <ObservationList observations={payload.recentObservations || []} />
      <AnomalyList anomalies={payload.recentAnomalies || []} />
      <RecommendationList recommendations={payload.recentRecommendations || []} readOnly />
    </div>
  );
}

function ObserverView({ payload }) {
  const runtime = payload?.runtime;
  return (
    <div className="emergency-stack">
      <div className="emergency-panel">
        <div className="panel-header panel-header--compact">
          <div><p className="eyebrow">Non-human identity</p><h2>{payload?.contract?.identity?.actorId || "rora.observer.resident"}</h2></div>
          <Badge value={runtime?.status || "never_observed"} />
        </div>
        <div className="detail-meta-grid">
          <div><span className="detail-meta-grid__label">Heartbeat age</span><span>{runtime?.heartbeatAgeSeconds == null ? "Never" : `${runtime.heartbeatAgeSeconds}s`}</span></div>
          <div><span className="detail-meta-grid__label">Last sweep</span><span>{formatDateTime(runtime?.state?.last_sweep_completed_at)}</span></div>
          <div><span className="detail-meta-grid__label">Sources</span><span>{runtime?.state?.sources_succeeded || 0} succeeded / {runtime?.state?.sources_failed || 0} failed</span></div>
          <div><span className="detail-meta-grid__label">Last AI tier</span><span>{runtime?.state?.highest_tier || "No call"}</span></div>
          <div><span className="detail-meta-grid__label">Read-only proof</span><span><Badge value={payload?.readOnlyProof?.length ? "failed" : "completed"} /> {payload?.readOnlyProof?.length || 0} violations</span></div>
          <div><span className="detail-meta-grid__label">Next sweep</span><span>{formatDateTime(runtime?.state?.next_sweep_at)}</span></div>
        </div>
      </div>
      {(payload?.historicalOperationUncertainty || []).length ? (
        <div className="emergency-panel">
          <h2>Historical operation uncertainty</h2>
          <p className="screen-note">These Phase 1 runs remain effect-possible. Phase 3 displays them and does not reconcile them.</p>
          {(payload.historicalOperationUncertainty || []).map((run) => <div className="list-card" key={run.id}><Badge value={run.lifecycle_state || run.status} /><code>{run.operation_id || run.command_key}</code><span>{run.effect_state || "effect unknown"}</span></div>)}
        </div>
      ) : null}
      <div className="emergency-panel">
        <h2>Recent sweeps</h2>
        {(payload?.runs || []).length ? (payload.runs.map((run) => <div className="list-card" key={run.id}><div className="list-card__header"><Badge value={run.lifecycle_state} /><PortalTime value={run.started_at} /></div><p>{run.sources_succeeded}/{run.sources_expected} sources · {run.observations_written} observations · {Object.values(run.intelligence_calls || {}).reduce((a, b) => a + Number(b || 0), 0)} AI calls</p></div>)) : <Empty />}
      </div>
    </div>
  );
}

/**
 * The measured value against its threshold, on one line.
 *
 * An observation's `detail` is uniform enough to read: `measured` holds the
 * numbers, `thresholds` holds what they are compared against, `source` says
 * where they came from. Rendering the whole object as JSON made the reader do
 * that comparison themselves, 25 times, down an eleven-screen page — which is
 * the "too dense to parse" complaint in its purest form.
 *
 * A value with no threshold is shown as a value, not as a passing one. A
 * threshold with no value is shown as unavailable, not as zero.
 */
function MeasuredAgainstThreshold({ detail }) {
  const measured = detail?.measured;
  const thresholds = detail?.thresholds;
  if (!measured || typeof measured !== "object") return null;

  const rows = Object.entries(measured)
    .filter(([, value]) => typeof value === "number" || typeof value === "string")
    .slice(0, 6);
  if (!rows.length) return null;

  return (
    <dl className="observation-measures">
      {rows.map(([key, value]) => {
        // A threshold may be named for the metric or shared across the object
        // (`warn`/`fail`). Both shapes appear in real payloads.
        const scoped = thresholds && typeof thresholds === "object" ? thresholds[key] : null;
        const warn = scoped?.warn ?? (typeof thresholds?.warn === "number" ? thresholds.warn : null);
        const fail = scoped?.fail ?? (typeof thresholds?.fail === "number" ? thresholds.fail : null);
        const numeric = typeof value === "number" ? value : null;
        const breached = numeric !== null && fail !== null && numeric >= fail;
        const warned = !breached && numeric !== null && warn !== null && numeric >= warn;

        return (
          <div key={key} className={`observation-measure${breached ? " is-fail" : warned ? " is-warn" : ""}`}>
            <dt>{words(key)}</dt>
            <dd>
              <span className="observation-measure__value">{String(value)}</span>
              {warn !== null || fail !== null ? (
                <span className="observation-measure__threshold">
                  {warn !== null ? `warn ${warn}` : ""}{warn !== null && fail !== null ? " · " : ""}
                  {fail !== null ? `fail ${fail}` : ""}
                </span>
              ) : (
                <span className="observation-measure__threshold observation-measure__threshold--none">
                  no declared threshold
                </span>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function ObservationList({ observations }) {
  // R7 — SUMMARY FIRST, RAW PAYLOAD BEHIND A DISCLOSURE.
  //
  // Measured before: 11.2 viewport-heights and 25 raw JSON blocks, the second
  // densest screen in the portal. The recon's own prescription for this shape
  // was "measured value vs threshold on one line, raw payload behind a
  // disclosure" — the payload is not removed, because it is the evidence; it
  // stops being the first thing between the reader and the answer.
  const [expanded, setExpanded] = useState(null);
  const unhealthy = observations.filter((entry) =>
    entry.healthImplication && entry.healthImplication !== "healthy").length;

  return (
    <div className="emergency-panel">
      <div className="panel-header panel-header--compact">
        <div>
          <h2>Observations</h2>
          <p className="screen-note">
            {observations.length} recorded
            {unhealthy
              ? ` · ${unhealthy} with a health implication other than healthy`
              : observations.length ? " · all healthy" : ""}
          </p>
        </div>
      </div>

      {!observations.length ? <Empty /> : observations.map((entry) => {
        const key = entry.id || `${entry.systemId}-${entry.sourceId}`;
        const open = expanded === key;
        return (
          <div className="list-card observation-card" key={key}>
            <div className="list-card__header">
              <div>
                <strong>{entry.systemId}</strong>
                <code className="control-plane-reason">{entry.sourceId}</code>
              </div>
              <div className="tag-list">
                <Badge value={entry.mechanism} tone="neutral" />
                <Badge value={entry.healthImplication || "unknown"} />
              </div>
            </div>

            <MeasuredAgainstThreshold detail={entry.detail} />

            <p className="screen-note observation-card__provenance">
              {entry.kind} · observed <PortalTime value={entry.observedAt} relative /> · fresh for{" "}
              {entry.freshnessSeconds ? `${entry.freshnessSeconds}s` : "an unspecified period"}
              {entry.detail?.source?.table ? ` · from ${entry.detail.source.table}` : ""}
            </p>

            {entry.detail ? (
              <>
                <button
                  type="button"
                  className="button button--ghost button--small"
                  onClick={() => setExpanded(open ? null : key)}
                  aria-expanded={open}
                >
                  {open ? "Hide the raw observation" : "Raw observation"}
                </button>
                {open ? <JsonBlock value={entry.detail} /> : null}
              </>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function AnomalyList({ anomalies }) {
  return (
    <div className="emergency-panel">
      <h2>Anomaly episodes</h2>
      {!anomalies.length ? <Empty>No anomaly episodes.</Empty> : anomalies.map((entry) => (
        <Link className="list-card observer-card-link" to={`/control-plane/anomalies/${entry.id}`} key={entry.id}>
          <div className="list-card__header"><div><strong>{entry.system_id}</strong><code className="control-plane-reason">{entry.classification}</code></div><div className="tag-list"><Badge value={entry.status} /><Badge value={entry.severity} tone={SEVERITY_TONE[entry.severity]} /></div></div>
          <p>{entry.reason}</p><span className="mono">{entry.occurrence_count} observations · last {formatDateTime(entry.last_observed_at)}{entry.flapping ? " · flapping" : ""}</span>
        </Link>
      ))}
    </div>
  );
}

function AnalysisList({ analyses }) {
  return (
    <div className="emergency-panel">
      <h2>Infrastructure analyses</h2>
      {!analyses.length ? <Empty>No intelligence analysis was needed or configured.</Empty> : analyses.map((entry) => (
        <div className="list-card" key={entry.id}>
          <div className="list-card__header"><div className="tag-list"><Badge value={entry.tier} tone={entry.tier === "critical" ? "danger" : entry.tier === "reasoning" ? "warning" : "neutral"} /><Badge value={entry.status} /></div><span className="mono">{formatDateTime(entry.started_at)}</span></div>
          <p><strong>{entry.result?.summary || entry.failure_reason || "Analysis unavailable"}</strong></p>
          {entry.result?.hypothesis ? <p><Badge value="hypothesis" tone="warning" /> {entry.result.hypothesis}</p> : null}
          <p className="screen-note">{entry.provider || "provider unavailable"} / {entry.model || "model unavailable"} · confidence {entry.confidence ?? "not established"} · depth {entry.escalation_depth}</p>
        </div>
      ))}
    </div>
  );
}

function ReportList({ reports }) {
  return (
    <div className="emergency-panel">
      <h2>Evidence-backed reports</h2>
      {!reports.length ? <Empty /> : reports.map((entry) => (
        <div className="list-card" key={entry.id}>
          <div className="list-card__header"><div><strong>{entry.title}</strong><span className="mono">{words(entry.report_type)}</span></div><Badge value={entry.status} /></div>
          <p>{entry.summary}</p>
          <p className="screen-note">{entry.evidence_refs?.length || 0} evidence refs · {entry.anomaly_ids?.length || 0} anomaly refs · {entry.analysis_ids?.length || 0} analysis refs · AI {entry.intelligence_used ? "used" : "not used"}</p>
        </div>
      ))}
    </div>
  );
}

function RecommendationList({ recommendations, onReview, readOnly = false }) {
  return (
    <div className="emergency-panel">
      <h2>Advisory recommendations</h2>
      <p className="screen-note">Approval records human judgement only. It does not authorize or execute an operation.</p>
      {!recommendations.length ? <Empty>No recommendations.</Empty> : recommendations.map((entry) => (
        <div className="list-card" key={entry.id}>
          <div className="list-card__header"><div><strong>{entry.recommended_operation_id || "Inspection recommendation"}</strong><code className="control-plane-reason">{entry.scope_ref}</code></div><Badge value={entry.status} /></div>
          <p><Badge value="recommendation" tone="warning" /> {entry.rationale}</p>
          <p className="screen-note">Confidence {Number(entry.confidence).toFixed(2)} · {entry.analysis_tier || "deterministic"} · executable: no</p>
          {!readOnly && ["proposed", "acknowledged"].includes(entry.status) ? (
            <div className="inline-actions inline-actions--wrap">
              {entry.status === "proposed" ? <button type="button" className="button button--ghost" onClick={() => onReview(entry, "acknowledge")}>Acknowledge</button> : null}
              <button type="button" className="button button--accent" onClick={() => onReview(entry, "approve")}>Approve as recommendation</button>
              <button type="button" className="button button--danger" onClick={() => onReview(entry, "dismiss")}>Dismiss</button>
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function AnomalyDetail({ payload }) {
  const anomaly = payload?.anomaly;
  if (!anomaly) return <Empty>Anomaly not found.</Empty>;
  return (
    <div className="emergency-stack">
      <div className="emergency-panel"><div className="panel-header panel-header--compact"><div><p className="eyebrow">Anomaly episode</p><h2>{anomaly.system_id}</h2></div><div className="tag-list"><Badge value={anomaly.status} /><Badge value={anomaly.severity} tone={SEVERITY_TONE[anomaly.severity]} /></div></div><p>{anomaly.reason}</p><p className="screen-note">{anomaly.occurrence_count} occurrences · first {formatDateTime(anomaly.first_observed_at)} · last {formatDateTime(anomaly.last_observed_at)}</p></div>
      <AnalysisList analyses={payload.analyses || []} />
      <RecommendationList recommendations={payload.recommendations || []} readOnly />
      <ObservationList observations={payload.observations || []} />
    </div>
  );
}

export default function ObservabilityScreen({ view }) {
  const { systemId, anomalyId } = useParams();
  const { can } = usePortal();
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const endpoint = useMemo(() => {
    if (view === "system") return `/control-plane/systems/${systemId}`;
    if (view === "anomaly") return `/control-plane/anomalies/${anomalyId}`;
    // The API path, not the route. `/control-plane/health` as a ROUTE now
    // redirects to `/control-plane/systems`; this is the endpoint that answers
    // per-system health, and it keeps its own name.
    if (view === "systems") return "/control-plane/health";
    return `/control-plane/${view}`;
  }, [view, systemId, anomalyId]);

  async function load() {
    setLoading(true); setError("");
    try { setPayload(await api.get(endpoint)); }
    catch (loadError) { setError(loadError?.message || "Observability evidence load failed."); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [endpoint]);

  // F-45 — approving used `window.confirm` and dismissing used `window.prompt`
  // for its reason, so the one field that explains a rejection to whoever reads
  // it later was collected by an unvalidated native box. Both go through the
  // portal's own confirmation now, and the dismissal reason is required.
  const [pendingReview, setPendingReview] = useState(null);

  async function submitReview({ reason }) {
    const entry = pendingReview?.entry;
    const action = pendingReview?.action;
    if (!entry || !can("review_observer_recommendations")) return;
    try {
      await api.post(`/control-plane/recommendations/${entry.id}/review`, { action, reason: reason || null });
      setPendingReview(null);
      await load();
    } catch (reviewError) {
      setError(reviewError?.message || "Recommendation review failed.");
      throw reviewError;
    }
  }

  function review(entry, action) {
    if (!can("review_observer_recommendations")) return;
    // Acknowledging records that a person has seen it and needs no ceremony.
    if (action === "acknowledge") {
      api.post(`/control-plane/recommendations/${entry.id}/review`, { action, reason: null })
        .then(load)
        .catch((reviewError) => setError(reviewError?.message || "Recommendation review failed."));
      return;
    }
    setPendingReview({ entry, action });
  }

  // A record page is headed by the record. `payload` may not have arrived yet,
  // in which case the index's own title stands in rather than a blank heading.
  const recordTitle = view === "system"
    ? (payload?.system?.displayName || payload?.system?.systemId || (systemId ? `System ${systemId}` : null))
    : view === "anomaly"
      ? (payload?.anomaly?.title || (anomalyId ? `Anomaly ${anomalyId}` : null))
      : null;

  let content = null;
  if (view === "health" || view === "systems") content = <HealthView payload={payload} />;
  if (view === "system") content = <SystemView payload={payload} />;
  if (view === "observer") content = <ObserverView payload={payload} />;
  if (view === "observations") content = <ObservationList observations={payload?.observations || []} />;
  if (view === "anomalies") content = <AnomalyList anomalies={payload?.anomalies || []} />;
  if (view === "anomaly") content = <AnomalyDetail payload={payload} />;
  if (view === "analyses") content = <AnalysisList analyses={payload?.analyses || []} />;
  if (view === "reports") content = <ReportList reports={payload?.reports || []} />;
  if (view === "recommendations") content = <RecommendationList recommendations={payload?.recommendations || []} onReview={review} readOnly={!can("review_observer_recommendations")} />;

  return (
    <section className="screen-panel screen-panel--system">
      {/* F-41 — this said "Platform Observability" for all eight sub-views, so
          a single anomaly's page was headed with the name of the section
          containing it. The heading names the object on screen; a record page
          names the record and keeps its list in the breadcrumb. */}
      <PageHeading title={recordTitle || undefined}>
        <button type="button" className="button button--ghost" onClick={load} disabled={loading}>
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </PageHeading>
      <Subnav />
      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      {loading && !payload ? <div className="empty-state">Loading durable evidence…</div> : content}

      <ConfirmDialog
        open={Boolean(pendingReview)}
        eyebrow="Advisory recommendation"
        title={pendingReview?.action === "approve" ? "Approve this recommendation?" : "Dismiss this recommendation?"}
        description={
          pendingReview?.action === "approve"
            // `controlPlaneObservability.contract.mjs` asserts this exact
            // sentence in this file. That is deliberate: the claim is the point
            // of the surface, and a contract that accepted a paraphrase would
            // let it be weakened by rewording. The clause after it is the
            // addition, not a replacement.
            ? "Approval records human judgement only. This will not execute it — running the operation remains a separate, separately authorised act."
            : "Dismissal closes the recommendation. The reason is what the next person reads when they wonder why nothing was done."
        }
        confirmLabel={pendingReview?.action === "approve" ? "Record approval" : "Dismiss"}
        tone={pendingReview?.action === "approve" ? "accent" : "warning"}
        reasonLabel="Reason"
        reasonPlaceholder={pendingReview?.action === "approve" ? "Optional — what makes this the right call" : "Why this is not worth acting on"}
        reasonRequired={pendingReview?.action === "dismiss"}
        onConfirm={submitReview}
        onCancel={() => setPendingReview(null)}
      />
    </section>
  );
}
