import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import axios from "../axios.jsx";
import { useAuth } from "../useAuth.js";
import { validateUsername } from "../main/utils/usernamePolicy.js";
import { buildBackendUrl } from "../main/utils/backendUrl.js";
import { AUTH_PROVIDER_FLAGS } from "../main/utils/authProviders.js";
import AuthShell from "./auth/AuthShell.jsx";

/**
 * OAuth verification checklist:
 * - Login/Register OAuth buttons must use `/rora/main/auth/{provider}/start`.
 * - Settings connect buttons must use `/rora/main/auth/connect/{provider}/start`.
 * - Backend OAUTH_REDIRECT_* envs should be absolute frontend URLs.
 * - Frontend backend origin (VITE_BACKEND_URL) must match callback backend origin.
 */
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeCode(value) {
  return String(value || "").replace(/\D+/g, "").slice(0, 6);
}

export default function Register() {
  const navigate = useNavigate();
  const { setAuthedUser, refreshUser } = useAuth();

  const [step, setStep] = useState(1);
  const [signupToken, setSignupToken] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [tokenExpired, setTokenExpired] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [skipStepNotice, setSkipStepNotice] = useState("");
  const [busy, setBusy] = useState({
    start: false,
    verify: false,
    resend: false,
    complete: false,
    oauth: "",
  });

  const [stepOneErrors, setStepOneErrors] = useState({
    email: "",
    password: "",
    confirm: "",
    form: "",
  });
  const [stepTwoErrors, setStepTwoErrors] = useState({
    code: "",
    form: "",
  });
  const [stepThreeErrors, setStepThreeErrors] = useState({
    username: "",
    form: "",
  });
  const visibleProviders = useMemo(() => {
    const providers = [];
    if (AUTH_PROVIDER_FLAGS.discord) providers.push("discord");
    if (AUTH_PROVIDER_FLAGS.google) providers.push("google");
    return providers;
  }, []);

  const resetErrors = () => {
    setStepOneErrors({ email: "", password: "", confirm: "", form: "" });
    setStepTwoErrors({ code: "", form: "" });
    setStepThreeErrors({ username: "", form: "" });
  };

  const startOver = ({ clearCredentials = false } = {}) => {
    setStep(1);
    setSignupToken("");
    setVerificationCode("");
    setUsername("");
    setDisplayName("");
    setTokenExpired(false);
    setStatusText("");
    setSkipStepNotice("");
    resetErrors();
    if (clearCredentials) {
      setEmail("");
      setPassword("");
      setConfirmPassword("");
    }
  };

  const withBusy = async (key, fn) => {
    setBusy((prev) => ({ ...prev, [key]: true }));
    try {
      await fn();
    } finally {
      setBusy((prev) => ({ ...prev, [key]: false }));
    }
  };

  const startOAuth = (provider) => {
    setBusy((prev) => ({ ...prev, oauth: provider }));
    window.location.href = buildBackendUrl(`/rora/main/auth/${provider}/start`);
  };

  const handleStepOneSubmit = async (event) => {
    event.preventDefault();
    if (busy.start) return;

    const trimmedEmail = String(email || "").trim().toLowerCase();
    const nextErrors = { email: "", password: "", confirm: "", form: "" };

    if (!EMAIL_REGEX.test(trimmedEmail)) {
      nextErrors.email = "Enter a valid email address.";
    }
    if (String(password || "").length < 8) {
      nextErrors.password = "Password must be at least 8 characters.";
    }
    if (password !== confirmPassword) {
      nextErrors.confirm = "Passwords do not match.";
    }

    if (nextErrors.email || nextErrors.password || nextErrors.confirm) {
      setStepOneErrors(nextErrors);
      return;
    }

    await withBusy("start", async () => {
      setStepOneErrors({ email: "", password: "", confirm: "", form: "" });
      setStatusText("");
      setTokenExpired(false);
      setSkipStepNotice("");

      try {
        const response = await axios.post(
          "/rora/main/auth/signup/start",
          { email: trimmedEmail, password },
          { withCredentials: true }
        );
        const token = String(response?.data?.signupToken || "").trim();
        if (!token) {
          setStepOneErrors((prev) => ({ ...prev, form: "Signup session could not be created. Please try again." }));
          return;
        }

        setSignupToken(token);
        setEmail(trimmedEmail);
        setStep(2);
        setVerificationCode("");
        setStatusText("Verification code sent. Check your email.");
      } catch (error) {
        const code = String(error?.response?.data?.code || "").trim();
        const message = String(error?.response?.data?.message || "Unable to start signup right now.");

        if (code === "email_taken" || code === "invalid_email") {
          setStepOneErrors((prev) => ({ ...prev, email: message }));
          return;
        }
        if (code === "invalid_password" || code === "invalid_password_length") {
          setStepOneErrors((prev) => ({ ...prev, password: message }));
          return;
        }
        if (code === "rate_limited") {
          setStepOneErrors((prev) => ({ ...prev, form: message }));
          return;
        }
        if (code === "email_sender_not_configured") {
          setStepOneErrors((prev) => ({ ...prev, form: "Signup is temporarily unavailable. Please try again later." }));
          return;
        }

        setStepOneErrors((prev) => ({ ...prev, form: message }));
        toast.error(message);
      }
    });
  };

  const handleVerifySubmit = async (event) => {
    event.preventDefault();
    if (busy.verify) return;

    if (!signupToken) {
      setSkipStepNotice("Please complete Step 1 before verification.");
      setStepTwoErrors({ code: "", form: "Signup session missing. Start over." });
      return;
    }

    const code = normalizeCode(verificationCode);
    if (code.length !== 6) {
      setStepTwoErrors({ code: "Enter the 6-digit code from your email.", form: "" });
      return;
    }

    await withBusy("verify", async () => {
      setStepTwoErrors({ code: "", form: "" });
      setStatusText("");
      setSkipStepNotice("");

      try {
        await axios.post(
          "/rora/main/auth/signup/verify-email",
          { signupToken, code },
          { withCredentials: true }
        );
        setStep(3);
        setTokenExpired(false);
        setStatusText("Email verified. Finish your profile.");
      } catch (error) {
        const payload = error?.response?.data || {};
        const codeKey = String(payload?.code || "").trim();
        const message = String(payload?.message || "Unable to verify code.");
        const attemptsRemaining = Number(payload?.attemptsRemaining);

        if (codeKey === "code_invalid") {
          const attemptsText = Number.isFinite(attemptsRemaining)
            ? ` (${Math.max(0, attemptsRemaining)} attempts left)`
            : "";
          setStepTwoErrors({ code: `${message}${attemptsText}`, form: "" });
          return;
        }
        if (codeKey === "code_invalid_locked") {
          setStepTwoErrors({ code: message, form: "" });
          return;
        }
        if (codeKey === "token_expired" || codeKey === "code_expired" || codeKey === "token_not_found") {
          setTokenExpired(true);
          setStepTwoErrors({ code: "", form: "Signup session expired. Please start over." });
          return;
        }

        setStepTwoErrors({ code: "", form: message });
        toast.error(message);
      }
    });
  };

  const handleResendCode = async () => {
    if (busy.resend || busy.start) return;

    const trimmedEmail = String(email || "").trim().toLowerCase();
    if (!trimmedEmail || !password) {
      setSkipStepNotice("Please complete Step 1 before requesting a new code.");
      setStepTwoErrors({ code: "", form: "Missing signup details. Start over." });
      return;
    }

    await withBusy("resend", async () => {
      setStepTwoErrors({ code: "", form: "" });
      setStatusText("");
      setSkipStepNotice("");

      try {
        const response = await axios.post(
          "/rora/main/auth/signup/start",
          { email: trimmedEmail, password },
          { withCredentials: true }
        );
        const nextToken = String(response?.data?.signupToken || "").trim();
        if (nextToken) {
          setSignupToken(nextToken);
        }
        setVerificationCode("");
        setTokenExpired(false);
        setStatusText("A new verification code was sent.");
      } catch (error) {
        const message = String(error?.response?.data?.message || "Unable to resend verification code.");
        setStepTwoErrors({ code: "", form: message });
      }
    });
  };

  const handleStepThreeSubmit = async (event) => {
    event.preventDefault();
    if (busy.complete) return;

    const usernameCheck = validateUsername(String(username || ""));
    if (!usernameCheck.ok) {
      setStepThreeErrors({ username: usernameCheck.message, form: "" });
      return;
    }

    if (!signupToken) {
      setSkipStepNotice("Please verify your email code before profile setup.");
      setStepThreeErrors({ username: "", form: "Signup session missing. Start over." });
      return;
    }

    await withBusy("complete", async () => {
      setStepThreeErrors({ username: "", form: "" });
      setStatusText("");
      setSkipStepNotice("");

      try {
        const response = await axios.post(
          "/rora/main/auth/signup/complete-profile",
          {
            signupToken,
            username: String(username || "").trim(),
            name: String(displayName || "").trim() || null,
          },
          { withCredentials: true }
        );

        const nextUser = response?.data?.user;
        if (nextUser && typeof nextUser === "object") {
          setAuthedUser(nextUser, "signup");
        }
        await refreshUser({ clearOnError: false, source: "signup" });
        navigate("/app", { replace: true });
      } catch (error) {
        const code = String(error?.response?.data?.code || "").trim();
        const message = String(error?.response?.data?.message || "Unable to complete signup.");

        if (code === "username_taken" || code.startsWith("invalid_username_")) {
          setStepThreeErrors({ username: message, form: "" });
          return;
        }
        if (code === "token_expired" || code === "token_not_found") {
          setTokenExpired(true);
          setStepThreeErrors({ username: "", form: "Signup session expired. Please start over." });
          return;
        }
        if (code === "email_taken") {
          setStepThreeErrors({ username: "", form: "That email is already in use. Start over and log in instead." });
          return;
        }

        setStepThreeErrors({ username: "", form: message });
        toast.error(message);
      }
    });
  };

  return (
    <AuthShell>
      <div className="auth-entry-card">
        <div className="auth-entry-header">
          <p className="auth-entry-kicker">Rora Main</p>
          <h1>Create Account</h1>
          <p>Step {step} of 3</p>
        </div>

        <div className="auth-entry-step-dots" aria-hidden="true">
          <span className={step >= 1 ? "is-on" : ""} />
          <span className={step >= 2 ? "is-on" : ""} />
          <span className={step >= 3 ? "is-on" : ""} />
        </div>

        {statusText ? <p className="auth-entry-alert is-neutral">{statusText}</p> : null}
        {skipStepNotice ? <p className="auth-entry-alert is-warning">{skipStepNotice}</p> : null}

        {step === 1 ? (
          <>
            {stepOneErrors.form ? <p className="auth-entry-alert is-error">{stepOneErrors.form}</p> : null}
            <form className="auth-entry-form" onSubmit={handleStepOneSubmit}>
              <div className="auth-entry-field">
                <label htmlFor="signup-email">Email</label>
                <input
                  id="signup-email"
                  type="email"
                  className={stepOneErrors.email ? "is-error" : ""}
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setStepOneErrors((prev) => ({ ...prev, email: "" }));
                  }}
                  autoComplete="email"
                  required
                />
                {stepOneErrors.email ? <p className="auth-entry-field-error">{stepOneErrors.email}</p> : null}
              </div>

              <div className="auth-entry-field">
                <label htmlFor="signup-password">Password</label>
                <input
                  id="signup-password"
                  type="password"
                  className={stepOneErrors.password ? "is-error" : ""}
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setStepOneErrors((prev) => ({ ...prev, password: "" }));
                  }}
                  autoComplete="new-password"
                  required
                />
                {stepOneErrors.password ? <p className="auth-entry-field-error">{stepOneErrors.password}</p> : null}
              </div>

              <div className="auth-entry-field">
                <label htmlFor="signup-confirm-password">Confirm Password</label>
                <input
                  id="signup-confirm-password"
                  type="password"
                  className={stepOneErrors.confirm ? "is-error" : ""}
                  value={confirmPassword}
                  onChange={(event) => {
                    setConfirmPassword(event.target.value);
                    setStepOneErrors((prev) => ({ ...prev, confirm: "" }));
                  }}
                  autoComplete="new-password"
                  required
                />
                {stepOneErrors.confirm ? <p className="auth-entry-field-error">{stepOneErrors.confirm}</p> : null}
              </div>

              <button type="submit" className="auth-entry-submit" disabled={busy.start}>
                {busy.start ? (
                  <>
                    <span className="auth-entry-inline-spinner" aria-hidden="true" />
                    Continuing...
                  </>
                ) : "Continue"}
              </button>
            </form>

            {visibleProviders.length > 0 ? (
              <>
                <div className="auth-entry-separator" role="separator" aria-label="Or continue with" />
                <div className="auth-entry-oauth-grid">
                  {visibleProviders.map((provider) => (
                    <button
                      key={provider}
                      type="button"
                      className="auth-entry-oauth-btn"
                      onClick={() => startOAuth(provider)}
                      disabled={busy.oauth === provider}
                    >
                      {busy.oauth === provider ? (
                        <>
                          <span className="auth-entry-inline-spinner" aria-hidden="true" />
                          Redirecting...
                        </>
                      ) : `Continue with ${provider === "discord" ? "Discord" : "Google"}`}
                    </button>
                  ))}
                </div>
              </>
            ) : null}
          </>
        ) : null}

        {step === 2 ? (
          <>
            {stepTwoErrors.form ? <p className="auth-entry-alert is-error">{stepTwoErrors.form}</p> : null}
            <form className="auth-entry-form" onSubmit={handleVerifySubmit}>
              <div className="auth-entry-field">
                <label htmlFor="signup-code">Verification Code</label>
                <input
                  id="signup-code"
                  type="text"
                  inputMode="numeric"
                  className={stepTwoErrors.code ? "is-error" : ""}
                  placeholder="6-digit code"
                  value={verificationCode}
                  onChange={(event) => {
                    setVerificationCode(normalizeCode(event.target.value));
                    setStepTwoErrors((prev) => ({ ...prev, code: "" }));
                  }}
                  required
                />
                {stepTwoErrors.code ? <p className="auth-entry-field-error">{stepTwoErrors.code}</p> : null}
              </div>

              <div className="auth-entry-inline-actions">
                <button type="submit" className="auth-entry-submit" disabled={busy.verify || tokenExpired}>
                  {busy.verify ? (
                    <>
                      <span className="auth-entry-inline-spinner" aria-hidden="true" />
                      Verifying...
                    </>
                  ) : "Verify"}
                </button>
                <button
                  type="button"
                  className="auth-entry-secondary-btn"
                  onClick={handleResendCode}
                  disabled={busy.resend}
                >
                  {busy.resend ? (
                    <>
                      <span className="auth-entry-inline-spinner" aria-hidden="true" />
                      Resending...
                    </>
                  ) : "Resend code"}
                </button>
                <button
                  type="button"
                  className="auth-entry-secondary-btn"
                  onClick={() => startOver({ clearCredentials: false })}
                >
                  Start over
                </button>
              </div>
            </form>
          </>
        ) : null}

        {step === 3 ? (
          <>
            {stepThreeErrors.form ? <p className="auth-entry-alert is-error">{stepThreeErrors.form}</p> : null}
            <form className="auth-entry-form" onSubmit={handleStepThreeSubmit}>
              <div className="auth-entry-field">
                <label htmlFor="signup-username">Username</label>
                <input
                  id="signup-username"
                  type="text"
                  className={stepThreeErrors.username ? "is-error" : ""}
                  value={username}
                  onChange={(event) => {
                    setUsername(event.target.value);
                    setStepThreeErrors((prev) => ({ ...prev, username: "" }));
                  }}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                />
                <p className="auth-entry-helper-copy">
                  3-30 chars. Letters, numbers, underscores, periods. Cannot start or end with a period.
                </p>
                {stepThreeErrors.username ? <p className="auth-entry-field-error">{stepThreeErrors.username}</p> : null}
              </div>

              <div className="auth-entry-field">
                <label htmlFor="signup-display-name">Display Name (optional)</label>
                <input
                  id="signup-display-name"
                  type="text"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                />
              </div>

              <div className="auth-entry-inline-actions">
                <button type="submit" className="auth-entry-submit" disabled={busy.complete || tokenExpired}>
                  {busy.complete ? (
                    <>
                      <span className="auth-entry-inline-spinner" aria-hidden="true" />
                      Finishing...
                    </>
                  ) : "Create account"}
                </button>
                <button
                  type="button"
                  className="auth-entry-secondary-btn"
                  onClick={() => startOver({ clearCredentials: false })}
                >
                  Start over
                </button>
              </div>
            </form>
          </>
        ) : null}

        {tokenExpired ? (
          <div className="auth-entry-expired-panel">
            <p>Signup session expired. Start over to request a new code.</p>
            <button type="button" className="auth-entry-secondary-btn" onClick={() => startOver({ clearCredentials: false })}>
              Start over
            </button>
          </div>
        ) : null}

        <p className="auth-entry-footer-copy">
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </div>
    </AuthShell>
  );
}
