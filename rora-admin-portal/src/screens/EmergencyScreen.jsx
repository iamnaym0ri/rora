import { useEffect, useMemo, useState } from "react";
import EmergencyOverlay from "../components/EmergencyOverlay.jsx";
import StatusBadge from "../components/StatusBadge.jsx";
import PortalTime from "../components/PortalTime.jsx";
import { api } from "../lib/api.js";
import { obtainExecutionIntent } from "../lib/stepUp.js";
import LiveStatus from "../components/LiveStatus.jsx";
import PageHeading from "../components/PageHeading.jsx";
import { useLiveTopic } from "../portal/PortalLiveContext.jsx";

const FAILURE_LIMIT = 3;

function buildOverlayAction(kind, state) {
  if (kind === "writes-disabled") {
    return {
      key: "writes-disabled",
      endpoint: "/emergency/writes-disabled",
      title: "Activate Writes Disabled",
      effect: "This will disable all write operations platform-wide while keeping reads available.",
      confirmLabel: "Confirm and execute",
      ackLabel: "I understand this will disable all platform writes.",
      typedAckExpected: "DISABLE WRITES",
      reasonPlaceholder: "e.g. active incident containment",
      allowMessage: true,
      message: state?.message || "",
    };
  }

  if (kind === "full-lockdown") {
    return {
      key: "full-lockdown",
      endpoint: "/emergency/full-lockdown",
      title: "Activate Full Lockdown",
      effect: "This blocks all product traffic and all portal APIs except the exact Root recovery chain.",
      confirmLabel: "Confirm and execute",
      ackLabel: "I understand this will make the platform inaccessible to users.",
      typedAckExpected: "FULL LOCKDOWN",
      reasonPlaceholder: "e.g. severe platform integrity incident",
      allowMessage: true,
      message: state?.message || "",
    };
  }

  if (kind === "deactivate") {
    return {
      key: "deactivate",
      endpoint: "/emergency/deactivate",
      title: "Deactivate Emergency State",
      effect: "This will return the platform to normal operating mode.",
      confirmLabel: "Confirm and execute",
      ackLabel: "I understand this will restore normal platform access.",
      typedAckExpected: "DEACTIVATE EMERGENCY",
      reasonPlaceholder: "e.g. incident resolved",
      allowMessage: false,
      message: "",
    };
  }

  if (kind === "mass-revoke-sessions") {
    return {
      key: "mass-revoke-sessions",
      endpoint: "/emergency/mass-revoke-sessions",
      title: "Mass Revoke Privileged Sessions",
      effect: "This will immediately invalidate all active privileged sessions except your current session.",
      confirmLabel: "Confirm and execute",
      ackLabel: "I understand this will revoke all privileged sessions except my own.",
      typedAckExpected: "REVOKE SESSIONS",
      reasonPlaceholder: "e.g. privileged session hygiene reset",
      allowMessage: false,
      message: "",
    };
  }

  return null;
}

