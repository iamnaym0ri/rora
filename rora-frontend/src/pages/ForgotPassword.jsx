import { useCallback, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Eye, EyeOff } from "lucide-react";
import toast from "react-hot-toast";
import axios from "../axios.jsx";
import { useAuth } from "../useAuth.js";
import AuthShell from "./auth/AuthShell.jsx";
import { signInAfterPasswordReset } from "./auth/passwordResetSignIn.js";
import { inAddAccountFlow, withAddAccount } from "../platform/accountSwitch.js";
import { fromScreen, stepBackTo } from "../platform/addAccountGestures.js";

/**
 * Password recovery.
 *
 * Until now Rora had none: a user who forgot their password was locked out
 * permanently, with no route back into their account.
 *
 * Two steps, mirroring the email-change flow so the whole product asks for a
 * six-digit code the same way. Its own page rather than a modal on Login,
 * because someone who is locked out needs a URL they can reach directly.
 */
export default function ForgotPassword() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, login } = useAuth();
  // #2744 (owner, 24 Nov): "Back to log in" pushed a new Log in on top of this page, so Back from that Log in came here
  // again, forever. Opened from Log in, it steps back to it; else it opens Log in (keeping an add-account flow) with a
  // note that it came from here, so Log in's "Forgot password?" steps back in turn.
  const loginPath = withAddAccount("/login", { adding: inAddAccountFlow(location, user) });
  const [step, setStep] = useState("request"); // request | reset
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const requestCode = useCallback(async (event) => {
    event.preventDefault();
    setError("");
    const trimmed = email.trim().toLowerCase();
    if (!trimmed) {
      setError("Enter the email on your account.");
      return;
    }

    setBusy(true);
    try {
      const res = await axios.post("/rora/main/auth/password/forgot", { email: trimmed });
      // The server answers identically whether or not the account exists, so
      // this screen must not imply the address was found.
      setNotice(res?.data?.message || "If that email has an account, a reset code is on its way.");
      setStep("reset");
    } catch (err) {
      setError(err?.response?.data?.message || "Could not send a reset code. Try again.");
    } finally {
      setBusy(false);
    }
  }, [email]);

  const submitReset = useCallback(async (event) => {
    event.preventDefault();
    setError("");

    if (code.trim().length !== 6) {
      setError("Enter the 6-digit code from your email.");
      return;
    }
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("The two passwords do not match.");
      return;
    }

    const resetEmail = email.trim().toLowerCase();
    setBusy(true);
    try {
      await axios.post("/rora/main/auth/password/reset", {
        email: resetEmail,
        code: code.trim(),
        newPassword,
      });
    } catch (err) {
      setError(err?.response?.data?.message || "Could not reset your password.");
      setBusy(false);
      return;
    }

    // Release 2.2.17 (owner item 1): the reset worked, so sign in with the new password straight away.
    setSigningIn(true);
    const next = await signInAfterPasswordReset(login, resetEmail, newPassword);
    toast.success(next.notice);
    navigate(next.to, { replace: true });
  }, [email, code, newPassword, confirmPassword, navigate, login]);

  return (
    <AuthShell galaxy>
      <div className="auth-entry-card">
        <div className="auth-entry-header">
          <p className="auth-entry-kicker">Rora Main</p>
          <h1>Reset your password</h1>
        </div>

        {step === "request" ? (
          <>
            <p className="auth-entry-footer-copy">
              Enter the email on your account and we&apos;ll send a six-digit code.
            </p>

            <form className="auth-entry-form" onSubmit={requestCode}>
              <div className="auth-entry-field">
                <label htmlFor="forgot-email">Email</label>
                <input
                  id="forgot-email"
                  type="email"
                  value={email}
                  className={error ? "is-error" : ""}
                  onChange={(e) => { setEmail(e.target.value); setError(""); }}
                  autoComplete="email"
                  required
                />
                {error ? <p className="auth-entry-field-error">{error}</p> : null}
              </div>

              <button type="submit" className="auth-entry-submit" disabled={busy}>
                {busy ? (
                  <>
                    <span className="auth-entry-inline-spinner" aria-hidden="true" />
                    Sending...
                  </>
                ) : "Send reset code"}
              </button>
            </form>
          </>
        ) : (
          <>
            <p className="auth-entry-footer-copy">{notice}</p>

            <form className="auth-entry-form" onSubmit={submitReset}>
              <div className="auth-entry-field">
                <label htmlFor="forgot-code">6-digit code</label>
                <input
                  id="forgot-code"
                  inputMode="numeric"
                  maxLength={6}
                  value={code}
                  onChange={(e) => { setCode(e.target.value.replace(/\D/g, "")); setError(""); }}
                  autoComplete="one-time-code"
                  required
                />
              </div>

              <div className="auth-entry-field">
                <label htmlFor="forgot-password">New password</label>
                <div className="auth-entry-password-shell">
                  <input
                    id="forgot-password"
                    type={passwordVisible ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => { setNewPassword(e.target.value); setError(""); }}
                    autoComplete="new-password"
                    required
                  />
                  <button
                    type="button"
                    className="auth-entry-password-toggle"
                    onClick={() => setPasswordVisible((prev) => !prev)}
                    aria-label={passwordVisible ? "Hide password" : "Show password"}
                    aria-pressed={passwordVisible}
                  >
                    {passwordVisible ? <EyeOff size={15} strokeWidth={2} /> : <Eye size={15} strokeWidth={2} />}
                  </button>
                </div>
              </div>

              <div className="auth-entry-field">
                <label htmlFor="forgot-confirm">Confirm new password</label>
                <input
                  id="forgot-confirm"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => { setConfirmPassword(e.target.value); setError(""); }}
                  autoComplete="new-password"
                  required
                />
                {error ? <p className="auth-entry-field-error">{error}</p> : null}
              </div>

              <p className="auth-entry-footer-copy">
                Resetting signs you out on every device.
              </p>

              <button type="submit" className="auth-entry-submit" disabled={busy}>
                {busy ? (
                  <>
                    <span className="auth-entry-inline-spinner" aria-hidden="true" />
                    {signingIn ? "Signing in..." : "Resetting..."}
                  </>
                ) : "Reset password"}
              </button>

              <button
                type="button"
                className="auth-entry-secondary-btn"
                disabled={busy}
                onClick={() => { setStep("request"); setCode(""); setError(""); }}
              >
                Use a different email
              </button>
            </form>
          </>
        )}
        <p className="auth-entry-footer-copy">
          Remembered it?{" "}
          <Link
            to={loginPath}
            state={fromScreen("forgot")}
            className="auth-entry-link"
            onClick={(event) => { stepBackTo(event, location.state, "login", navigate); }}
          >
            Back to log in
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
