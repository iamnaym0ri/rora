import { useCallback, useEffect, useState } from "react";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import PortalTime from "../components/PortalTime.jsx";
import LiveStatus from "../components/LiveStatus.jsx";
import PageHeading from "../components/PageHeading.jsx";
import { useLiveTopic } from "../portal/PortalLiveContext.jsx";

// PHASE 5, §77–§80 — the automation surface.
//
// §77 asks this screen to answer four questions, and the order below is the
// order an operator actually asks them in:
//
//     1. is automation on at all?           the posture banner
//     2. what is it permitted to do?        the policy list, with conditions
//     3. what did it decide, and why?       the decision log — INCLUDING the
//                                           refusals, which are the majority
//     4. how do I stop it?                  the pause control, always visible
//
// ─── WHY THE REFUSALS ARE THE DEFAULT VIEW ──────────────────────────────────
//
// The interesting record in an automation system is not the action; it is the
// twenty evaluations that decided not to act and said which condition failed.
// An operator debugging "why didn't it fix itself" is looking for exactly that,
// and a log that shows only executions cannot answer them. So `decisions`
// renders every decision, with its reason token, and the executed ones are
// merely marked.
//
// ─── AND WHY PAUSE IS ALWAYS RENDERED ───────────────────────────────────────
//
// §65: the stop must be reachable when things are bad. It is not hidden behind
// a policy selection, not disabled while a request is in flight, and it is the
// one control on this screen a `mod` can use.

const DECISION_TONE = {
  allowed: "accent",
  denied: "neutral",
  cooldown: "neutral",
  attempt_limit: "warning",
  policy_disabled: "neutral",
  policy_expired: "neutral",
  condition_not_met: "neutral",
  dependency_unavailable: "warning",
  operation_unavailable: "warning",
  human_required: "accent",
  breaker_open: "danger",
  automation_paused: "neutral",
  evidence_stale: "warning",
  conflicting_run: "warning",
  not_eligible: "danger",
};