export default function EmergencyScreen() {
  const [currentState, setCurrentState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [overlayAction, setOverlayAction] = useState(null);
  const [overlayError, setOverlayError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [failuresByAction, setFailuresByAction] = useState({});

  async function loadEmergencyState() {
    setLoading(true);
    setError("");

    try {
      const payload = await api.get("/emergency/state");
      setCurrentState(payload?.state || null);
    } catch (loadError) {
      setError(loadError?.message || "Unable to load emergency controls.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadEmergencyState();
  }, []);

  const overlayLocked = useMemo(() => {
    if (!overlayAction) return false;
    return Number(failuresByAction[overlayAction.key] || 0) >= FAILURE_LIMIT;
  }, [failuresByAction, overlayAction]);

  async function handleOverlayExecute(form) {
    if (!overlayAction) return;

    setSubmitting(true);
    setOverlayError("");
    setNotice("");

    try {
      const approval = { typedAck: form.typedAck, reason: form.reason };
      const massRevoke = overlayAction.key === "mass-revoke-sessions";
      const state = overlayAction.key === "writes-disabled"
        ? "writes_disabled"
        : overlayAction.key === "full-lockdown" ? "full_lockdown" : "normal";
      const scope = massRevoke
        ? { target: "all_except_current", approval }
        : state === "normal"
          ? { state, approval }
          : { state, message: String(form.message || ""), approval };
      const intentToken = await obtainExecutionIntent({
        password: form.password,
        totpCode: form.totpCode,
        action: massRevoke ? "mass_session_revoke" : "platform_kill_switch",
        targetType: massRevoke ? "privileged_sessions" : "platform",
        targetId: massRevoke ? "all_except_current" : "emergency_state",
        scope,
      });

      const response = await api.post(overlayAction.endpoint, {
        intentToken,
        message: overlayAction.allowMessage ? form.message : undefined,
        reason: form.reason,
        typedAck: form.typedAck,
      });

      if (overlayAction.key === "mass-revoke-sessions") {
        setNotice("All active privileged sessions have been revoked.");
      } else {
        setCurrentState(response?.state || null);
        setNotice(`Emergency state updated to ${response?.state?.state || "normal"}.`);
      }

      setFailuresByAction((current) => ({
        ...current,
        [overlayAction.key]: 0,
      }));
      setOverlayAction(null);
      await loadEmergencyState();
    } catch (actionError) {
      if (actionError?.status === 401) {
        const nextFailures = Number(failuresByAction[overlayAction.key] || 0) + 1;
        setFailuresByAction((current) => ({
          ...current,
          [overlayAction.key]: nextFailures,
        }));

        if (nextFailures >= FAILURE_LIMIT) {
          // C-3 — this counter lives in this component's state and is cleared
          // by a page reload. It is a deliberate pause on repeated mistyping,
          // not a durable security lock, and it must not be described as one:
          // the real limits are the server's step-up attempt limiter and the
          // single-use execution intent.
          setOverlayError("Paused after three failed attempts. Reload the page to try again — this is a local pause, not a lockout; the server's own step-up limits still apply.");
        } else {
          setOverlayError("Step-up verification failed");
        }
      } else {
        setOverlayError(actionError?.message || "Unable to execute the emergency action.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  // R3 / F-21 — ONE STATE ROW, ATTRIBUTED TO THE SWITCH THAT SET IT.
  //
  // `currentState` is a single row describing the ONE emergency state in force.
  // Its `activated_at` and `message` were rendered inside both panels, so with
  // `state = full_lockdown` the Writes-Disabled panel showed the lockdown's
  // activation time beside its own INACTIVE badge — the operator reads that as
  // "writes disabled was activated at 14:02".
  //
  // Those facts now appear only under the switch that actually set them.
  const activeState = currentState?.state && currentState.state !== "normal" ? currentState.state : null;
  // A live invalidation refetches the authoritative state rather than trusting
  // the frame: the stream says "this changed", the endpoint says what it is now.
  useLiveTopic("emergency", () => { loadEmergencyState(); });

  const writesDisabledActive = activeState === "writes_disabled";
  const fullLockdownActive = activeState === "full_lockdown";

  // CONFIGURED vs EFFECTIVE. Full lockdown blocks writes as a consequence, so
  // the Writes-Disabled switch being unset does not mean writes are permitted.
  // Both facts are stated rather than collapsed into one badge.
  const writesBlockedByLockdown = fullLockdownActive;

  return (
    <section className="screen-panel screen-panel--emergency">
      <PageHeading>
        {/* R6 — an emergency state thrown by another root operator, on another
            instance, must not wait for this operator to press Refresh. */}
        <LiveStatus topic="emergency" />
      </PageHeading>

      {notice ? <div className="inline-success" role="status">{notice}</div> : null}
      {error ? <div className="inline-error" role="alert">{error}</div> : null}

      {/* PHASE 5, §81 + §82 — the four levels of response, named, so an operator
          reaching for a kill switch can see the three cheaper things first.
          §46 is why the list stops where it does: nothing on this screen is
          automatable, and nothing on it ever will be. */}
      <div className="emergency-panel">
        <h2>Before you reach for this</h2>
        <p className="screen-note">
          A platform-wide switch is the last of four levels, not the first. Each level below is reversible,
          narrower, and leaves more of Rora working than the one after it.
        </p>
        <ul className="control-plane-list">
          <li>
            <StatusBadge tone="neutral" outlined>LEVEL 1</StatusBadge>{" "}
            <strong>Pause a scheduler</strong>
            <code className="control-plane-reason">
              Operations → schedulers. Stops a background pass from starting. Nothing in flight is interrupted.
            </code>
          </li>
          <li>
            <StatusBadge tone="neutral" outlined>LEVEL 2</StatusBadge>{" "}
            <strong>Pause automation</strong>
            <code className="control-plane-reason">
              Automation → pause. Durable, survives a restart, reachable by a mod. Incidents keep being opened.
            </code>
          </li>
          <li>
            <StatusBadge tone="warning" outlined>LEVEL 3</StatusBadge>{" "}
            <strong>Contain one Verse</strong>
            <code className="control-plane-reason">
              Verses → containment. Restricts or quarantines a single community without touching anything its owner governs.
            </code>
          </li>
          <li>
            <StatusBadge tone="danger" outlined>LEVEL 4</StatusBadge>{" "}
            <strong>The platform-wide switches below</strong>
            <code className="control-plane-reason">
              Root only, step-up re-authenticated, and never automatable — no policy can reach them and none ever could.
            </code>
          </li>
        </ul>
        <p className="screen-note">
          Automation cannot obstruct recovery from any of these. It holds no capability that reaches the emergency
          controls, and deactivating an emergency does not consult it.
        </p>
      </div>

      <div className="emergency-stack">
        <div className="emergency-panel">
          <div className="emergency-panel__header">
            <div>
              <h2>Writes Disabled</h2>
              <p>Disables all write operations platform-wide. Reads remain available.</p>
            </div>
            <StatusBadge
              tone={writesDisabledActive ? "danger" : "accent"}
              explanation={writesDisabledActive
                ? "This switch is set. Every write is refused platform-wide."
                : writesBlockedByLockdown
                  ? "This switch is not set. Writes are refused anyway, as a consequence of Full Lockdown below."
                  : "This switch is not set."}
            >
              {writesDisabledActive ? "ACTIVE" : "INACTIVE"}
            </StatusBadge>
          </div>

          {/* Only the switch that set the state carries its facts. */}
          {writesDisabledActive ? (
            <div className="detail-meta-grid">
              <div>
                <span className="detail-meta-grid__label">Activated at</span>
                <span><PortalTime value={currentState.activated_at} seconds /></span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Message</span>
                <span>{currentState.message || "—"}</span>
              </div>
            </div>
          ) : writesBlockedByLockdown ? (
            <p className="inline-hint inline-hint--warning emergency-panel__consequence">
              <strong>Writes are already blocked</strong> by Full Lockdown, which is in force. Turning this
              switch on would not change what users experience; turning Full Lockdown off is what restores writes.
            </p>
          ) : (
            <p className="emergency-panel__idle">Never activated in the current state.</p>
          )}

          <div className="inline-actions">
            <button
              type="button"
              className={`button ${writesDisabledActive ? "button--ghost" : "button--danger"}`}
              onClick={() => setOverlayAction(buildOverlayAction(writesDisabledActive ? "deactivate" : "writes-disabled", currentState))}
              disabled={loading}
            >
              {writesDisabledActive ? "Deactivate" : "Activate"}
            </button>
          </div>
        </div>

        <div className="emergency-panel">
          <div className="emergency-panel__header">
            <div>
              <h2>Full Lockdown</h2>
              <p>Blocks all product traffic and portal operations except shell access, authentication, step-up/intent issuance, state inspection, and Root-only deactivation.</p>
            </div>
            <StatusBadge
              tone={fullLockdownActive ? "danger" : "accent"}
              explanation={fullLockdownActive
                ? "This switch is set. All product traffic and portal operations are blocked except the recovery path."
                : "This switch is not set."}
            >
              {fullLockdownActive ? "ACTIVE" : "INACTIVE"}
            </StatusBadge>
          </div>

          {fullLockdownActive ? (
            <div className="detail-meta-grid">
              <div>
                <span className="detail-meta-grid__label">Activated at</span>
                <span><PortalTime value={currentState.activated_at} seconds /></span>
              </div>
              <div>
                <span className="detail-meta-grid__label">Message</span>
                <span>{currentState.message || "—"}</span>
              </div>
            </div>
          ) : (
            <p className="emergency-panel__idle">Never activated in the current state.</p>
          )}

          <div className="inline-actions">
            <button
              type="button"
              className={`button ${fullLockdownActive ? "button--ghost" : "button--danger"}`}
              onClick={() => setOverlayAction(buildOverlayAction(fullLockdownActive ? "deactivate" : "full-lockdown", currentState))}
              disabled={loading}
            >
              {fullLockdownActive ? "Deactivate" : "Activate"}
            </button>
          </div>
        </div>

        <div className="emergency-panel">
          <div className="emergency-panel__header">
            <div>
              <h2>Mass Session Revocation</h2>
              <p>Immediately invalidates all active privileged sessions except your current session.</p>
            </div>
          </div>

          <div className="inline-actions">
            <button
              type="button"
              className="button button--danger"
              onClick={() => setOverlayAction(buildOverlayAction("mass-revoke-sessions", currentState))}
              disabled={loading}
            >
              Revoke all sessions
            </button>
          </div>
        </div>
      </div>

      <EmergencyOverlay
        action={overlayAction}
        error={overlayError}
        submitting={submitting}
        locked={overlayLocked}
        attempts={overlayAction ? Number(failuresByAction[overlayAction.key] || 0) : 0}
        onCancel={() => {
          setOverlayAction(null);
          setOverlayError("");
        }}
        onExecute={handleOverlayExecute}
      />
    </section>
  );
}
