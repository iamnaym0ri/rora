import { useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { useAuth } from "../useAuth.js";
import { buildBackendUrl, getBackendBaseUrl } from "../main/utils/backendUrl.js";
import { AUTH_PROVIDER_FLAGS } from "../main/utils/authProviders.js";
import AuthShell from "./auth/AuthShell.jsx";

/**
 * OAuth verification checklist:
 * - Login/Register OAuth buttons must use `/rora/main/auth/{provider}/start`.
 * - Settings connect buttons must use `/rora/main/auth/connect/{provider}/start`.
 * - Backend OAUTH_REDIRECT_* envs should be absolute frontend URLs.
 * - Frontend backend origin (VITE_BACKEND_URL) must match callback backend origin.
 */
function oauthQueryError(search) {
  const params = new URLSearchParams(search || "");
  const code = String(params.get("error") || "").trim().toLowerCase();

  if (code === "google_failed") return "Google login failed. Please try again.";
  if (code === "discord_failed") return "Discord login failed. Please try again.";
  if (code === "oauth_failed") return "OAuth login failed. Please try again.";
  return "";
}

function sessionQueryNotice(search) {
  const params = new URLSearchParams(search || "");
  const code = String(params.get("session") || "").trim().toLowerCase();
  if (code === "expired") return "Your session expired due to inactivity. Please log in again.";
  if (code === "true") return "Please log in to continue.";
  return "";
}

export default function Login() {
  const location = useLocation();
  const navigate = useNavigate();
  const { login, setAuthedUser, refreshUser } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [oauthBusy, setOauthBusy] = useState("");
  const [errors, setErrors] = useState({
    identifier: "",
    password: "",
    form: "",
  });

  const oauthError = useMemo(() => oauthQueryError(location.search), [location.search]);
  const sessionNotice = useMemo(() => sessionQueryNotice(location.search), [location.search]);
  const oauthDiagnostics = useMemo(() => ({
    backendOrigin: getBackendBaseUrl() || "(missing backend origin)",
    frontendOrigin: typeof window !== "undefined" ? String(window.location?.origin || "(unknown)") : "(unknown)",
  }), []);
  const visibleProviders = useMemo(() => {
    const providers = [];
    if (AUTH_PROVIDER_FLAGS.discord) providers.push("discord");
    if (AUTH_PROVIDER_FLAGS.google) providers.push("google");
    return providers;
  }, []);

  const clearFieldError = (field) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      return { ...prev, [field]: "" };
    });
  };

  const handleLoginSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setErrors({ identifier: "", password: "", form: "" });

    try {
      const result = await login(String(identifier || "").trim(), password, "login");
      if (result?.user && typeof result.user === "object") {
        setAuthedUser(result.user, "login");
      }
      await refreshUser({ clearOnError: false, source: "login" });
      navigate("/app", { replace: true });
    } catch (error) {
      const status = Number(error?.response?.status || 0);
      const message = String(error?.response?.data?.message || "Unable to log in right now.");

      if (status === 404) {
        setErrors((prev) => ({ ...prev, identifier: "No account found with that email or username." }));
      } else if (status === 401) {
        setErrors((prev) => ({ ...prev, password: "Incorrect password. Please try again." }));
      } else {
        setErrors((prev) => ({ ...prev, form: message }));
        toast.error(message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const startOAuth = (provider) => {
    setOauthBusy(provider);
    const url = buildBackendUrl(`/rora/main/auth/${provider}/start`);
    window.location.href = url;
  };

  return (
    <AuthShell>
      <div className="auth-entry-card">
        <div className="auth-entry-header">
          <p className="auth-entry-kicker">Rora Main</p>
          <h1>Log in</h1>
          <p>Use your account to continue to Main.</p>
        </div>
        <p className="auth-entry-session-note">
          OAuth debug: backend <code>{oauthDiagnostics.backendOrigin}</code> | frontend <code>{oauthDiagnostics.frontendOrigin}</code>
        </p>

        {sessionNotice ? <p className="auth-entry-session-note">{sessionNotice}</p> : null}
        {oauthError ? <p className="auth-entry-alert is-error">{oauthError}</p> : null}
        {errors.form ? <p className="auth-entry-alert is-error">{errors.form}</p> : null}

        <form className="auth-entry-form" onSubmit={handleLoginSubmit}>
          <div className="auth-entry-field">
            <label htmlFor="login-identifier">Email or Username</label>
            <input
              id="login-identifier"
              type="text"
              className={errors.identifier ? "is-error" : ""}
              value={identifier}
              onChange={(event) => {
                setIdentifier(event.target.value);
                clearFieldError("identifier");
              }}
              autoComplete="username"
              required
            />
            {errors.identifier ? <p className="auth-entry-field-error">{errors.identifier}</p> : null}
          </div>

          <div className="auth-entry-field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              className={errors.password ? "is-error" : ""}
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                clearFieldError("password");
              }}
              autoComplete="current-password"
              required
            />
            {errors.password ? <p className="auth-entry-field-error">{errors.password}</p> : null}
          </div>

          <button type="submit" className="auth-entry-submit" disabled={submitting}>
            {submitting ? (
              <>
                <span className="auth-entry-inline-spinner" aria-hidden="true" />
                Logging in...
              </>
            ) : "Log in"}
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
                  disabled={oauthBusy === provider}
                >
                  {oauthBusy === provider ? (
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

        <p className="auth-entry-footer-copy">
          New to Rora? <Link to="/register">Create account</Link>
        </p>
      </div>
    </AuthShell>
  );
}
