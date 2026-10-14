import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { usePortal } from "../portal/PortalContext.jsx";
import PasswordInput from "../components/PasswordInput.jsx";
import { describeLoginFailure, LOGIN_ATTEMPTS_PAUSED } from "../lib/loginFailure.js";

export default function GateScreen() {
  const navigate = useNavigate();
  const { isAuthenticated, login, loginFailures, sessionCheckFailure, retrySessionCheck } = usePortal();
  const [form, setForm] = useState({
    username: "",
    password: "",
    totpCode: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [errorPulse, setErrorPulse] = useState(false);

  const locked = loginFailures >= 5;

  useEffect(() => {
    if (isAuthenticated) {
      navigate("/dashboard", { replace: true });
    }
  }, [isAuthenticated, navigate]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (locked) {
      setError(LOGIN_ATTEMPTS_PAUSED);
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      await login(form);
      navigate("/dashboard", { replace: true });
    } catch (error) {
      const failure = error?.loginFailure || describeLoginFailure(error);
      const nextFailures = loginFailures + (failure.credentialFailure ? 1 : 0);
      setError(nextFailures >= 5 ? LOGIN_ATTEMPTS_PAUSED : failure.message);
      setErrorPulse(true);
      window.setTimeout(() => setErrorPulse(false), 800);
    } finally {
      setSubmitting(false);
    }
  }

  if (sessionCheckFailure) {
    return (
      <div className="gate-screen">
        <div className="gate-screen__form">
          <div className="gate-screen__line is-error" aria-hidden="true" />
          <div className="gate-screen__copy">
            <p className="eyebrow">Restricted</p>
            <h1>Privileged Access</h1>
          </div>
          <div className="gate-screen__error" role="alert">{sessionCheckFailure.message}</div>
          <button type="button" className="button button--accent gate-screen__submit" onClick={retrySessionCheck}>
            Check session again
          </button>
          <p className="gate-screen__legal">Authorized personnel only.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="gate-screen">
      <form className="gate-screen__form" onSubmit={handleSubmit}>
        <div className={`gate-screen__line${errorPulse ? " is-error" : ""}`} aria-hidden="true" />
        <div className="gate-screen__copy">
          <p className="eyebrow">Restricted</p>
          <h1>Privileged Access</h1>
        </div>

        <label className="field">
          <span>Username</span>
          <input
            type="text"
            autoComplete="username"
            data-filled={form.username ? "true" : "false"}
            value={form.username}
            onChange={(event) => setForm((current) => ({ ...current, username: event.target.value }))}
            required
          />
        </label>

        <label className="field">
          <span>Password</span>
          <PasswordInput
            autoComplete="current-password"
            value={form.password}
            onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
            required
            inputProps={{ "data-filled": form.password ? "true" : "false" }}
          />
        </label>

        <label className="field">
          <span>TOTP Code</span>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            autoComplete="one-time-code"
            data-filled={form.totpCode ? "true" : "false"}
            value={form.totpCode}
            onChange={(event) => setForm((current) => ({ ...current, totpCode: event.target.value }))}
            required
          />
        </label>

        {error ? <div className="gate-screen__error">{error}</div> : null}

        <button type="submit" className="button button--accent gate-screen__submit" disabled={submitting || locked}>
          {submitting ? "Verifying…" : "Enter"}
        </button>

        <p className="gate-screen__legal">Authorized personnel only.</p>
      </form>
    </div>
  );
}