function PolicyCard({ policy, onSimulate, onHalt, simulation, busy }) {
  const armed = policy.enabled && policy.mode === "auto_execute";
  return (
    <div className="control-plane-card">
      <div className="panel-header">
        <div>
          <h3>{policy.policy_key}</h3>
          <code className="control-plane-reason">{policy.operation_id} · {policy.scope_ref}</code>
        </div>
        <div className="control-plane-card__badges">
          <StatusBadge tone={armed ? "warning" : "neutral"} outlined>
            {policy.enabled ? "enabled" : "disabled"}
          </StatusBadge>
          <StatusBadge tone={policy.mode === "auto_execute" ? "warning" : "neutral"}>
            {policy.mode.replaceAll("_", " ")}
          </StatusBadge>
          {policy.breaker_state === "open"
            ? <StatusBadge tone="danger">breaker open</StatusBadge>
            : null}
        </div>
      </div>

      {policy.description ? <p className="screen-note">{policy.description}</p> : null}

      {policy.breaker_state === "open" ? (
        <div className="inline-hint inline-hint--warning">
          This policy stopped itself: {policy.breaker_reason}. It will not act again until a person enables it,
          which is the human decision the breaker is waiting for.
        </div>
      ) : null}

      <h4>Conditions — all must hold</h4>
      {policy.conditions?.length ? (
        <ul className="control-plane-conditions">
          {policy.conditions.map((condition) => (
            <li key={`${condition.kind}-${condition.position}`}>
              <code className="control-plane-reason">{condition.kind}</code>
              <span>{Object.entries(condition.params || {}).map(([key, value]) => `${key}=${JSON.stringify(value)}`).join(" ") || "—"}</span>
              {simulation?.decision?.conditions?.find((entry) => entry.kind === condition.kind)
                ? (() => {
                  const result = simulation.decision.conditions.find((entry) => entry.kind === condition.kind);
                  return (
                    <StatusBadge tone={result.met ? "accent" : "neutral"} outlined>
                      {result.met ? "holds" : result.reason}
                    </StatusBadge>
                  );
                })()
                : null}
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty-state">
          This policy has no conditions, so it can never fire. An auto-execute policy cannot be saved this way.
        </div>
      )}

      <div className="detail-meta-grid">
        <div><span className="detail-meta-grid__label">Cooldown</span><span>{policy.cooldown_seconds}s</span></div>
        <div><span className="detail-meta-grid__label">Per hour</span><span>{policy.max_attempts_per_hour}</span></div>
        <div><span className="detail-meta-grid__label">Per incident</span><span>{policy.max_attempts_per_incident}</span></div>
        <div><span className="detail-meta-grid__label">Version</span><span>{policy.version}</span></div>
        <div><span className="detail-meta-grid__label">Last fired</span>
          <span><PortalTime value={policy.last_fired_at} absentLabel="Never" /></span></div>
      </div>

      <div className="control-row">
        {/* C-4 — the non-mutating inspection is the discoverable one; Disable
            is a halt and stays cheap to reach. */}
        <button type="button" className="button button--secondary" disabled={busy}
          onClick={() => onSimulate(policy.id)}>
          Simulate against live evidence
        </button>
        {policy.enabled ? (
          <button type="button" className="button button--warning" disabled={busy}
            onClick={() => onHalt(policy.id)}>
            Disable this policy
          </button>
        ) : null}
      </div>

      {simulation ? (
        <div className="screen-note">
          <strong>Would it fire right now? </strong>
          <StatusBadge tone={DECISION_TONE[simulation.decision?.decision] || "neutral"}>
            {simulation.decision?.decision}
          </StatusBadge>{" "}
          <code className="control-plane-reason">{simulation.decision?.reason}</code>
          <br />
          Evidence generated <PortalTime value={simulation.evidenceGeneratedAt} seconds />
          {simulation.evidenceUnavailable?.length
            ? ` — could not read: ${simulation.evidenceUnavailable.join(", ")}`
            : ""}
          . Nothing was executed.
        </div>
      ) : null}
    </div>
  );
}

export default function AutomationScreen() {
  const [payload, setPayload] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [simulations, setSimulations] = useState({});
  const [pauseReason, setPauseReason] = useState("");

  const load = useCallback(async () => {
    try {
      setPayload(await api.get("/control-plane/automation"));
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const simulate = useCallback(async (policyId) => {
    setBusy(true);
    try {
      const result = await api.post(`/control-plane/automation/policies/${policyId}/simulate`, {});
      setSimulations((current) => ({ ...current, [policyId]: result }));
      setNotice("Simulation complete. Nothing was executed.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }, []);

  const halt = useCallback(async (policyId) => {
    setBusy(true);
    try {
      await api.post(`/control-plane/automation/policies/${policyId}/halt`, { reason: "disabled from the automation surface" });
      setNotice("Policy disabled. It will not act again until a person enables it.");
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }, [load]);

  const pause = useCallback(async () => {
    if (!pauseReason.trim()) {
      setError("Pausing automation platform-wide requires a reason.");
      return;
    }
    setBusy(true);
    try {
      await api.post("/control-plane/automation/pause", { reason: pauseReason.trim() });
      setNotice("Automation is paused platform-wide. The pause is durable and survives a restart.");
      setPauseReason("");
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }, [pauseReason, load]);

  const runtime = payload?.runtime;
  // Refetch on invalidation. This screen has an author form; the refetch
  // replaces the READ models only and never touches the form's state, so an
  // operator mid-draft keeps what they typed.
  useLiveTopic("automation", () => { load(); });

  const paused = runtime && runtime.posture !== "enabled";

  return (
    <section className="screen-panel screen-panel--system">
      <PageHeading>
        {/* R6 — automation posture is one of the four things an operator must
            not learn about late: a halted policy or a global pause changes what
            the platform will do without anyone here pressing a button. */}
        <LiveStatus topic="automation" />
        <button type="button" className="button button--secondary" onClick={load}>Refresh</button>
      </PageHeading>

      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      {notice ? <div className="screen-note">{notice}</div> : null}

      {runtime ? (
        <div className={`emergency-panel${paused ? "" : " emergency-panel--armed"}`}>
          <div className="panel-header">
            <div>
              <p className="eyebrow">Platform posture</p>
              <h2>{paused ? "Automation is PAUSED" : "Automation is ENABLED"}</h2>
            </div>
            <StatusBadge tone={paused ? "neutral" : "warning"}>{runtime.posture}</StatusBadge>
          </div>
          <p className="screen-note">
            {paused
              ? `No policy will act while this holds${runtime.paused_reason ? ` — ${runtime.paused_reason}` : ""}. `
                + "Incidents are still opened and monitoring windows are still swept: the pause governs acting, not noticing."
              : "Enabled auto-execute policies may perform their operation whenever every condition holds. "
                + "Resuming is Root's; pausing is not."}
          </p>
          {/* §65 — the stop must be reachable when things are bad. It is a halt,
              not a destructive action: the gate deliberately makes stopping
              cheaper than arming, so it reads as `warning` rather than carrying
              the destructive marker (C-4). */}
          {!paused ? (
            <div className="control-row">
              <label className="field control-row__grow">
                <span>Why are you pausing automation?</span>
                <input
                  type="text"
                  value={pauseReason}
                  onChange={(event) => setPauseReason(event.target.value)}
                  placeholder="Recorded with the pause and shown to whoever reviews it"
                />
              </label>
              <button type="button" className="button button--warning" disabled={busy} onClick={pause}>
                Pause all automation
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {payload?.counts ? (
        <div className="detail-meta-grid">
          <div><span className="detail-meta-grid__label">Policies</span><span>{payload.counts.policies}</span></div>
          <div><span className="detail-meta-grid__label">Enabled</span><span>{payload.counts.enabledPolicies}</span></div>
          <div><span className="detail-meta-grid__label">Armed to act</span><span>{payload.counts.autoExecutePolicies}</span></div>
          <div><span className="detail-meta-grid__label">Actions taken</span><span>{payload.counts.automationAttempts}</span></div>
          <div><span className="detail-meta-grid__label">Open breakers</span><span>{payload.counts.openBreakers}</span></div>
        </div>
      ) : null}

      {payload?.contract ? (
        <details className="control-plane-details">
          <summary>What automation is, and what it may never become</summary>
          <p className="screen-note">
            Automation runs as <code>{payload.contract.identity.actorId}</code> with its own credential. It holds no
            operator tier, no privileged session and no Verse owner grant, and it cannot issue an execution intent.
          </p>
          <ul className="control-plane-conditions">
            {payload.contract.forbidden.map((entry) => <li key={entry}><span>{entry}</span></li>)}
          </ul>
          <p className="screen-note">
            Its credential is {payload.contract.credentialConfigured ? "configured" : "NOT configured on this deployment"}
            {payload.contract.credentialDistinctFromObserver ? " and is distinct from the observer's." : " and COLLIDES with the observer's, which is refused."}
          </p>
        </details>
      ) : null}

      <h2>Policies</h2>
      {payload?.policies?.length
        ? payload.policies.map((policy) => (
          <PolicyCard
            key={policy.id}
            policy={policy}
            busy={busy}
            simulation={simulations[policy.id]}
            onSimulate={simulate}
            onHalt={halt}
          />
        ))
        : <div className="empty-state">No automation policy has been written. Nothing can act.</div>}

      <h2>Decisions</h2>
      <p className="screen-note">
        Every evaluation that could have caused an action, including the ones that decided not to. The refusals are
        the majority and they are the useful record: each names the condition that did not hold.
      </p>
      <div className="control-plane-table control-plane-table--cols5" role="table">
        <div className="control-plane-table__head" role="row">
          <span role="columnheader">Decision</span>
          <span role="columnheader">Policy</span>
          <span role="columnheader">Why</span>
          <span role="columnheader">Run</span>
          <span role="columnheader">Evaluated</span>
        </div>
        {payload?.decisions?.length
          ? payload.decisions.map((decision) => (
            <div className="control-plane-table__row" role="row" key={decision.id}>
              <span role="cell">
                <StatusBadge tone={DECISION_TONE[decision.decision] || "neutral"}>{decision.decision}</StatusBadge>
                {decision.simulated ? <StatusBadge tone="neutral" outlined>simulated</StatusBadge> : null}
              </span>
              <span role="cell"><code className="control-plane-reason">{decision.policy_key} v{decision.policy_version}</code></span>
              <span role="cell"><code className="control-plane-reason">{decision.reason}</code></span>
              <span role="cell">
                {decision.run_id
                  ? <code className="control-plane-reason">run #{decision.run_id}</code>
                  : <code className="control-plane-reason">no run</code>}
              </span>
              <span role="cell"><PortalTime value={decision.evaluated_at} /></span>
            </div>
          ))
          : <div className="empty-state">No decision has been recorded.</div>}
      </div>
    </section>
  );
}
