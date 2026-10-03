import { useCallback, useEffect, useMemo, useState } from "react";
import { KeyRound, LogOut, ShieldCheck } from "lucide-react";
import toast from "react-hot-toast";
import axios from "../../../axios.jsx";
import SettingsSectionCard from "./SettingsSectionCard.jsx";
import SettingsRow from "./SettingsRow.jsx";

/**
 * Sessions and password.
 *
 * This card used to be a single Log Out button that ended only the session you
 * were sitting in. There was no way to see who else was signed in, no way to
 * remove them, and no way to change a password at all.
 */

function formatWhen(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  const diffMs = Date.now() - date.getTime();
  const minutes = Math.round(diffMs / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return date.toLocaleDateString();
}

function PasswordChangeForm() {
  const [open, setOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const reset = useCallback(() => {
    setOpen(false);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setError("");
  }, []);

  const submit = useCallback(async () => {
    setError("");
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("The two new passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const res = await axios.post("/rora/main/account/change-password", {
        currentPassword,
        newPassword,
      });
      const revoked = Number(res?.data?.revokedSessions || 0);
      toast.success(
        revoked > 0
          ? `Password updated. ${revoked} other session${revoked === 1 ? "" : "s"} ended.`
          : "Password updated.",
      );
      reset();
    } catch (err) {
      const message = err?.response?.data?.message || "Failed to change your password.";
      setError(message);
    } finally {
      setBusy(false);
    }
  }, [currentPassword, newPassword, confirmPassword, reset]);

  if (!open) {
    return (
      <button type="button" className="main-settings-connected-btn" onClick={() => setOpen(true)}>
        Change password
      </button>
    );
  }

  return (
    <div className="main-settings-password-form">
      <input
        type="password"
        className="main-settings-text-input"
        placeholder="Current password"
        aria-label="Current password"
        autoComplete="current-password"
        value={currentPassword}
        disabled={busy}
        onChange={(e) => setCurrentPassword(e.target.value)}
      />
      <input
        type="password"
        className="main-settings-text-input"
        placeholder="New password"
        aria-label="New password"
        autoComplete="new-password"
        value={newPassword}
        disabled={busy}
        onChange={(e) => setNewPassword(e.target.value)}
      />
      <input
        type="password"
        className="main-settings-text-input"
        placeholder="Confirm new password"
        aria-label="Confirm new password"
        autoComplete="new-password"
        value={confirmPassword}
        disabled={busy}
        onChange={(e) => setConfirmPassword(e.target.value)}
      />
      {error ? <p className="main-settings-inline-error">{error}</p> : null}
      <p className="main-settings-connected-note">
        Changing your password signs you out everywhere else.
      </p>
      <div className="main-settings-password-actions">
        <button
          type="button"
          className="main-settings-connected-btn"
          disabled={busy || !currentPassword || !newPassword}
          onClick={submit}
        >
          {busy ? "Saving…" : "Update password"}
        </button>
        <button type="button" className="main-settings-session-btn" disabled={busy} onClick={reset}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/**
 * Email second factor.
 *
 * Enable is two steps on purpose — the code proves the address actually
 * reaches you BEFORE the flag flips, so turning it on cannot lock you out.
 * Disable asks for the password, or anyone at an unlocked signed-in browser
 * could remove the factor meant to stop exactly that.
 */
function TwoFactorControl({ enabled, onChanged }) {
  const [step, setStep] = useState("idle"); // idle | code | password
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const reset = useCallback(() => {
    setStep("idle"); setCode(""); setPassword(""); setError("");
  }, []);

  const sendCode = useCallback(async () => {
    setBusy(true); setError("");
    try {
      await axios.post("/rora/main/account/2fa/enable");
      toast.success("Code sent to your email.");
      setStep("code");
    } catch (err) {
      setError(err?.response?.data?.message || "Could not send a code.");
    } finally { setBusy(false); }
  }, []);

  const confirm = useCallback(async () => {
    setBusy(true); setError("");
    try {
      await axios.post("/rora/main/account/2fa/confirm", { code: code.trim() });
      toast.success("Two-factor authentication is on.");
      reset(); onChanged(true);
    } catch (err) {
      setError(err?.response?.data?.message || "That code did not work.");
    } finally { setBusy(false); }
  }, [code, reset, onChanged]);

  const disable = useCallback(async () => {
    setBusy(true); setError("");
    try {
      await axios.post("/rora/main/account/2fa/disable", { password });
      toast.success("Two-factor authentication is off.");
      reset(); onChanged(false);
    } catch (err) {
      setError(err?.response?.data?.message || "Could not turn it off.");
    } finally { setBusy(false); }
  }, [password, reset, onChanged]);

  if (step === "code") {
    return (
      <div className="main-settings-password-form">
        <input
          className="main-settings-text-input"
          inputMode="numeric"
          maxLength={6}
          placeholder="6-digit code"
          autoComplete="one-time-code"
          value={code}
          disabled={busy}
          onChange={(e) => { setCode(e.target.value.replace(/\D/g, "")); setError(""); }}
        />
        {error ? <p className="main-settings-inline-error">{error}</p> : null}
        <div className="main-settings-password-actions">
          <button type="button" className="main-settings-connected-btn" disabled={busy || code.length !== 6} onClick={confirm}>
            {busy ? "Verifying…" : "Turn on"}
          </button>
          <button type="button" className="main-settings-session-btn" disabled={busy} onClick={reset}>Cancel</button>
        </div>
      </div>
    );
  }

  if (step === "password") {
    return (
      <div className="main-settings-password-form">
        <input
          type="password"
          className="main-settings-text-input"
          placeholder="Your password"
          autoComplete="current-password"
          value={password}
          disabled={busy}
          onChange={(e) => { setPassword(e.target.value); setError(""); }}
        />
        {error ? <p className="main-settings-inline-error">{error}</p> : null}
        <div className="main-settings-password-actions">
          <button type="button" className="main-settings-connected-btn" disabled={busy || !password} onClick={disable}>
            {busy ? "Turning off…" : "Turn off"}
          </button>
          <button type="button" className="main-settings-session-btn" disabled={busy} onClick={reset}>Cancel</button>
        </div>
      </div>
    );
  }

  return (
    <div className="main-settings-digest-row">
      <span className="main-settings-digest-state">{enabled ? "On" : "Off"}</span>
      <button
        type="button"
        className="main-settings-connected-btn"
        disabled={busy}
        onClick={() => (enabled ? setStep("password") : sendCode())}
      >
        <KeyRound size={14} />
        <span>{enabled ? "Turn off" : busy ? "Sending…" : "Turn on"}</span>
      </button>
    </div>
  );
}

export default function SettingsSessionSection({ innerRef, sectionKey, onLogout, disabled = false, twoFactorEnabled = false, onTwoFactorChanged }) {
  const [twoFactor, setTwoFactor] = useState(twoFactorEnabled === true);
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busySessionId, setBusySessionId] = useState("");
  const [revokingOthers, setRevokingOthers] = useState(false);
  const [selectedSessionId, setSelectedSessionId] = useState("all");

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await axios.get("/rora/main/account/sessions");
      setSessions(Array.isArray(res?.data?.sessions) ? res.data.sessions : []);
    } catch (err) {
      setLoadError(err?.response?.data?.message || "Failed to load your sessions.");
      setSessions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => { setTwoFactor(twoFactorEnabled === true); }, [twoFactorEnabled]);

  const revokeOne = useCallback(async (sessionId) => {
    setBusySessionId(sessionId);
    try {
      await axios.delete(`/rora/main/account/sessions/${encodeURIComponent(sessionId)}`);
      toast.success("Session ended.");
      await load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to end that session.");
    } finally {
      setBusySessionId("");
    }
  }, [load]);

  const revokeOthers = useCallback(async () => {
    setRevokingOthers(true);
    try {
      const res = await axios.post("/rora/main/account/sessions/revoke-others");
      toast.success(res?.data?.message || "Other sessions ended.");
      await load();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to end your other sessions.");
    } finally {
      setRevokingOthers(false);
    }
  }, [load]);

  const otherSessions = useMemo(() => sessions.filter((session) => !session.current), [sessions]);
  const otherCount = otherSessions.length;
  const selectedSession = otherSessions.find((session) => String(session.id) === selectedSessionId) || null;
  const selectedSessionDetail = selectedSession ? [
    selectedSession.network,
    formatWhen(selectedSession.lastActiveAt) ? `active ${formatWhen(selectedSession.lastActiveAt)}` : null,
    formatWhen(selectedSession.signedInAt) ? `signed in ${formatWhen(selectedSession.signedInAt)}` : null,
  ].filter(Boolean).join(" · ") : "";

  useEffect(() => {
    if (selectedSessionId === "all") return;
    if (!otherSessions.some((session) => String(session.id) === selectedSessionId)) {
      setSelectedSessionId("all");
    }
  }, [otherSessions, selectedSessionId]);

  const endSelectedSessions = useCallback(() => {
    if (selectedSessionId === "all") return revokeOthers();
    return revokeOne(selectedSessionId);
  }, [revokeOne, revokeOthers, selectedSessionId]);

  return (
    <SettingsSectionCard
      id="settings-session"
      sectionKey={sectionKey}
      title="Sessions & Password"
      description="Everywhere your account is signed in, and the password that protects it."
      innerRef={innerRef}
    >
      <SettingsRow
        label="Two-factor authentication"
        description="Ask for an emailed code as well as your password when you sign in."
      >
        <TwoFactorControl
          enabled={twoFactor}
          onChanged={(next) => {
            setTwoFactor(next);
            if (typeof onTwoFactorChanged === "function") onTwoFactorChanged(next);
          }}
        />
      </SettingsRow>

      <SettingsRow
        label="Password"
        description="Used to sign in with your email or username."
      >
        <PasswordChangeForm />
      </SettingsRow>

      <SettingsRow
        label="Signed in devices"
        description={otherCount > 0
          ? `Your account is open on ${otherCount + 1} devices.`
          : "Your account is only open here."}
        helper={loadError || ""}
      >
        <div className="main-settings-action-box main-settings-session-action-box">
          {loading ? (
            <p className="main-settings-connected-note">Loading…</p>
          ) : sessions.length === 0 ? (
            <p className="main-settings-connected-note">No active sessions found.</p>
          ) : otherSessions.length === 0 ? (
            <p className="main-settings-connected-note">Only this device is signed in.</p>
          ) : (
            <>
              <div className="main-settings-action-box-controls">
                <select
                  className="main-settings-select"
                  value={selectedSessionId}
                  onChange={(event) => setSelectedSessionId(event.target.value)}
                  aria-label="Choose sessions to end"
                >
                  <option value="all">All other sessions ({otherSessions.length})</option>
                  {otherSessions.map((session) => (
                    <option key={session.id} value={session.id}>
                      {session.label}{session.network ? ` — ${session.network}` : ""}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="main-settings-connected-btn"
                  disabled={revokingOthers || Boolean(busySessionId)}
                  onClick={endSelectedSessions}
                >
                  <ShieldCheck size={14} />
                  <span>{revokingOthers || busySessionId ? "Ending…" : selectedSessionId === "all" ? "End all sessions" : "End session"}</span>
                </button>
              </div>
              <p className="main-settings-action-box-summary">
                {selectedSession
                  ? `${selectedSession.label}${selectedSessionDetail ? ` · ${selectedSessionDetail}` : ""}`
                  : `Ends ${otherSessions.length} session${otherSessions.length === 1 ? "" : "s"} and keeps this device signed in.`}
              </p>
            </>
          )}
        </div>
      </SettingsRow>

      <SettingsRow label="Sign out" description="Log out from this device.">
        <button
          type="button"
          className="main-settings-session-btn"
          disabled={disabled}
          onClick={onLogout}
        >
          <LogOut size={14} />
          <span>Log Out</span>
        </button>
      </SettingsRow>
    </SettingsSectionCard>
  );
}
