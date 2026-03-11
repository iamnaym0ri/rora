import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import axios from "../axios.jsx";
import { useAuth } from "../useAuth.js";
import { validateUsername } from "../main/utils/usernamePolicy.js";
import { AUTH_PROVIDER_FLAGS } from "../main/utils/authProviders.js";
import AuthShell from "./auth/AuthShell.jsx";

function providerLabel(via) {
  const clean = String(via || "").trim().toLowerCase();
  if (clean === "google") return "Google";
  if (clean === "discord") return "Discord";
  return "OAuth";
}

export default function RegisterComplete() {
  const navigate = useNavigate();
  const location = useLocation();
  const { setAuthedUser, refreshUser } = useAuth();

  const search = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const token = String(search.get("token") || "").trim();
  const via = String(search.get("via") || "").trim().toLowerCase();
  const hasToken = !!token;
  const hiddenProviderFlow = via === "google" && !AUTH_PROVIDER_FLAGS.google;

  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({
    username: "",
    form: "",
  });

  useEffect(() => {
    if (hasToken) return undefined;
    const timer = window.setTimeout(() => {
      navigate("/register", { replace: true });
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [hasToken, navigate]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting || !hasToken) return;

    const usernameCheck = validateUsername(String(username || ""));
    if (!usernameCheck.ok) {
      setErrors({ username: usernameCheck.message, form: "" });
      return;
    }

    setSubmitting(true);
    setErrors({ username: "", form: "" });

    try {
      const response = await axios.post(
        "/rora/main/auth/oauth/complete-profile",
        {
          signupToken: token,
          username: String(username || "").trim(),
          name: String(displayName || "").trim() || null,
        },
        { withCredentials: true }
      );

      const nextUser = response?.data?.user;
      if (nextUser && typeof nextUser === "object") {
        setAuthedUser(nextUser, "oauth");
      }
      await refreshUser({ clearOnError: false, source: "oauth" });
      navigate("/app", { replace: true });
    } catch (error) {
      const code = String(error?.response?.data?.code || "").trim();
      const message = String(error?.response?.data?.message || "Unable to finish account setup.");

      if (code === "username_taken" || code.startsWith("invalid_username_")) {
        setErrors({ username: message, form: "" });
        return;
      }
      if (code === "token_expired" || code === "token_not_found") {
        setErrors({ username: "", form: "This setup link expired. Start again from Register." });
        return;
      }

      setErrors({ username: "", form: message });
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!hasToken) {
    return (
      <AuthShell>
        <div className="auth-entry-card">
          <div className="auth-entry-header">
            <p className="auth-entry-kicker">Rora Main</p>
            <h1>Invalid Link</h1>
            <p>This completion link is missing or invalid.</p>
          </div>
          <p className="auth-entry-alert is-error">Redirecting to registration...</p>
          <button type="button" className="auth-entry-submit" onClick={() => navigate("/register", { replace: true })}>
            Go to Register
          </button>
        </div>
      </AuthShell>
    );
  }

  if (hiddenProviderFlow) {
    return (
      <AuthShell>
        <div className="auth-entry-card">
          <div className="auth-entry-header">
            <p className="auth-entry-kicker">Rora Main</p>
            <h1>Signup Unavailable</h1>
            <p>This signup method is currently unavailable.</p>
          </div>
          <p className="auth-entry-alert is-neutral">
            Please continue with email signup or Discord signup.
          </p>
          <button type="button" className="auth-entry-submit" onClick={() => navigate("/register", { replace: true })}>
            Back to Register
          </button>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <div className="auth-entry-card">
        <div className="auth-entry-header">
          <p className="auth-entry-kicker">{providerLabel(via)} Signup</p>
          <h1>Finish Account Setup</h1>
          <p>Choose your username to complete signup.</p>
        </div>

        {errors.form ? <p className="auth-entry-alert is-error">{errors.form}</p> : null}

        <form className="auth-entry-form" onSubmit={handleSubmit}>
          <div className="auth-entry-field">
            <label htmlFor="oauth-complete-username">Username</label>
            <input
              id="oauth-complete-username"
              type="text"
              className={errors.username ? "is-error" : ""}
              value={username}
              onChange={(event) => {
                setUsername(event.target.value);
                setErrors((prev) => ({ ...prev, username: "" }));
              }}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
            />
            <p className="auth-entry-helper-copy">
              3-30 chars. Letters, numbers, underscores, periods. Cannot start or end with a period.
            </p>
            {errors.username ? <p className="auth-entry-field-error">{errors.username}</p> : null}
          </div>

          <div className="auth-entry-field">
            <label htmlFor="oauth-complete-name">Display Name (optional)</label>
            <input
              id="oauth-complete-name"
              type="text"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
            />
          </div>

          <button type="submit" className="auth-entry-submit" disabled={submitting}>
            {submitting ? (
              <>
                <span className="auth-entry-inline-spinner" aria-hidden="true" />
                Finishing...
              </>
            ) : "Finish"}
          </button>
        </form>

        <p className="auth-entry-footer-copy">
          Changed your mind? <Link to="/login">Log in</Link>
        </p>
      </div>
    </AuthShell>
  );
}
