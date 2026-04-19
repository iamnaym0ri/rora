import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import toast from "react-hot-toast";
import { useAuth } from "../useAuth.js";
import { buildBackendUrl, getBackendBaseUrl } from "../main/utils/backendUrl.js";
import { AUTH_PROVIDER_FLAGS } from "../main/utils/authProviders.js";
import { normalizeNextPath, withNextQuery } from "../main/utils/authNext.js";
import { getPendingOAuthIntent, setPendingOAuthIntent, clearPendingOAuthIntent } from "../main/utils/oauthIntent.js";
import AuthShell from "./auth/AuthShell.jsx";
import SignupClosedOverlay from "./auth/SignupClosedOverlay.jsx";
import { getCachedSignupAvailability, loadSignupAvailability } from "./auth/signupAvailability.js";

/**
 * OAuth debug findings snapshot (2026-03-11):
 * - Bucket A: login intent with Discord email mismatch can be misread as signup flow.
 * - Bucket C: session handoff after redirect can miss on first read.
 * - This screen now guards both with explicit banners + actionable CTAs.
 */

const ENABLE_OAUTH_TRIPWIRE = String(import.meta.env.VITE_OAUTH_TRIPWIRE || "1").trim() === "1";
const STRIP_QUERY_KEYS = ["error", "provider", "via", "token", "connected", "oauth_trace", "oauth_bucket", "trace", "oauth_debug"];

function normalizeOAuthProvider(value) {
  const clean = String(value || "").trim().toLowerCase();
  if (clean === "google" || clean === "discord") return clean;
  return "";
}

function providerLabel(provider) {
  return normalizeOAuthProvider(provider) === "google" ? "Google" : "Discord";
}

function inferOauthProvider(payload, fallbackProvider = "") {
  const directProvider = normalizeOAuthProvider(payload.provider || payload.via);
  if (directProvider) return directProvider;

  const errorCode = String(payload.error || "").trim().toLowerCase();
  if (errorCode.startsWith("google")) return "google";
  if (errorCode.startsWith("discord")) return "discord";

  return normalizeOAuthProvider(fallbackProvider) || "discord";
}

function parseOAuthParams(search) {
  const params = new URLSearchParams(search || "");
  return {
    error: String(params.get("error") || "").trim().toLowerCase(),
    provider: String(params.get("provider") || "").trim().toLowerCase(),
    via: String(params.get("via") || "").trim().toLowerCase(),
    token: String(params.get("token") || "").trim(),
    connected: String(params.get("connected") || "").trim().toLowerCase(),
    oauthTrace: String(params.get("oauth_trace") || "").trim(),
    oauthBucket: String(params.get("oauth_bucket") || "").trim().toLowerCase(),
  };
}

function stripOAuthQuery(search) {
  const params = new URLSearchParams(search || "");
  let changed = false;
  for (const key of STRIP_QUERY_KEYS) {
    if (!params.has(key)) continue;
    params.delete(key);
    changed = true;
  }
  if (!changed) return null;
  const next = params.toString();
  return next ? `?${next}` : "";
}

function hasOAuthPayload(payload) {
  return Boolean(payload.error || payload.provider || payload.via || payload.token || payload.connected || payload.oauthTrace || payload.oauthBucket);
}

function sessionQueryNotice(search) {
  const params = new URLSearchParams(search || "");
  const code = String(params.get("session") || "").trim().toLowerCase();
  if (code === "expired") return "Your session expired due to inactivity. Please log in again.";
  if (code === "true") return "Please log in to continue.";
  return "";
}

