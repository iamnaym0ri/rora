import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import axios from "../axios.jsx";
import { useAuth } from "../useAuth.js";
import { validateUsername } from "../main/utils/usernamePolicy.js";
import { buildBackendUrl, getBackendBaseUrl } from "../main/utils/backendUrl.js";
import { AUTH_PROVIDER_FLAGS } from "../main/utils/authProviders.js";
import { normalizeNextPath, withNextQuery } from "../main/utils/authNext.js";
import { getPendingOAuthIntent, setPendingOAuthIntent, clearPendingOAuthIntent } from "../main/utils/oauthIntent.js";
import AuthShell from "./auth/AuthShell.jsx";

/**
 * OAuth verification checklist:
 * - Login/Register OAuth buttons must use `/rora/main/auth/{provider}/start`.
 * - Settings connect buttons must use `/rora/main/auth/connect/{provider}/start`.
 * - Backend OAUTH_REDIRECT_* envs should be absolute frontend URLs.
 * - Frontend backend origin (VITE_BACKEND_URL) must match callback backend origin.
 */
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ENABLE_OAUTH_TRIPWIRE = String(import.meta.env.VITE_OAUTH_TRIPWIRE || "1").trim() === "1";
const STRIP_QUERY_KEYS = ["error", "provider", "via", "token", "connected", "oauth_trace", "oauth_bucket", "trace", "oauth_debug"];
const LEGAL_REQUIRED_MESSAGE = "You must agree to the Terms of Service and Privacy Policy to create an account.";
const REGISTER_DRAFT_STORAGE_KEY = "rora:signup:register:draft:v1";
const REGISTER_DRAFT_LOCAL_STORAGE_KEY = "rora:signup:register:draft-local:v1";
const REGISTER_DRAFT_TTL_MS = 1000 * 60 * 60 * 6;

function normalizeOAuthProvider(value) {
  const clean = String(value || "").trim().toLowerCase();
  if (clean === "google" || clean === "discord") return clean;
  return "";
}

function providerLabel(provider) {
  const clean = normalizeOAuthProvider(provider);
  if (clean === "google") return "Google";
  if (clean === "discord") return "Discord";
  return "OAuth";
}

function inferOauthProvider(payload, fallbackProvider = "") {
  const directProvider = normalizeOAuthProvider(payload.provider || payload.via);
  if (directProvider) return directProvider;

  const errorCode = String(payload.error || "").trim().toLowerCase();
  if (errorCode.startsWith("google")) return "google";
  if (errorCode.startsWith("discord")) return "discord";

  return normalizeOAuthProvider(fallbackProvider);
}

function normalizeCode(value) {
  return String(value || "").replace(/\D+/g, "").slice(0, 6);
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

function readJsonStorage(storage, key) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function writeJsonStorage(storage, key, value) {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value || {}));
  } catch {
    // ignore storage errors
  }
}

