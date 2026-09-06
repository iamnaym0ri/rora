import { useEffect, useMemo, useState } from "react";
import StatusBadge from "../components/StatusBadge.jsx";
import PortalTime from "../components/PortalTime.jsx";
import { api } from "../lib/api.js";
import {
  describeDependency,
  describeObservation,
  describeProtection,
  describeSchemaCheck,
  describeSecretPresence,
  rollUp,
  stateRank,
  stateTone,
  READINESS_STATES,
} from "../lib/readiness.js";
import { usePortal } from "../portal/PortalContext.jsx";

// R3 / F-29 — PLATFORM READINESS, WITH A VERDICT.
//
// Measured before: 8 panels, ~45 rows, all the same weight, no roll-up, and no
// way to see only what was wrong. Internal enums were printed verbatim
// (`in_memory`, `shared_db`, `redis_unconfigured`, `full`) and the same kind of
// fact appeared three ways on one page — a green YES badge, a bare grey token,
// and a latency string — so nothing on screen distinguished "fine" from
// "running on a single-instance fallback".
//
// Every row is now the same shape: a state, a plain-language value, and the
// reason behind it. `lib/readiness.js` holds the vocabulary and the roll-up
// rule. The screen answers "is the platform ready" before it answers anything
// else, and "Needs attention" hides the ~40 rows that are fine.

function CheckRow({ check }) {
  return (
    <li className={`readiness-row readiness-row--${check.state}`}>
      <span className="readiness-row__label">{check.label}</span>
      <span className="readiness-row__value">
        <StatusBadge tone={stateTone(check.state)} explanation={check.detail || undefined}>
          {check.text}
        </StatusBadge>
      </span>
    </li>
  );
}

