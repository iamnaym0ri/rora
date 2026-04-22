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
  const schema = snapshot?.schema || {};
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

      {error ? <div className="inline-error">{error}</div> : null}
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
            <h2>Auth signals (last 24h)</h2>
            <div className="detail-meta-grid">
              <Row label="Active privileged sessions" value={sessions.active ?? "—"} />
              <Row label="…of which mod" value={sessions.byTier?.mod ?? "—"} />
              <Row label="…of which admin" value={sessions.byTier?.admin ?? "—"} />
              <Row label="…of which root" value={sessions.byTier?.root ?? "—"} />
              <Row label="Logins succeeded" value={auth.loginSuccessLast24h ?? "—"} />
              <Row label="Logins failed" value={auth.loginFailedLast24h ?? "—"} />
              <Row label="Permission denied (last 1h)" value={auth.permissionDeniedLastHour ?? "—"} />
            </div>
          </div>

          <div className="emergency-panel">
            <h2>Operator queues</h2>
            <div className="detail-meta-grid">
              <Row label="Reports open" value={workQueues.reportsOpen ?? "—"} />
              <Row label="Appeals open" value={workQueues.appealsOpen ?? "—"} />
              <Row label="Bug reports open" value={workQueues.bugReportsOpen ?? "—"} />
            </div>
          </div>

          <div className="emergency-panel">
            <h2>Reservations</h2>
            <div className="detail-meta-grid">
              <Row label="Reserved" value={reservations.reserved ?? "—"} />
              <Row label="Claimed" value={reservations.claimed ?? "—"} />
              <Row label="Released" value={reservations.released ?? "—"} />
              <Row label="Expired" value={reservations.expired ?? "—"} />
              <Row label="Cancelled" value={reservations.cancelled ?? "—"} />
              <Row label="Confirmation emails pending" value={reservationReadiness.confirmationsPending ?? "—"} />
              <Row label="Reopen invites pending" value={reservationReadiness.reopenPending ?? "—"} />
            </div>
          </div>

          <div className="emergency-panel">
            <h2>Backer codes</h2>
            <div className="detail-meta-grid">
              <Row label="Active" value={backer.active ?? "—"} />
              <Row label="Reserved" value={backer.reserved ?? "—"} />
              <Row label="Redeemed" value={backer.redeemed ?? "—"} />
              <Row label="Revoked" value={backer.revoked ?? "—"} />
              <Row label="Expired" value={backer.expired ?? "—"} />
            </div>
          </div>

          <div className="emergency-panel">
            <h2>Schema sanity</h2>
            <div className="detail-meta-grid">
              <Row label="system_settings table" value={snapshot.system_settings} tone={snapshot.system_settings ? "accent" : "danger"} />
              <Row label="privileged session step-up columns" value={schema.privilegedSessionStepUpColumns} tone={schema.privilegedSessionStepUpColumns ? "accent" : "danger"} />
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
      {error ? <div className="inline-error">{error}</div> : null}
      <div className="inline-actions inline-actions--wrap">
        <label className="stacked-cell"><span>Stale threshold (minutes)</span><input type="number" value={staleMinutes} onChange={(e) => setStaleMinutes(e.target.value)} min={5} max={720} disabled={busy} /></label>
        <button type="button" className="button button--ghost" onClick={() => run(true)} disabled={busy}>Dry run</button>
        <button type="button" className="button button--accent" onClick={() => run(false)} disabled={busy}>Execute</button>
      </div>
      {result ? (
        <div className="inline-success">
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
      {error ? <div className="inline-error">{error}</div> : null}
      <div className="inline-actions inline-actions--wrap">
        <label className="stacked-cell"><span>Codes older than (days)</span><input type="number" value={daysCodes} onChange={(e) => setDaysCodes(e.target.value)} min={1} max={365} disabled={busy} /></label>
        <button type="button" className="button button--ghost" onClick={() => run(true)} disabled={busy}>Dry run</button>
        <button type="button" className="button button--accent" onClick={() => run(false)} disabled={busy}>Execute</button>
      </div>
      {result ? (
        <div className="inline-success">
          {result.dryRun
            ? `Dry run — pending_signups: ${result.candidates.pending_signups}, codes: ${result.candidates.email_verification_codes}`
            : `Executed — deleted ${result.deleted.pending_signups} pending signups, ${result.deleted.email_verification_codes} codes`}
        </div>
      ) : null}
    </div>
  );
}