function removeStorageKey(storage, key) {
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

function readRegisterDraft() {
  if (typeof window === "undefined") return null;
  const sessionDraft = readJsonStorage(window.sessionStorage, REGISTER_DRAFT_STORAGE_KEY);
  if (sessionDraft) return sessionDraft;

  const localDraft = readJsonStorage(window.localStorage, REGISTER_DRAFT_LOCAL_STORAGE_KEY);
  if (!localDraft) return null;

  const updatedAt = Number(localDraft.updatedAt);
  if (!Number.isFinite(updatedAt) || (Date.now() - updatedAt) > REGISTER_DRAFT_TTL_MS) {
    removeStorageKey(window.localStorage, REGISTER_DRAFT_LOCAL_STORAGE_KEY);
    return null;
  }

  writeJsonStorage(window.sessionStorage, REGISTER_DRAFT_STORAGE_KEY, localDraft);
  return localDraft;
}

function writeRegisterDraft(draft) {
  if (typeof window === "undefined") return;
  writeJsonStorage(window.sessionStorage, REGISTER_DRAFT_STORAGE_KEY, draft);
  writeJsonStorage(window.localStorage, REGISTER_DRAFT_LOCAL_STORAGE_KEY, draft);
}

function clearRegisterDraft() {
  if (typeof window === "undefined") return;
  removeStorageKey(window.sessionStorage, REGISTER_DRAFT_STORAGE_KEY);
  removeStorageKey(window.localStorage, REGISTER_DRAFT_LOCAL_STORAGE_KEY);
}

// Split on the LAST slash so a future policy allowing slashes in the left side
// still misassigns nothing.
function parseUsernameInput(rawInput) {
  const raw = String(rawInput ?? "").trim();
  if (!raw) return { username: "", claimCode: "", hasClaim: false };
  const slashIdx = raw.lastIndexOf("/");
  if (slashIdx <= 0 || slashIdx >= raw.length - 1) {
    return { username: raw, claimCode: "", hasClaim: false };
  }
  const usernamePart = raw.slice(0, slashIdx).trim();
  const codePart = raw.slice(slashIdx + 1).trim();
  if (!usernamePart || !codePart) {
    return { username: raw, claimCode: "", hasClaim: false };
  }
  return { username: usernamePart, claimCode: codePart, hasClaim: true };
}

const WAITLIST_URL_FALLBACK =
  String(import.meta.env.VITE_WAITLIST_URL || "").trim() || "https://join.rorasocial.com";

export default function Register() {
  const location = useLocation();
  const navigate = useNavigate();
  const { setAuthedUser } = useAuth();
  const nextPath = useMemo(() => {
    const params = new URLSearchParams(location.search || "");
    return normalizeNextPath(params.get("next"), "");
  }, [location.search]);

  const [step, setStep] = useState(1);
  const [signupToken, setSignupToken] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [backerKey, setBackerKey] = useState("");
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [tokenExpired, setTokenExpired] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [skipStepNotice, setSkipStepNotice] = useState("");
  const [oauthNotice, setOauthNotice] = useState(null);
  const [lastOauthDebug, setLastOauthDebug] = useState(null);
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
    backerKey: "",
    form: "",
  });
  const [signupMode, setSignupMode] = useState(null); // null = loading
  const [waitlistUrl, setWaitlistUrl] = useState(WAITLIST_URL_FALLBACK);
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

  const resetErrors = () => {
    setStepOneErrors({ email: "", password: "", confirm: "", form: "" });
    setStepTwoErrors({ code: "", form: "" });
    setStepThreeErrors({ username: "", backerKey: "", form: "" });
  };

  const startOver = ({ clearCredentials = false } = {}) => {
    setStep(1);
    setSignupToken("");
    setVerificationCode("");
    setUsername("");
    setDisplayName("");
    setBackerKey("");
    setLegalAccepted(false);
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

  useEffect(() => {
    const draft = readRegisterDraft();
    if (!draft) return;

    const nextStep = Number(draft.step);
    if (Number.isFinite(nextStep) && nextStep >= 1 && nextStep <= 3) {
      setStep(nextStep);
    }

    if (typeof draft.signupToken === "string") setSignupToken(draft.signupToken);
    if (typeof draft.email === "string") setEmail(draft.email);
    if (typeof draft.verificationCode === "string") setVerificationCode(draft.verificationCode);
    if (typeof draft.username === "string") setUsername(draft.username);
    if (typeof draft.displayName === "string") setDisplayName(draft.displayName);
    if (typeof draft.backerKey === "string") setBackerKey(draft.backerKey);
    if (typeof draft.legalAccepted === "boolean") setLegalAccepted(draft.legalAccepted);
    if (typeof draft.tokenExpired === "boolean") setTokenExpired(draft.tokenExpired);
    if (typeof draft.statusText === "string") setStatusText(draft.statusText);
    if (typeof draft.skipStepNotice === "string") setSkipStepNotice(draft.skipStepNotice);
  }, []);

  // Ask the backend whether signups are currently paused. While the request is
  // in flight we render an empty shell — not the form — so users don't see the
  // signup UI briefly before the waitlist overlay replaces it.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await axios.get("/rora/main/auth/signup/mode", {
          withCredentials: false,
        });
        if (cancelled) return;
        const mode = response?.data?.mode === "waitlist_only" ? "waitlist_only" : "public";
        const url = String(response?.data?.waitlistUrl || "").trim() || WAITLIST_URL_FALLBACK;
        setSignupMode(mode);
        setWaitlistUrl(url);
      } catch {
        if (cancelled) return;
        // If the config endpoint fails we fall back to public — login still
        // works, and the backend will still reject signup attempts with
        // `signup_waitlist_only` if the server really is in waitlist mode.
        setSignupMode("public");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    writeRegisterDraft({
      step,
      signupToken,
      email,
      verificationCode,
      username,
      displayName,
      backerKey,
      legalAccepted,
      tokenExpired,
      statusText,
      skipStepNotice,
      updatedAt: Date.now(),
    });
  }, [
    step,
    signupToken,
    email,
    verificationCode,
    username,
    displayName,
    backerKey,
    legalAccepted,
    tokenExpired,
    statusText,
    skipStepNotice,
  ]);

  useEffect(() => {
    const parsed = parseOAuthParams(location.search);
    const pending = getPendingOAuthIntent();
    const hasPayload = Boolean(
      parsed.error || parsed.provider || parsed.via || parsed.token || parsed.connected || parsed.oauthTrace || parsed.oauthBucket
    );
    if (!hasPayload) {
      // Only show pending tripwire notice if no real notice already set
      if (pending?.intent === "signup") {
        setOauthNotice((current) => current || {
          code: "pending_unknown",
          message: "Tripwire: signup OAuth returned without callback details. Check backend tripwire logs.",
          variant: "is-warning",
        });
      }
      return;
    }

    // Real OAuth payload received — clear pending marker to prevent stale notices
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

    if (parsed.token && parsed.via) {
      navigate(withNextQuery(`/register/complete?token=${encodeURIComponent(parsed.token)}&via=${encodeURIComponent(parsed.via)}`, nextPath), {
        replace: true,
      });
      return;
    }

    if (parsed.error === "oauth_failed" || parsed.error === "discord_failed" || parsed.error === "google_failed") {
      const failedProvider = inferOauthProvider(parsed, pending?.provider || "");
      setOauthNotice({
        code: "oauth_failed",
        message: `${providerLabel(failedProvider)} signup failed. Try again. If this keeps happening, OAuth app config may be wrong.`,
        variant: "is-error",
        provider: failedProvider || null,
      });
    } else if (parsed.error === "session_missing") {
      const failedProvider = inferOauthProvider(parsed, pending?.provider || "");
      setOauthNotice({
        code: "session_missing",
        message: "Session restore failed after OAuth redirect. Please retry signup.",
        variant: "is-error",
        provider: failedProvider || null,
      });
    } else if (parsed.error === "oauth_not_linked" || parsed.error === "provider_not_linked") {
      const failedProvider = inferOauthProvider(parsed, pending?.provider || "");
      setOauthNotice({
        code: "oauth_not_linked",
        message: "That provider is not linked to an existing account. Continue signup or log in with password.",
        variant: "is-warning",
        provider: failedProvider || null,
      });
    }

    const stripped = stripOAuthQuery(location.search);
    if (stripped !== null) {
      navigate(
        { pathname: location.pathname, search: stripped },
        { replace: true }
      );
    }
  }, [location.pathname, location.search, navigate, oauthDiagnostics.backendOrigin, oauthDiagnostics.frontendOrigin]);

  useEffect(() => {
    if (!oauthNotice?.message) return;

    const toastId = `oauth-register-${oauthNotice.code || "notice"}`;
    if (oauthNotice.variant === "is-error") {
      toast.error(oauthNotice.message, { id: toastId });
    } else {
      toast(oauthNotice.message, { id: toastId });
    }

    if (import.meta.env.DEV) {
      console.warn("[oauth-guard][register] notice", {
        code: oauthNotice.code || "unknown",
        variant: oauthNotice.variant || "is-warning",
        message: oauthNotice.message,
        params: lastOauthDebug?.params || null,
      });
    }
  }, [oauthNotice, lastOauthDebug]);

  const withBusy = async (key, fn) => {
    setBusy((prev) => ({ ...prev, [key]: true }));
    try {
      await fn();
    } finally {
      setBusy((prev) => ({ ...prev, [key]: false }));
    }
  };

  const startOAuth = (provider) => {
    const cleanProvider = String(provider || "").trim().toLowerCase();
    if (!cleanProvider) return;
    setBusy((prev) => ({ ...prev, oauth: cleanProvider }));
    const pending = setPendingOAuthIntent({ provider: cleanProvider, intent: "signup", next: nextPath });
    const query = new URLSearchParams({ intent: "signup" });
    if (pending?.trace) {
      query.set("trace", pending.trace);
    }
    if (nextPath) {
      query.set("next", nextPath);
    }
    if (ENABLE_OAUTH_TRIPWIRE) {
      query.set("oauth_debug", "1");
    }
    window.location.href = buildBackendUrl(`/rora/main/auth/${cleanProvider}/start?${query.toString()}`);
  };

  const oauthNoticeProvider = normalizeOAuthProvider(oauthNotice?.provider) || "discord";
  const oauthNoticeProviderLabel = providerLabel(oauthNoticeProvider);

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
        if (code === "signup_waitlist_only") {
          setSignupMode("waitlist_only");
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

    // Parse an optional `username/CLAIMCODE` reservation attempt. The frontend
    // username policy does not allow slashes, so we validate only the username
    // half locally; the backend does the full claim validation.
    const parsedUsername = parseUsernameInput(username);
    const usernameCheck = validateUsername(String(parsedUsername.username || ""));
    if (!usernameCheck.ok) {
      setStepThreeErrors({ username: usernameCheck.message, backerKey: "", form: "" });
      return;
    }

    if (!signupToken) {
      setSkipStepNotice("Please verify your email code before profile setup.");
      setStepThreeErrors({ username: "", backerKey: "", form: "Signup session missing. Start over." });
      return;
    }
    if (!legalAccepted) {
      setStepThreeErrors({ username: "", backerKey: "", form: LEGAL_REQUIRED_MESSAGE });
      toast.error(LEGAL_REQUIRED_MESSAGE, { id: "signup-legal-required" });
      return;
    }

    await withBusy("complete", async () => {
      setStepThreeErrors({ username: "", backerKey: "", form: "" });
      setStatusText("");
      setSkipStepNotice("");

      try {
        const response = await axios.post(
          "/rora/main/auth/signup/complete-profile",
          {
            signupToken,
            username: String(username || "").trim(),
            name: String(displayName || "").trim() || undefined,
            backerKey: String(backerKey || "").trim() || undefined,
            acceptedTerms: legalAccepted,
            acceptedPrivacy: legalAccepted,
          },
          { withCredentials: true }
        );

        const nextUser = response?.data?.user;
        if (nextUser && typeof nextUser === "object") {
          setAuthedUser(nextUser, "signup");
        }
        clearRegisterDraft();
        navigate(nextPath || "/app", { replace: true });
      } catch (error) {
        const code = String(error?.response?.data?.code || "").trim();
        const message = String(error?.response?.data?.message || "Unable to complete signup.");

        if (
          code === "username_taken" ||
          code.startsWith("invalid_username_") ||
          code === "username_unavailable" ||
          code === "username_claim_expired" ||
          code === "username_reservation_unavailable"
        ) {
          setStepThreeErrors({ username: message, backerKey: "", form: "" });
          return;
        }
        if (code === "signup_waitlist_only") {
          // Server flipped into waitlist mode between page load and submit.
          setSignupMode("waitlist_only");
          return;
        }
        if (code === "invalid_backer_key" || code === "backer_key_unavailable") {
          setStepThreeErrors({ username: "", backerKey: message, form: "" });
          return;
        }
        if (code === "token_expired" || code === "token_not_found") {
          setTokenExpired(true);
          setStepThreeErrors({ username: "", backerKey: "", form: "Signup session expired. Please start over." });
          return;
        }
        if (code === "email_taken") {
          setStepThreeErrors({ username: "", backerKey: "", form: "That email is already in use. Start over and log in instead." });
          return;
        }

        setStepThreeErrors({ username: "", backerKey: "", form: message });
        toast.error(message);
      }
    });
  };

  if (signupMode === "waitlist_only") {
    return (
      <AuthShell>
        <div
          className="auth-entry-card auth-entry-card--paused"
          role="dialog"
          aria-modal="true"
          aria-labelledby="signup-paused-title"
        >
          <div className="signup-paused-panel">
            <span className="signup-paused-status" aria-hidden="true">
              <span className="signup-paused-status__dot" />
              Signups closed
            </span>

            <div className="signup-paused-heading">
              <p className="auth-entry-kicker">Rora Main</p>
              <h1 id="signup-paused-title">New signups are temporarily closed</h1>
            </div>

            <div className="signup-paused-body">
              <p>
                We're finishing the next batch of improvements before opening
                the doors again. Existing accounts can still log in and use
                Rora normally.
              </p>
              <p className="signup-paused-body__muted">
                Join the waitlist and we'll email you the moment new signups
                reopen — no action needed from you in the meantime.
              </p>
            </div>

            <div className="signup-paused-actions">
              <a
                className="auth-entry-submit signup-paused-primary"
                href={waitlistUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Join the waitlist
              </a>
              <Link to="/login" className="auth-entry-secondary-btn signup-paused-secondary">
                I already have an account
              </Link>
            </div>
          </div>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <div className="auth-entry-card">
        <div className="auth-entry-header">
          <p className="auth-entry-kicker">Rora Main</p>
          <h1>Create Account</h1>
          <p>Step {step} of 3</p>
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

        <div className="auth-entry-step-dots" aria-hidden="true">
          <span className={step >= 1 ? "is-on" : ""} />
          <span className={step >= 2 ? "is-on" : ""} />
          <span className={step >= 3 ? "is-on" : ""} />
        </div>

        {oauthNotice ? <p className={`auth-entry-alert ${oauthNotice.variant}`}>{oauthNotice.message}</p> : null}
        {oauthNotice ? (
          <div className="auth-entry-inline-actions">
            <button type="button" className="auth-entry-secondary-btn" onClick={() => startOAuth(oauthNoticeProvider)}>
              {`Retry ${oauthNoticeProviderLabel} signup`}
            </button>
            <button type="button" className="auth-entry-secondary-btn" onClick={() => navigate(withNextQuery("/login", nextPath))}>
              Go to Login
            </button>
          </div>
        ) : null}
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
                <p className="auth-entry-helper-copy">
                  Kickstarter backer with a reserved username? Enter it as
                  {" "}<code>yourusername/YOURCLAIMCODE</code>.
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

              <div className="auth-entry-field">
                <label htmlFor="signup-backer-key">Backer key (optional)</label>
                <input
                  id="signup-backer-key"
                  type="text"
                  className={stepThreeErrors.backerKey ? "is-error" : ""}
                  value={backerKey}
                  onChange={(event) => {
                    setBackerKey(event.target.value);
                    setStepThreeErrors((prev) => ({ ...prev, backerKey: "" }));
                  }}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="Thank you for your support :)"
                />
                <p className="auth-entry-helper-copy">
                  If you&apos;re an early backer, enter your backer key to claim your supporter badge.
                </p>
                {stepThreeErrors.backerKey ? <p className="auth-entry-field-error">{stepThreeErrors.backerKey}</p> : null}
              </div>

              <div className={`auth-entry-legal-check${!legalAccepted && stepThreeErrors.form === LEGAL_REQUIRED_MESSAGE ? " has-error" : ""}`}>
                <label className="auth-entry-legal-label" htmlFor="signup-legal-check">
                  <input
                    id="signup-legal-check"
                    type="checkbox"
                    checked={legalAccepted}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setLegalAccepted(checked);
                      if (checked) {
                        setStepThreeErrors((prev) => (
                          prev.form === LEGAL_REQUIRED_MESSAGE ? { ...prev, form: "" } : prev
                        ));
                      }
                    }}
                  />
                  <span>
                    I agree to the <Link to="/terms?from=register" target="_blank" rel="noopener noreferrer">Terms of Service</Link> and{" "}
                    <Link to="/privacy?from=register" target="_blank" rel="noopener noreferrer">Privacy Policy</Link>.
                  </span>
                </label>
              </div>

              <div className="auth-entry-inline-actions">
                <button
                  type="submit"
                  className={`auth-entry-submit${!legalAccepted ? " is-blocked" : ""}`}
                  aria-disabled={busy.complete || tokenExpired || !legalAccepted}
                  onClick={() => {
                    if (!legalAccepted) {
                      toast.error(LEGAL_REQUIRED_MESSAGE, { id: "signup-legal-required" });
                    }
                  }}
                  disabled={busy.complete || tokenExpired}
                >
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
          Already have an account? <Link to={withNextQuery("/login", nextPath)}>Log in</Link>
        </p>
      </div>
    </AuthShell>
  );
}