function CheckGroup({ group, filtered }) {
  const checks = filtered
    ? group.checks.filter((check) => check.state !== "ok" && check.state !== "info")
    : group.checks;

  if (!checks.length) {
    return filtered ? null : (
      <div className="readiness-group">
        <h2>{group.title}</h2>
        <p className="readiness-group__empty">Nothing reported.</p>
      </div>
    );
  }

  const worst = checks.reduce(
    (lowest, check) => (stateRank(check.state) < stateRank(lowest) ? check.state : lowest),
    "info",
  );

  return (
    <div className={`readiness-group readiness-group--${worst}`}>
      <div className="readiness-group__header">
        <h2>{group.title}</h2>
        <StatusBadge tone={stateTone(worst)} outlined>{READINESS_STATES[worst]?.label || worst}</StatusBadge>
      </div>
      {group.note ? <p className="readiness-group__note">{group.note}</p> : null}
      <ul className="readiness-list">
        {checks.map((check) => <CheckRow key={check.label} check={check} />)}
      </ul>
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
  const [attentionOnly, setAttentionOnly] = useState(false);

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

  const groups = useMemo(() => {
    if (!snapshot) return [];

    const reservations = snapshot.reservations || {};
    const reservationReadiness = snapshot.reservationReadiness || {};
    const backer = snapshot.backerCodes || {};
    const mail = snapshot.mail || {};
    const dependencies = snapshot.dependencies || {};
    const workQueues = snapshot.workQueues || {};
    const protections = snapshot.protections || null;
    const observations = snapshot.observations || {};
    const liveSignals = snapshot.liveSignals || {};

    // A helper so every row is built the same way and none can drift back into
    // a bespoke rendering.
    const row = (label, described) => ({ label, ...described });
    const count = (label, observation, options) =>
      row(label, describeObservation(observation, { format: (value) => Number(value).toLocaleString(), ...options }));

    const built = [];

    if (protections) {
      built.push({
        title: "Protection mode",
        note: "Where each protection stores its state. An in-memory store works on one instance and silently stops being a platform-wide guarantee on two.",
        checks: [
          row("Authentication throttling", describeProtection(protections.throttling)),
          row("Step-up store", describeProtection(protections.stepUpStore)),
          row("Privileged session store", describeProtection(protections.sessionStore)),
          row("Execution intents", describeProtection(protections.executionIntents)),
          row("Operation run ledger", describeProtection(protections.opsLedger)),
          row("IP allowlist parsing", describeProtection(protections.ipAllowlistParsing)),
        ],
      });
    }

    built.push({
      title: "Dependencies",
      checks: [
        row("Redis (rate limiting)", describeDependency(dependencies.redis, { name: "Redis" })),
        row("Supabase", describeDependency(dependencies.supabase, { name: "Supabase" })),
        row("Mail API key", describeSecretPresence(mail.hasResendKey, { name: "RESEND_API_KEY" })),
        row("Mail from address", describeSecretPresence(mail.hasFromAddress, { name: "EMAIL_FROM_ADDRESS" })),
      ],
    });

    built.push({
      title: "Schema",
      note: "A missing table is a failed check, not an empty one: the features that depend on it will error rather than return nothing.",
      checks: [
        row("system_settings table", describeSchemaCheck(observations.systemSettings)),
        row("Privileged execution intents", describeSchemaCheck(observations.privilegedExecutionIntents)),
        row("Privileged operation runs", describeSchemaCheck(observations.privilegedOpsRuns)),
        row("User case notes", describeSchemaCheck(observations.userCaseNotes)),
        row("Session step-up columns", describeSchemaCheck(observations.privilegedSessionStepUpColumns)),
      ],
    });

    built.push({
      title: "Live operational signals",
      note: "A heartbeat attests that at least one writer is alive, not that every replica is. Worker evidence is local to the process answering this request, and session-store configuration is not presented as a successful live round trip.",
      checks: [
        row("Deployed backend version", liveSignals.deployment?.short
          ? { state: "info", text: liveSignals.deployment.short, detail: liveSignals.deployment.full || "" }
          : { state: "unknown", text: "unknown", detail: "The running build did not report a version." }),
        row("Platform heartbeat", describeObservation(liveSignals.heartbeat, {
          format: (value) => `${value.ageSeconds}s old · ${value.writersInWindow} writer(s)`,
        })),
        row("Scheduled substrate probes", describeObservation(liveSignals.probes, {
          format: (value) => `${value.length} current observation(s)`,
        })),
        row("Worker evidence", describeObservation(liveSignals.workers, {
          format: (value) => `${Object.keys(value || {}).length} worker(s) in this process`,
        })),
        row("Session-store verification", describeObservation(liveSignals.sessionStore)),
      ],
    });

    built.push({
      title: "Operator queues",
      note: "Open work waiting on a person. These are counts, not health: a large queue is a workload signal, not a fault.",
      checks: [
        count("Reports open", observations.reportsOpen ?? { status: "available", value: workQueues.reportsOpen }),
        count("Appeals open", observations.appealsOpen ?? { status: "available", value: workQueues.appealsOpen }),
        count("Bug reports open", observations.bugReportsOpen ?? { status: "available", value: workQueues.bugReportsOpen }),
      ],
    });

    built.push({
      title: "Authentication (last 24h)",
      checks: [
        count("Active privileged sessions", observations.activeSessions),
        count("…mod", observations.sessionsByTier, { select: (value) => value?.mod }),
        count("…admin", observations.sessionsByTier, { select: (value) => value?.admin }),
        count("…root", observations.sessionsByTier, { select: (value) => value?.root }),
        count("Logins succeeded", observations.loginSuccessLast24h),
        count("Logins failed", observations.loginFailedLast24h),
        count("Permission denied (last hour)", observations.permissionDeniedLastHour),
      ],
    });

    built.push({
      title: "Reservations",
      checks: [
        count("Reserved", observations.reservations ?? { status: "available", value: reservations }, { select: (value) => value?.reserved }),
        count("Claimed", observations.reservations ?? { status: "available", value: reservations }, { select: (value) => value?.claimed }),
        count("Released", observations.reservations ?? { status: "available", value: reservations }, { select: (value) => value?.released }),
        count("Expired", observations.reservations ?? { status: "available", value: reservations }, { select: (value) => value?.expired }),
        count("Cancelled", observations.reservations ?? { status: "available", value: reservations }, { select: (value) => value?.cancelled }),
        count("Confirmation emails pending", observations.confirmationEmailsPending ?? { status: "available", value: reservationReadiness.confirmationsPending }),
        count("Reopen invites pending", observations.reopenInvitesPending ?? { status: "available", value: reservationReadiness.reopenPending }),
      ],
    });

    built.push({
      title: "Backer codes",
      checks: ["active", "reserved", "redeemed", "revoked", "expired"].map((key) => count(
        key.charAt(0).toUpperCase() + key.slice(1),
        observations.backerCodes ?? { status: "available", value: backer },
        { select: (value) => value?.[key] },
      )),
    });

    return built;
  }, [snapshot]);

  const summary = useMemo(() => (groups.length ? rollUp(groups) : null), [groups]);

  const degradedReasons = snapshot?.protections?.degradedReasons;

  return (
    <section className="screen-panel screen-panel--system">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Admin + root</p>
          <h1>Platform Readiness</h1>
        </div>
        <div className="inline-actions">
          <button type="button" className="button button--ghost" onClick={load} disabled={loading}>
            {loading ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      </div>

      {error ? <div className="inline-error" role="alert">{error}</div> : null}
      {loading && !snapshot ? <div className="empty-state">Loading snapshot…</div> : null}

      {snapshot && summary ? (
        <>
          {/* THE VERDICT. There was none: forty-five equally weighted rows and
              no answer to the question the screen is named after. */}
          <div className={`readiness-verdict readiness-verdict--${summary.verdict}`} role="status">
            <div className="readiness-verdict__headline">
              <StatusBadge tone={summary.tone}>{summary.headline}</StatusBadge>
              <p>{summary.detail}</p>
            </div>
            <dl className="readiness-verdict__counts">
              {[["failed", "Failed"], ["degraded", "Degraded"], ["unknown", "Could not run"], ["ok", "Passed"]].map(([key, label]) => (
                <div key={key} className={`readiness-verdict__count readiness-verdict__count--${key}`}>
                  <dt>{label}</dt>
                  <dd>{summary.counts[key] || 0}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="readiness-controls">
            <button
              type="button"
              className={`button ${attentionOnly ? "button--accent" : "button--secondary"}`}
              onClick={() => setAttentionOnly((current) => !current)}
              aria-pressed={attentionOnly}
              disabled={summary.attention === 0 && !attentionOnly}
            >
              {attentionOnly ? "Showing what needs attention" : `Show only what needs attention (${summary.attention})`}
            </button>
            <PortalTime className="readiness-controls__time" value={snapshot.generatedAt || snapshot.at} relative absentLabel="" />
          </div>

          {attentionOnly && summary.attention === 0 ? (
            <div className="empty-state">Every check passed. Nothing needs attention.</div>
          ) : null}

          {/* The server states these as the same internal enums; they go through
              the same vocabulary as the rows, so the reason a mode is degraded
              is readable without knowing the token set. */}
          {Array.isArray(degradedReasons) && degradedReasons.length ? (
            <div className="inline-hint inline-hint--warning">
              <strong>Degraded because:</strong>{" "}
              {degradedReasons.map((reason, index) => {
                const described = describeProtection(reason);
                return (
                  <span key={reason}>
                    {index > 0 ? "; " : ""}
                    <span title={described.detail}>{described.text}</span>
                    {described.detail ? <span className="muted"> — {described.detail}</span> : null}
                  </span>
                );
              })}
            </div>
          ) : null}

          <div className="readiness-groups">
            {groups.map((group) => (
              <CheckGroup key={group.title} group={group} filtered={attentionOnly} />
            ))}
          </div>

          {canReap || canCleanupAuth ? (
            <div className="readiness-maintenance">
              <h2 className="section-subheading">Maintenance operations</h2>
              {canReap ? <ReapEmbedJobsPanel onAfterRun={load} /> : null}
              {canCleanupAuth ? <CleanupAuthOnboardingPanel onAfterRun={load} /> : null}
            </div>
          ) : null}
        </>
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
        {/* F-34 — the destructive control was `button--accent`, the loudest weight
            in the portal, while the safe rehearsal was a dim ghost. Reversed: the
            rehearsal is the ordinary action and the write carries the danger
            weight and its marker. */}
        <button type="button" className="button button--secondary" onClick={() => run(true)} disabled={busy}>Dry run</button>
        <button type="button" className="button button--danger" onClick={() => run(false)} disabled={busy}>Execute</button>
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
        {/* F-34 — the destructive control was `button--accent`, the loudest weight
            in the portal, while the safe rehearsal was a dim ghost. Reversed: the
            rehearsal is the ordinary action and the write carries the danger
            weight and its marker. */}
        <button type="button" className="button button--secondary" onClick={() => run(true)} disabled={busy}>Dry run</button>
        <button type="button" className="button button--danger" onClick={() => run(false)} disabled={busy}>Execute</button>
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