function isAuthRoutePath(pathname = "") {
  const normalized = String(pathname || "").trim().toLowerCase();
  if (!normalized) return false;
  if (normalized === "/") return true;
  return /^\/(?:login|register(?:\/complete)?|appeal)(?:[/?#]|$)/i.test(normalized);
}

function resolvePostAuthPath(rawValue) {
  const normalized = normalizeNextPath(rawValue, "");
  if (!normalized) return "";
  return isAuthRoutePath(normalized) ? "" : normalized;
}

function describeIdentifierKind(value) {
  const input = String(value || "").trim();
  if (!input) return "account";
  return input.includes("@") ? "email" : "username";
}

function mapOauthNotice(payload, fallbackProvider = "") {
  const provider = inferOauthProvider(payload, fallbackProvider);
  const providerName = providerLabel(provider);

  if (payload.token && payload.via) {
    return {
      code: "needs_complete",
      title: "Finish account setup",
      message: `Your ${providerName} signup needs a username before you can log in.`,
      token: payload.token,
      via: payload.via,
      variant: "is-warning",
    };
  }

  if (payload.error === "oauth_not_linked" || payload.error === "provider_not_linked") {
    return {
      code: "oauth_not_linked",
      title: `This ${providerName} account is not linked`,
      message: `Log in with your password, then connect ${providerName} in Settings. Or create a new account with ${providerName}.`,
      provider,
      variant: "is-warning",
    };
  }

  if (payload.error === "session_missing") {
    return {
      code: "session_missing",
      title: "Session didn't stick",
      message: `We couldn't restore your session after redirect. Retry ${providerName} sign-in.`,
      provider,
      variant: "is-error",
    };
  }

  if (payload.error === "discord_failed" || payload.error === "oauth_failed" || payload.error === "google_failed") {
    return {
      code: "oauth_failed",
      title: `${providerName} sign-in failed`,
      message: "Try again. If this keeps happening, OAuth app config might be incorrect.",
      provider,
      variant: "is-error",
    };
  }

  if (payload.error === "not_authenticated") {
    return {
      code: "not_authenticated",
      title: "Please log in first",
      message: "That action requires an authenticated session.",
      provider,
      variant: "is-warning",
    };
  }

  return null;
}

export default function Login() {
  const location = useLocation();
  const navigate = useNavigate();
  const { login } = useAuth();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [oauthBusy, setOauthBusy] = useState("");
  const [oauthNotice, setOauthNotice] = useState(null);
  const [lastOauthDebug, setLastOauthDebug] = useState(null);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [signupAvailability, setSignupAvailability] = useState(() => getCachedSignupAvailability());
  const [signupGateOpen, setSignupGateOpen] = useState(false);
  const [signupGateChecking, setSignupGateChecking] = useState(false);
  const [errors, setErrors] = useState({
    identifier: "",
    password: "",
    form: "",
  });

  const identifierRef = useRef(null);
  const passwordRef = useRef(null);

  const sessionNotice = useMemo(() => sessionQueryNotice(location.search), [location.search]);
  const requestedNextPath = useMemo(() => {
    const params = new URLSearchParams(location.search || "");
    return normalizeNextPath(params.get("next"), "");
  }, [location.search]);
  const nextPath = useMemo(() => resolvePostAuthPath(requestedNextPath), [requestedNextPath]);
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

  useEffect(() => {
    let cancelled = false;

    loadSignupAvailability().then((payload) => {
      if (cancelled) return;
      setSignupAvailability(payload);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const parsed = parseOAuthParams(location.search);
    const pending = getPendingOAuthIntent();
    if (!hasOAuthPayload(parsed)) {
      // Only show pending_unknown when there's an unexpired pending marker
      if (pending?.intent === "login" && !sessionNotice) {
        setOauthNotice((current) => current || {
          code: "pending_unknown",
          title: "OAuth returned without details",
          message: "Tripwire: no callback error/bucket parameters were returned. Check backend tripwire endpoint and logs.",
          variant: "is-warning",
        });
      }
      return;
    }

    // Real OAuth payload received — clear the pending marker so it doesn't
    // produce a stale pending_unknown notice after URL stripping
    clearPendingOAuthIntent();

    const debugPayload = {
      href: typeof window !== "undefined" ? window.location.href : "",
      params: parsed,
      backendUrl: oauthDiagnostics.backendOrigin,
      frontendOrigin: oauthDiagnostics.frontendOrigin,
    };
    setLastOauthDebug(debugPayload);
    if (import.meta.env.DEV) {
      console.info("[oauth-debug]", debugPayload);
    }

    const connectedProvider = normalizeOAuthProvider(parsed.connected);
    if (connectedProvider) {
      toast.success(`${providerLabel(connectedProvider)} connected.`);
    }

    const mapped = mapOauthNotice(parsed, pending?.provider || "");
    if (mapped) setOauthNotice(mapped);

    const stripped = stripOAuthQuery(location.search);
    if (stripped !== null) {
      navigate(
        { pathname: location.pathname, search: stripped },
        { replace: true }
      );
    }
  }, [location.pathname, location.search, navigate, oauthDiagnostics.backendOrigin, oauthDiagnostics.frontendOrigin, sessionNotice]);

  useEffect(() => {
    if (!requestedNextPath || nextPath) return;

    const params = new URLSearchParams(location.search || "");
    if (!params.has("next")) return;
    params.delete("next");
    const search = params.toString();

    navigate(
      { pathname: location.pathname, search: search ? `?${search}` : "" },
      { replace: true }
    );
  }, [location.pathname, location.search, navigate, nextPath, requestedNextPath]);

  useEffect(() => {
    if (!oauthNotice?.message) return;

    const toastId = `oauth-login-${oauthNotice.code || "notice"}`;
    if (oauthNotice.variant === "is-error") {
      toast.error(oauthNotice.message, { id: toastId });
    } else {
      toast(oauthNotice.message, { id: toastId });
    }

    if (import.meta.env.DEV) {
      console.warn("[oauth-guard][login] notice", {
        code: oauthNotice.code || "unknown",
        variant: oauthNotice.variant || "is-warning",
        message: oauthNotice.message,
        provider: oauthNotice.provider || null,
        params: lastOauthDebug?.params || null,
      });
    }
  }, [oauthNotice, lastOauthDebug]);

  const clearFieldError = (field) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      return { ...prev, [field]: "" };
    });
  };

  const focusPasswordLogin = () => {
    setSignupGateOpen(false);
    identifierRef.current?.focus();
    passwordRef.current?.focus();
  };

  const resolveSignupAvailability = async () => {
    const payload = signupAvailability || await loadSignupAvailability();
    setSignupAvailability(payload);
    return payload;
  };

  const beginSignupFlow = async ({ provider = "" } = {}) => {
    if (signupGateChecking) return;

    setSignupGateChecking(true);
    try {
      const availability = await resolveSignupAvailability();
      if (availability.mode === "waitlist_only") {
        setSignupGateOpen(true);
        return;
      }

      if (provider) {
        startOAuth(provider, "signup");
        return;
      }

      navigate(withNextQuery("/register", nextPath));
    } finally {
      setSignupGateChecking(false);
    }
  };

  const startOAuth = (provider, intent = "login") => {
    const cleanProvider = String(provider || "").trim().toLowerCase();
    const cleanIntent = String(intent || "").trim().toLowerCase();
    if (!cleanProvider) return;

    setOauthBusy(cleanProvider);
    const pending = setPendingOAuthIntent({
      provider: cleanProvider,
      intent: cleanIntent || "login",
      next: nextPath,
    });
    const query = new URLSearchParams({ intent: cleanIntent || "login" });
    if (pending?.trace) {
      query.set("trace", pending.trace);
    }
    if (nextPath) {
      query.set("next", nextPath);
    }
    if (ENABLE_OAUTH_TRIPWIRE) {
      query.set("oauth_debug", "1");
    }
    const url = buildBackendUrl(`/rora/main/auth/${cleanProvider}/start?${query.toString()}`);
    window.location.href = url;
  };

  const oauthNoticeProvider = normalizeOAuthProvider(oauthNotice?.provider) || "discord";
  const oauthNoticeProviderLabel = providerLabel(oauthNoticeProvider);

  const handleLoginSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setErrors({ identifier: "", password: "", form: "" });

    try {
      const submittedIdentifier = String(identifier || "").trim();
      await login(submittedIdentifier, password, "login");
      navigate(nextPath || "/app", { replace: true });
    } catch (error) {
      const status = Number(error?.response?.status || 0);
      const code = String(error?.response?.data?.code || "");
      const message = String(error?.response?.data?.message || "Unable to log in right now.");
      const submittedIdentifier = String(identifier || "").trim();
      const identifierKind = describeIdentifierKind(submittedIdentifier);

      if (code === "account_banned") {
        setErrors((prev) => ({ ...prev, form: "Your account has been permanently banned." }));
      } else if (code === "account_suspended") {
        const until = error?.response?.data?.suspended_until;
        const formattedDate = until ? new Date(until).toLocaleDateString() : "a future date";
        setErrors((prev) => ({
          ...prev,
          form: `Your account has been suspended until ${formattedDate}. You may submit an appeal.`,
          _suspended: true,
        }));
      } else if (status === 404 || code === "account_not_found") {
        setErrors((prev) => ({ ...prev, identifier: `No account with this ${identifierKind} exists.` }));
      } else if (code === "password_login_unavailable") {
        setErrors((prev) => ({ ...prev, form: message }));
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

  return (
    <AuthShell>
      <div className="auth-entry-card">
        <div className="auth-entry-header">
          <p className="auth-entry-kicker">Rora Main</p>
          <h1>Log in</h1>
          <p>Use your account to continue to Main.</p>
        </div>

        {import.meta.env.DEV ? (
          <p className="auth-entry-session-note">
            OAuth debug: backend <code>{oauthDiagnostics.backendOrigin}</code> | frontend <code>{oauthDiagnostics.frontendOrigin}</code>
          </p>
        ) : null}
        {import.meta.env.DEV && lastOauthDebug ? (
          <p className="auth-entry-session-note">
            last oauth params: <code>{JSON.stringify(lastOauthDebug.params)}</code>
          </p>
        ) : null}

        {sessionNotice ? <p className="auth-entry-session-note">{sessionNotice}</p> : null}
        {oauthNotice ? (
          <div className={`auth-entry-alert ${oauthNotice.variant}`}>
            <p><strong>{oauthNotice.title}</strong></p>
            <p>{oauthNotice.message}</p>
          </div>
        ) : null}
        {errors.form ? (
          <div className="auth-entry-alert is-error">
            <p>{errors.form}</p>
            {errors._suspended ? (
              <Link to="/appeal" className="auth-entry-appeal-link">Submit an appeal</Link>
            ) : null}
          </div>
        ) : null}

        {oauthNotice ? (
          <div className="auth-entry-inline-actions">
            {oauthNotice.code === "oauth_failed" ? (
              <button type="button" className="auth-entry-secondary-btn" onClick={() => startOAuth(oauthNoticeProvider, "login")}>
                {`Try ${oauthNoticeProviderLabel} again`}
              </button>
            ) : null}
            {oauthNotice.code === "oauth_not_linked" ? (
              <button type="button" className="auth-entry-secondary-btn" onClick={focusPasswordLogin}>
                Log in with password
              </button>
            ) : null}
            {oauthNotice.code === "oauth_not_linked" ? (
              <button
                type="button"
                className="auth-entry-secondary-btn"
                onClick={() => beginSignupFlow({ provider: oauthNoticeProvider })}
              >
                {signupGateChecking ? "Checking signup..." : `Create account with ${oauthNoticeProviderLabel}`}
              </button>
            ) : null}
            {oauthNotice.code === "session_missing" ? (
              <button type="button" className="auth-entry-secondary-btn" onClick={() => startOAuth(oauthNoticeProvider, "login")}>
                {`Retry ${oauthNoticeProviderLabel} sign-in`}
              </button>
            ) : null}
            {oauthNotice.code === "session_missing" ? (
              <button type="button" className="auth-entry-secondary-btn" onClick={focusPasswordLogin}>
                Use password login
              </button>
            ) : null}
            {oauthNotice.code === "needs_complete" ? (
              <button
                type="button"
                className="auth-entry-secondary-btn"
                onClick={() => navigate(withNextQuery(`/register/complete?token=${encodeURIComponent(oauthNotice.token)}&via=${encodeURIComponent(oauthNotice.via)}`, nextPath))}
              >
                Continue signup
              </button>
            ) : null}
          </div>
        ) : null}

        <form className="auth-entry-form" onSubmit={handleLoginSubmit}>
          <div className="auth-entry-field">
            <label htmlFor="login-identifier">Email or Username</label>
            <input
              ref={identifierRef}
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
            <div className="auth-entry-password-shell">
              <input
                ref={passwordRef}
                id="login-password"
                type={passwordVisible ? "text" : "password"}
                className={errors.password ? "is-error" : ""}
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  clearFieldError("password");
                }}
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className="auth-entry-password-toggle"
                onClick={() => setPasswordVisible((prev) => !prev)}
                aria-label={passwordVisible ? "Hide password" : "Show password"}
                aria-pressed={passwordVisible}
                title={passwordVisible ? "Hide password" : "Show password"}
              >
                {passwordVisible ? <EyeOff size={15} strokeWidth={2} /> : <Eye size={15} strokeWidth={2} />}
              </button>
            </div>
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
                  onClick={() => startOAuth(provider, "login")}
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
          New to Rora?{" "}
          <Link
            to={withNextQuery("/register", nextPath)}
            onClick={async (event) => {
              event.preventDefault();
              await beginSignupFlow();
            }}
          >
            {signupGateChecking ? "Checking signup..." : "Create an account"}
          </Link>
        </p>
      </div>

      {signupGateOpen ? (
        <SignupClosedOverlay
          waitlistUrl={signupAvailability?.waitlistUrl}
          onSecondaryClick={focusPasswordLogin}
        />
      ) : null}
    </AuthShell>
  );
}
