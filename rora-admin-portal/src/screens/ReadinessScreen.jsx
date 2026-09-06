import { isValidElement, useEffect, useState } from "react";
import StatusBadge from "../components/StatusBadge.jsx";
import { api } from "../lib/api.js";
import { usePortal } from "../portal/PortalContext.jsx";

function Row({ label, value, tone = "neutral" }) {
  const renderedValue = isValidElement(value)
    ? value
    : typeof value === "string" || typeof value === "number"
      ? value
      : <StatusBadge tone={tone}>{value ? "YES" : "NO"}</StatusBadge>;

  return (
    <div>
      <span className="detail-meta-grid__label">{label}</span>
      <span>{renderedValue}</span>
    </div>
  );
}

function observationValue(observation, fallback = "—", select = (value) => value) {
  if (!observation) return fallback;
  if (observation.status === "available") {
    const value = select(observation.value);
    return value ?? fallback;
  }
  const tone = observation.status === "stale" ? "warning" : "danger";
  return (
    <StatusBadge tone={tone} title={observation.reason || ""}>
      {String(observation.status || "unavailable").replaceAll("_", " ").toUpperCase()}
    </StatusBadge>
  );
}

function observationBoolean(observation) {
  if (observation?.status !== "available") return observationValue(observation);
  return <StatusBadge tone={observation.value ? "accent" : "danger"}>{observation.value ? "YES" : "NO"}</StatusBadge>;
}

export default function ReadinessScreen() {
  const { hasAnyAction } = usePortal();
  const canReap = hasAnyAction(["run_ops_reap_embed_jobs"]);
  const canCleanupAuth = hasAnyAction(["run_ops_cleanup_auth_onboarding"]);
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const payload = await api.get("/platform/readiness");
      setSnapshot(payload);
    } catch (err) {
      setError(err?.message || "Readiness load failed.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const reservations = snapshot?.reservations || {};
  const reservationReadiness = snapshot?.reservationReadiness || {};
  const backer = snapshot?.backerCodes || {};
  const mail = snapshot?.mail || {};
  const dependencies = snapshot?.dependencies || {};
  const sessions = snapshot?.sessions || {};
  const auth = snapshot?.auth || {};
  const workQueues = snapshot?.workQueues || {};
  const protections = snapshot?.protections || null;
  const observations = snapshot?.observations || {};
  const liveSignals = snapshot?.liveSignals || {};
  const protectionTone = protections?.mode === "full"
    ? "accent"
    : protections?.mode === "degraded"
      ? "warning"
      : "danger";

  return (
    <section className="screen-panel screen-panel--system">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Admin + root</p>
          <h1>Platform Readiness</h1>
        </div>
        <button type="button" className="button button--ghost" onClick={load} disabled={loading}>
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      {loading && !snapshot ? <div className="empty-state">Loading snapshot…</div> : null}

      {snapshot ? (
        <div className="emergency-stack">
          {protections ? (
            <div className="emergency-panel">
              <h2>Protection mode</h2>
              <div className="detail-meta-grid">
                <Row
                  label="Overall"
                  value={<StatusBadge tone={protectionTone}>{protections.mode.toUpperCase()}</StatusBadge>}
                />
                <Row label="Auth throttling" value={protections.throttling} tone={protections.throttling === "shared_redis" ? "accent" : "warning"} />
                <Row label="Step-up store" value={protections.stepUpStore} tone={protections.stepUpStore === "shared_db" ? "accent" : "warning"} />
                <Row label="Privileged session store" value={protections.sessionStore} tone={protections.sessionStore === "shared" ? "accent" : "warning"} />
                <Row label="Execution intents" value={protections.executionIntents} tone={protections.executionIntents === "shared_db" ? "accent" : "danger"} />
                <Row label="Ops run ledger" value={protections.opsLedger} tone={protections.opsLedger === "shared_db" ? "accent" : "danger"} />
                <Row label="IP allowlist parsing" value={protections.ipAllowlistParsing} tone={protections.ipAllowlistParsing === "full" ? "accent" : "warning"} />
                {Array.isArray(protections.degradedReasons) && protections.degradedReasons.length > 0 ? (
                  <div style={{ gridColumn: "1 / -1" }}>
                    <span className="detail-meta-grid__label">Degraded reasons</span>
                    <span>{protections.degradedReasons.join(", ")}</span>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="emergency-panel">
            <h2>Dependencies</h2>
            <div className="detail-meta-grid">
              <Row
                label="Redis (rate limit)"
                value={dependencies.redis ? `${dependencies.redis.backend}${dependencies.redis.latencyMs != null ? ` · ${dependencies.redis.latencyMs}ms` : ""}` : "—"}
                tone={dependencies.redis?.ready ? "accent" : dependencies.redis?.configured ? "danger" : "warning"}
              />
              <Row
                label="Supabase"
                value={dependencies.supabase ? (dependencies.supabase.ready ? `ok · ${dependencies.supabase.latencyMs}ms` : `down · ${dependencies.supabase.error || "unknown"}`) : "—"}
                tone={dependencies.supabase?.ready ? "accent" : "danger"}
              />
              <Row label="RESEND_API_KEY" value={mail.hasResendKey} tone={mail.hasResendKey ? "accent" : "danger"} />
              <Row label="EMAIL_FROM_ADDRESS" value={mail.hasFromAddress} tone={mail.hasFromAddress ? "accent" : "danger"} />
            </div>
          </div>

          <div className="emergency-panel">
            <h2>Live operational signals</h2>
            <div className="detail-meta-grid">
              <Row label="Deployed backend version" value={liveSignals.deployment?.short || "UNKNOWN"} />
              <Row
                label="Platform heartbeat"
                value={observationValue(liveSignals.heartbeat, "—", (value) => `fresh · ${value.ageSeconds}s old · ${value.writersInWindow} writer(s)`)}
              />
              <Row
                label="Scheduled substrate probes"
                value={observationValue(liveSignals.probes, "—", (value) => `${value.length} current observation(s)`)}
              />
              <Row label="Worker evidence" value={observationValue(liveSignals.workers, "—", (value) => `${Object.keys(value || {}).length} worker(s) observed in this process`)} />
              <Row label="Session-store verification" value={observationValue(liveSignals.sessionStore)} />
            </div>
            {liveSignals.heartbeat?.reason ? <p className="screen-note">Heartbeat: {liveSignals.heartbeat.reason}</p> : null}
            {liveSignals.probes?.reason ? <p className="screen-note">Probes: {liveSignals.probes.reason}</p> : null}
            <p className="screen-note">Heartbeat attests at least one writer, not every replica. Worker evidence is process-local. Session-store configuration is not presented as a successful live round trip.</p>
          </div>

          <div className="emergency-panel">
            <h2>Auth signals (last 24h)</h2>
            <div className="detail-meta-grid">
              <Row label="Active privileged sessions" value={observationValue(observations.activeSessions, sessions.active ?? "—")} />
              <Row label="…of which mod" value={observationValue(observations.sessionsByTier, sessions.byTier?.mod ?? "—", (value) => value?.mod)} />
              <Row label="…of which admin" value={observationValue(observations.sessionsByTier, sessions.byTier?.admin ?? "—", (value) => value?.admin)} />
              <Row label="…of which root" value={observationValue(observations.sessionsByTier, sessions.byTier?.root ?? "—", (value) => value?.root)} />
              <Row label="Logins succeeded" value={observationValue(observations.loginSuccessLast24h, auth.loginSuccessLast24h ?? "—")} />
              <Row label="Logins failed" value={observationValue(observations.loginFailedLast24h, auth.loginFailedLast24h ?? "—")} />
              <Row label="Permission denied (last 1h)" value={observationValue(observations.permissionDeniedLastHour, auth.permissionDeniedLastHour ?? "—")} />
            </div>
          </div>

          <div className="emergency-panel">
            <h2>Operator queues</h2>
            <div className="detail-meta-grid">
              <Row label="Reports open" value={observationValue(observations.reportsOpen, workQueues.reportsOpen ?? "—")} />
              <Row label="Appeals open" value={observationValue(observations.appealsOpen, workQueues.appealsOpen ?? "—")} />
              <Row label="Bug reports open" value={observationValue(observations.bugReportsOpen, workQueues.bugReportsOpen ?? "—")} />
            </div>
          </div>

          <div className="emergency-panel">
            <h2>Reservations</h2>
            <div className="detail-meta-grid">
              <Row label="Reserved" value={observationValue(observations.reservations, reservations.reserved ?? "—", (value) => value?.reserved)} />
              <Row label="Claimed" value={observationValue(observations.reservations, reservations.claimed ?? "—", (value) => value?.claimed)} />
              <Row label="Released" value={observationValue(observations.reservations, reservations.released ?? "—", (value) => value?.released)} />
              <Row label="Expired" value={observationValue(observations.reservations, reservations.expired ?? "—", (value) => value?.expired)} />
              <Row label="Cancelled" value={observationValue(observations.reservations, reservations.cancelled ?? "—", (value) => value?.cancelled)} />
              <Row label="Confirmation emails pending" value={observationValue(observations.confirmationEmailsPending, reservationReadiness.confirmationsPending ?? "—")} />
              <Row label="Reopen invites pending" value={observationValue(observations.reopenInvitesPending, reservationReadiness.reopenPending ?? "—")} />
            </div>
          </div>

          <div className="emergency-panel">
            <h2>Backer codes</h2>
            <div className="detail-meta-grid">
              <Row label="Active" value={observationValue(observations.backerCodes, backer.active ?? "—", (value) => value?.active)} />
              <Row label="Reserved" value={observationValue(observations.backerCodes, backer.reserved ?? "—", (value) => value?.reserved)} />
              <Row label="Redeemed" value={observationValue(observations.backerCodes, backer.redeemed ?? "—", (value) => value?.redeemed)} />
              <Row label="Revoked" value={observationValue(observations.backerCodes, backer.revoked ?? "—", (value) => value?.revoked)} />
              <Row label="Expired" value={observationValue(observations.backerCodes, backer.expired ?? "—", (value) => value?.expired)} />
            </div>
          </div>

          <div className="emergency-panel">
            <h2>Schema sanity</h2>
            <div className="detail-meta-grid">
              <Row label="system_settings table" value={observationBoolean(observations.systemSettings)} />
              <Row label="privileged execution intents" value={observationBoolean(observations.privilegedExecutionIntents)} />
              <Row label="privileged ops runs" value={observationBoolean(observations.privilegedOpsRuns)} />
              <Row label="user case notes" value={observationBoolean(observations.userCaseNotes)} />
              <Row label="privileged session step-up columns" value={observationBoolean(observations.privilegedSessionStepUpColumns)} />
            </div>
          </div>

          {canReap ? <ReapEmbedJobsPanel onAfterRun={load} /> : null}
          {canCleanupAuth ? <CleanupAuthOnboardingPanel onAfterRun={load} /> : null}
        </div>
      ) : null}
    </section>
  );
}

function ReapEmbedJobsPanel({ onAfterRun }) {
  const [staleMinutes, setStaleMinutes] = useState(30);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(dryRun) {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const payload = await api.post("/ops/reap-embed-jobs", {
        staleMinutes: Number(staleMinutes) || 30,
        dryRun,
      });
      setResult(payload);
      if (!dryRun) await onAfterRun?.();
    } catch (err) {
      setError(err?.message || "Reap failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="emergency-panel">
      <h2>Reap stale embed jobs</h2>
      <p className="screen-note">Resets verse_embedding_jobs that have been stuck in <code>locked</code> past the threshold back to <code>pending</code>. Recovers crashed worker leases.</p>
      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      <div className="inline-actions inline-actions--wrap">
        <label className="stacked-cell"><span>Stale threshold (minutes)</span><input type="number" value={staleMinutes} onChange={(e) => setStaleMinutes(e.target.value)} min={5} max={720} disabled={busy} /></label>
        <button type="button" className="button button--ghost" onClick={() => run(true)} disabled={busy}>Dry run</button>
        <button type="button" className="button button--accent" onClick={() => run(false)} disabled={busy}>Execute</button>
      </div>
      {result ? (
        <div className="inline-success" role="status">
          {result.dryRun
            ? `Dry run — ${result.candidates} candidate jobs older than ${result.staleMinutes}m`
            : `Executed — reset ${result.reset} jobs`}
        </div>
      ) : null}
    </div>
  );
}

function CleanupAuthOnboardingPanel({ onAfterRun }) {
  const [daysCodes, setDaysCodes] = useState(30);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(dryRun) {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const payload = await api.post("/ops/cleanup-auth-onboarding", {
        daysCodes: Number(daysCodes) || 30,
        dryRun,
      });
      setResult(payload);
      if (!dryRun) await onAfterRun?.();
    } catch (err) {
      setError(err?.message || "Cleanup failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="emergency-panel">
      <h2>Clean up auth onboarding</h2>
      <p className="screen-note">Deletes expired <code>pending_signups</code> and stale/consumed <code>email_verification_codes</code> older than the threshold.</p>
      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      <div className="inline-actions inline-actions--wrap">
        <label className="stacked-cell"><span>Codes older than (days)</span><input type="number" value={daysCodes} onChange={(e) => setDaysCodes(e.target.value)} min={1} max={365} disabled={busy} /></label>
        <button type="button" className="button button--ghost" onClick={() => run(true)} disabled={busy}>Dry run</button>
        <button type="button" className="button button--accent" onClick={() => run(false)} disabled={busy}>Execute</button>
      </div>
      {result ? (
        <div className="inline-success" role="status">
          {result.dryRun
            ? `Dry run — pending_signups: ${result.candidates.pending_signups}, codes: ${result.candidates.email_verification_codes}`
            : `Executed — deleted ${result.deleted.pending_signups} pending signups, ${result.deleted.email_verification_codes} codes`}
        </div>
      ) : null}
    </div>
  );
}
