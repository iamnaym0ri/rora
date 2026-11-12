import { screenBirthday, birthdayScreenMessage } from "./auth/screenBirthday.js";
import { signupAgeSignal, retainSignupAgeSignal } from '../platform/storeAgeSignals.js';
import { shownLegalSubmission } from "./legal/currentLegal.js";
import { createIdempotencyKey } from "../main/utils/createIdempotencyKey.js";
import InfoLink from "./legal/InfoLink.jsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import toast from "react-hot-toast";
import { isNativeTrial } from '../platform/native.js';
import { startMobileOAuth, isMobileOAuthCancel, MOBILE_OAUTH_SETTLED } from '../platform/mobileOAuth.js';
import axios from "../axios.jsx";
import { useAuth } from "../useAuth.js";
import { validateUsername } from "../main/utils/usernamePolicy.js";
import { buildBackendUrl, getBackendBaseUrl } from "../main/utils/backendUrl.js";
import { loadAuthProviderAvailability, visibleAuthProviders } from "../main/utils/authProviderAvailability.js";
import { normalizeNextPath, withNextQuery } from "../main/utils/authNext.js";
import { getPendingOAuthIntent, setPendingOAuthIntent, clearPendingOAuthIntent } from "../main/utils/oauthIntent.js";
import { describeOAuthError, describeProviderSignupLanding, providerLabel as oauthProviderLabel } from "../main/utils/oauthErrorCopy.js";
import SignupLayout from "./auth/SignupLayout.jsx";
import SignupProgress from "./auth/SignupProgress.jsx";
import SignupPasswordField from "./auth/SignupPasswordField.jsx";
import { accountFieldErrors, passwordConfirmationError } from "./auth/signupValidation.js";
import BirthdayFields from "./auth/BirthdayFields.jsx";
import { birthDateError, birthDateInputError } from "./auth/birthdayPolicy.js";
import SignupClosedOverlay from "./auth/SignupClosedOverlay.jsx";
import SignupGate from './auth/SignupGate.jsx';
import { signupCountryUnavailable, signupGateFailure } from './auth/signupGates.js';
import { nativeSessionBoundary } from '../platform/sessionBoundary.js';
import OAuthProviderIcon from "../main/components/OAuthProviderIcon.jsx";
import {
  WAITLIST_URL_FALLBACK,
  getCachedSignupAvailability,
  loadSignupAvailability,
} from "./auth/signupAvailability.js";

/**
 * OAuth verification checklist:
 * - Login/Register OAuth buttons must use `/rora/main/auth/{provider}/start`.
 * - Settings connect buttons must use `/rora/main/auth/connect/{provider}/start`.
 * - Backend OAUTH_REDIRECT_* envs should be absolute frontend URLs.
 * - Frontend backend origin (VITE_BACKEND_URL) must match callback backend origin.
 */

const ENABLE_OAUTH_TRIPWIRE = String(import.meta.env.VITE_OAUTH_TRIPWIRE || "1").trim() === "1";
const STRIP_QUERY_KEYS = ["error", "provider", "via", "reason", "token", "connected", "oauth_trace", "oauth_bucket", "trace", "oauth_debug"];
const LEGAL_REQUIRED_MESSAGE = "Agree to the Terms of Service and acknowledge the Privacy Policy to create an account.";
const REGISTER_DRAFT_STORAGE_KEY = "rora:signup:register:draft:v1";
const REGISTER_DRAFT_LOCAL_STORAGE_KEY = "rora:signup:register:draft-local:v1";
// Form state and verification credentials live only in this tab's JavaScript
// memory. Purge both historical stores without reading or migrating secrets.
let volatileRegisterDraft = null;
function clearLegacyRegisterDraft() {
  if (typeof window === "undefined") return;
  for (const [storeName, key] of [["sessionStorage", REGISTER_DRAFT_STORAGE_KEY], ["localStorage", REGISTER_DRAFT_LOCAL_STORAGE_KEY]]) {
    try { window[storeName].removeItem(key); } catch { /* Storage can be disabled. */ }
  }
}
function readRegisterDraft() {
  clearLegacyRegisterDraft();
  return volatileRegisterDraft;
}
function writeRegisterDraft(draft) {
  clearLegacyRegisterDraft();
  volatileRegisterDraft = draft;
}
function clearRegisterDraft() {
  clearLegacyRegisterDraft();
  volatileRegisterDraft = null;
}

function normalizeOAuthProvider(value) {
  const clean = String(value || "").trim().toLowerCase();
  if (clean === "google" || clean === "discord" || clean === "apple") return clean;
  return "";
}

function providerLabel(provider) {
  return oauthProviderLabel(provider);
}

function inferOauthProvider(payload, fallbackProvider = "") {
  const directProvider = normalizeOAuthProvider(payload.provider || payload.via);
  if (directProvider) return directProvider;

  const errorCode = String(payload.error || "").trim().toLowerCase();
  if (errorCode.startsWith("google")) return "google";
  if (errorCode.startsWith("discord")) return "discord";
  if (errorCode.startsWith("apple")) return "apple";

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
    reason: String(params.get("reason") || "").trim().toLowerCase(),
    token: String(params.get("token") || "").trim(),
    connected: String(params.get("connected") || "").trim().toLowerCase(),
    oauthTrace: String(params.get("oauth_trace") || "").trim(),
    oauthBucket: String(params.get("oauth_bucket") || "").trim().toLowerCase(),
  };
}

/**
 * Release 2.2.15: `/register?via=<provider>&reason=oauth_not_linked` is where a provider account no Rora account
 * uses lands (web and app alike). Only the provider's name travels; nothing from its profile was kept.
 */
function providerLandingFrom(payload) {
  const provider = normalizeOAuthProvider(payload.via);
  return provider && payload.reason === "oauth_not_linked" && !payload.token && !payload.error ? { provider } : null;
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

export default function Register() {
  const location = useLocation();
  const legalSubmissionKey = useRef(null);
  const navigate = useNavigate();
  const { setAuthedUser } = useAuth();
  const [signupGate, setSignupGate] = useState(() => {
    const code = new URLSearchParams(location.search).get('error');
    return ['country_not_available', 'region_requires_adult'].includes(code) ? code : null;
  });
  const [regionPayload, setRegionPayload] = useState(null);
  const completionBusy = useRef(false);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const nextPath = useMemo(() => {
    const params = new URLSearchParams(location.search || "");
    return normalizeNextPath(params.get("next"), "");
  }, [location.search]);

  const [initialDraft] = useState(readRegisterDraft);
  const [step, setStep] = useState(1);
  const [accountResumeStep, setAccountResumeStep] = useState(null);
  const [signupToken, setSignupToken] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [confirmationChecked, setConfirmationChecked] = useState(false);
  const [verificationCode, setVerificationCode] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [birthdayError, setBirthdayError] = useState("");
  const [eligibilityBlocked, setEligibilityBlocked] = useState(false);
  const [providerLanding, setProviderLanding] = useState(() => providerLandingFrom(parseOAuthParams(location.search)));
  const headingRef = useRef(null);
  useEffect(() => { headingRef.current?.focus({ preventScroll: true }); }, [step]);
  const [backerKey, setBackerKey] = useState("");
  const [backerExpanded, setBackerExpanded] = useState(false);
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [tokenExpired, setTokenExpired] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [skipStepNotice, setSkipStepNotice] = useState("");
  const [oauthNotice, setOauthNotice] = useState(null);
  const [suggestedProviders, setSuggestedProviders] = useState([]);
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
  const cachedSignupAvailability = getCachedSignupAvailability();
  const [signupMode, setSignupMode] = useState(cachedSignupAvailability?.mode || null);
  const [waitlistUrl, setWaitlistUrl] = useState(cachedSignupAvailability?.waitlistUrl || WAITLIST_URL_FALLBACK);
  const oauthDiagnostics = useMemo(() => ({
    backendOrigin: getBackendBaseUrl() || "(missing backend origin)",
    frontendOrigin: typeof window !== "undefined" ? String(window.location?.origin || "(unknown)") : "(unknown)",
  }), []);
  // Two authorities, both required: the build flag says a provider MAY be
  // shown; the server says it is ready (registered, and for Apple able to
  // store the token it revokes at deletion). Until the server answers, only
  // the providers live by default are offered; Apple leads once it is ready.
  const [providerAvailability, setProviderAvailability] = useState(null);
  useEffect(() => {
    let live = true;
    void loadAuthProviderAvailability().then((result) => { if (live) setProviderAvailability(result); });
    return () => { live = false; };
  }, []);
  const visibleProviders = useMemo(() => visibleAuthProviders(providerAvailability), [providerAvailability]);

  const resetErrors = () => {
    setConfirmationChecked(false);
    setStepOneErrors({ email: "", password: "", confirm: "", form: "" });
    setStepTwoErrors({ code: "", form: "" });
    setStepThreeErrors({ username: "", backerKey: "", form: "" });
  };

  const confirmationError = confirmationChecked
    ? passwordConfirmationError(password, confirmPassword)
    : stepOneErrors.confirm;

  const checkPasswordConfirmation = () => {
    if (confirmPassword) setConfirmationChecked(true);
  };

  const startOver = ({ clearCredentials = false } = {}) => {
    setStep(1);
    setAccountResumeStep(null);
    setSignupToken("");
    setVerificationCode("");
    setUsername("");
    setDisplayName("");
    setBirthDate("");
    setBirthdayError("");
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
    const draft = initialDraft;
    if (!draft) return;

    const nextStep = Number(draft.step);
    // Birthdays stay in memory. Recollect only that account detail when a
    // verified/pending draft is restored, then resume its existing token.
    if (draft.signupToken && Number.isInteger(nextStep) && nextStep >= 2 && nextStep <= 4) {
      setAccountResumeStep(Math.min(nextStep, 3));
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
  }, [initialDraft]);

  // Ask the backend whether signups are currently paused so the register flow
  // can raise the centered signup-closed overlay without relying on submit
  // errors alone.
  useEffect(() => {
    let cancelled = false;
    loadSignupAvailability().then((payload) => {
      if (cancelled) return;
      setSignupMode(payload.mode);
      setWaitlistUrl(payload.waitlistUrl);
      if (signupCountryUnavailable(payload)) setSignupGate('country_not_available');
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    writeRegisterDraft({
      step: accountResumeStep || step,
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
    accountResumeStep,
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
        // Same round trip, same vocabulary: say what happened, not what to grep.
        setOauthNotice((current) => current || describeOAuthError("pending_unknown", pending?.provider || ""));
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

    const landing = providerLandingFrom(parsed);
    if (landing) { setProviderLanding(landing); setOauthNotice(null); }
    if (['country_not_available', 'region_requires_adult'].includes(parsed.error)) setSignupGate(parsed.error);
    else if (parsed.token && parsed.via) {
      navigate(withNextQuery(`/register/complete?token=${encodeURIComponent(parsed.token)}&via=${encodeURIComponent(parsed.via)}`, nextPath), {
        replace: true,
      });
      return;
    }

    // Every code the backend can emit now resolves to real copy, including the
    // ones this screen used to drop on the floor. See oauthErrorCopy.js.
    if (parsed.error) {
      const failedProvider = inferOauthProvider(parsed, pending?.provider || "");
      setOauthNotice(describeOAuthError(parsed.error, failedProvider));
    }

    const stripped = stripOAuthQuery(location.search);
    if (stripped !== null) {
      navigate(
        { pathname: location.pathname, search: stripped },
        { replace: true }
      );
    }
  }, [location.pathname, location.search, navigate, nextPath, oauthDiagnostics.backendOrigin, oauthDiagnostics.frontendOrigin]);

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

  // Release 2.2.15 (owner brief 8): every ending of an app sign-in resets "Redirecting...".
  useEffect(() => {
    const reset = () => setBusy((previous) => (previous.oauth ? { ...previous, oauth: "" } : previous));
    window.addEventListener(MOBILE_OAUTH_SETTLED, reset);
    return () => window.removeEventListener(MOBILE_OAUTH_SETTLED, reset);
  }, []);

  const withBusy = async (key, fn) => {
    setBusy((prev) => ({ ...prev, [key]: true }));
    try {
      await fn();
    } finally {
      setBusy((prev) => ({ ...prev, [key]: false }));
    }
  };

  const checkBirthday = async () => {
    if (eligibilityBlocked || signupGate) return false;
    try { await screenBirthday(birthDate); setBirthdayError(""); return true; }
    catch (error) {
      const gate = signupGateFailure(error);
      if (gate && gate !== 'region_required') { setSignupGate(gate); return false; }
      setBirthdayError(birthdayScreenMessage(error));
      if (error?.response?.data?.code === "eligibility_review_required") setEligibilityBlocked(true);
      return false;
    }
  };

  const startOAuth = async (provider) => {
    const cleanProvider = String(provider || "").trim().toLowerCase();
    if (!cleanProvider || busy.oauth || busy.start || eligibilityBlocked || signupGate) return;

    const availability = await loadSignupAvailability();
    setSignupMode(availability.mode);
    setWaitlistUrl(availability.waitlistUrl);
    if (signupCountryUnavailable(availability)) { setSignupGate('country_not_available'); return; }
    if (availability.mode === "waitlist_only") {
      return;
    }

    setBusy((prev) => ({ ...prev, oauth: cleanProvider }));
    // The order is fixed: birthday → provider → complete profile. The
    // birthday is screened in THIS session first, on the web and in the app
    // alike; the server refuses a provider signup from an unscreened session.
    if (!await checkBirthday()) { setBusy(previous => ({ ...previous, oauth: "" })); return; }

    if (isNativeTrial()) {
      // The system browser proves the provider identity and hands back a
      // pending signup token; the bridge then continues at complete-profile
      // inside the app. No session exists until that step succeeds.
      // Release 2.2.15: a refusal is shown in place with the web's sentence; Cancel on iOS says nothing.
      setOauthNotice(null);
      try { await startMobileOAuth(cleanProvider, "signup", nextPath); }
      catch (error) { if (!isMobileOAuthCancel(error)) setOauthNotice(describeOAuthError(error?.oauthCode || "oauth_failed", cleanProvider)); }
      finally { setBusy((previous) => ({ ...previous, oauth: "" })); }
      return;
    }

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

  // No Discord default: with Google live, guessing puts the wrong service name
  // into an error the person is trying to act on.
  const oauthNoticeProvider = normalizeOAuthProvider(oauthNotice?.provider);
  const oauthNoticeProviderLabel = providerLabel(oauthNoticeProvider);

  const handleStepOneSubmit = async (event) => {
    event.preventDefault();
    if (busy.start || busy.oauth || eligibilityBlocked || signupGate) return;

    const invalidBirthday = birthDateInputError(birthDate);
    setBirthdayError(invalidBirthday);
    if (accountResumeStep) {
      if (invalidBirthday || tokenExpired) return;
      let screened = false;
      await withBusy("start", async () => { screened = await checkBirthday(); });
      if (!screened) return;
      setStep(accountResumeStep);
      setAccountResumeStep(null);
      return;
    }

    const trimmedEmail = String(email || "").trim().toLowerCase();
    const nextErrors = accountFieldErrors(trimmedEmail, password, confirmPassword);
    setConfirmationChecked(true);
    setStepOneErrors(nextErrors);
    if (nextErrors.email || nextErrors.password || nextErrors.confirm || invalidBirthday) return;

    await withBusy("start", async () => {
      setStepOneErrors({ email: "", password: "", confirm: "", form: "" });
      setStatusText("");
      setTokenExpired(false);
      setSkipStepNotice("");

      try {
        if (!await checkBirthday()) return;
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
        const gate = signupGateFailure(error);
        if (gate && gate !== 'region_required') { setSignupGate(gate); return; }
        const code = String(error?.response?.data?.code || "").trim();
        const message = String(error?.response?.data?.message || "Unable to start signup right now.");

        if (code === "email_taken" || code === "invalid_email") {
          setStepOneErrors((prev) => ({ ...prev, email: message }));
          // The server tells us HOW that existing account signs in. Offering
          // the button beats telling someone their email is taken and leaving
          // them to guess which of three ways they originally used.
          const providers = Array.isArray(error?.response?.data?.providers)
            ? error.response.data.providers.filter((p) => visibleProviders.includes(normalizeOAuthProvider(p)))
            : [];
          setSuggestedProviders(providers);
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
    if (busy.verify || signupGate) return;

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
        setStatusText("");
      } catch (error) {
        const gate = signupGateFailure(error);
        if (gate && gate !== 'region_required') { setSignupGate(gate); return; }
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
    if (busy.resend || busy.start || signupGate) return;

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
        const gate = signupGateFailure(error);
        if (gate && gate !== 'region_required') { setSignupGate(gate); return; }
        const message = String(error?.response?.data?.message || "Unable to resend verification code.");
        setStepTwoErrors({ code: "", form: message });
      }
    });
  };

  const editBirthday = () => {
    setAccountResumeStep(3);
    setStatusText("");
    setStep(1);
  };

  const handleStepThreeSubmit = async (event) => {
    event.preventDefault();
    if (busy.complete || completionBusy.current || signupGate) return;

    // Parse an optional `username/CLAIMCODE` reservation attempt. The frontend
    // username policy does not allow slashes, so we validate only the username
    // half locally; the backend does the full claim validation.
    const parsedUsername = parseUsernameInput(username);
    const usernameCheck = validateUsername(String(parsedUsername.username || ""));
    if (!usernameCheck.ok) {
      setStep(3);
      setStepThreeErrors({ username: usernameCheck.message, backerKey: "", form: "" });
      return;
    }

    const invalidBirthday = birthDateError(birthDate);
    setBirthdayError(invalidBirthday);
    if (!legalAccepted) setStepThreeErrors(previous => ({ ...previous, form: LEGAL_REQUIRED_MESSAGE }));
    if (invalidBirthday) {
      editBirthday();
      return;
    }
    if (!legalAccepted) return;

    if (!signupToken) {
      setSkipStepNotice("Please verify your email code before profile setup.");
      setStepThreeErrors({ username: "", backerKey: "", form: "Signup session missing. Start over." });
      return;
    }


    await completeProfile();
  };

  // A server-requested state is a continuation of this exact request, including
  // its legal receipt and store signal; never recapture either for the retry.
  const completeProfile = async (continuation = null, generation = nativeSessionBoundary.capture()) => {
    if (completionBusy.current || signupGate || !live.current) return;
    if (!nativeSessionBoundary.current(generation)) {
      setRegionPayload(previous => previous && ({ ...previous, stopped: true, notice: 'This signup session changed. Go to sign in to continue.' }));
      return;
    }
    completionBusy.current = true;
    let payload = continuation;
    await withBusy("complete", async () => {
      setStepThreeErrors({ username: "", backerKey: "", form: "" });
      setStatusText("");
      setSkipStepNotice("");

      try {
        legalSubmissionKey.current ??= createIdempotencyKey();
        if (!payload) {
          const storeAge = await signupAgeSignal();
          payload = {
            signupToken,
            username: String(username || "").trim(),
            name: String(displayName || "").trim() || undefined,
            birthDate,
            ...storeAge,
            backerKey: String(backerKey || "").trim() || undefined,
            acceptedTerms: legalAccepted,
            acceptedPrivacy: legalAccepted,
            shownLegal: shownLegalSubmission(legalSubmissionKey.current),
          };
        }
        if (!live.current || !nativeSessionBoundary.current(generation)) return;
        const response = await axios.post('/rora/main/auth/signup/complete-profile', payload, { withCredentials: true });
        if (!live.current || !nativeSessionBoundary.current(generation)) return;

        const nextUser = response?.data?.user;
        if (!nextUser?.id) throw new Error("Signup did not return a session.");
        setAuthedUser({ ...nextUser, ageSignalPending: response.data.ageSignalPending === true }, "signup");
        retainSignupAgeSignal(response, payload.ageSignal);
        clearRegisterDraft();
        navigate(nextPath || "/app", { replace: true });
      } catch (error) {
        if (!live.current || !nativeSessionBoundary.current(generation)) return;
        const gate = signupGateFailure(error);
        if (gate === 'region_required') { setRegionPayload({ body: payload, generation }); return; }
        if (continuation && (!error.response || error.response.status >= 500)) {
          setRegionPayload(previous => ({ ...previous, stopped: true, notice: "We couldn't confirm account setup. Go to sign in to check your account." }));
          return;
        }
        setRegionPayload(null);
        if (gate) { setSignupGate(gate); return; }
        const code = String(error?.response?.data?.code || "").trim();
        const message = String(error?.response?.data?.message || "Unable to complete signup.");
        const birthdayIssue = error?.response?.data?.details?.find(detail => detail.path === "birthDate");
        if (birthdayIssue || code === "invalid_birth_date" || code === "age_requirement_not_met" || code.startsWith("eligibility_")) {
          setBirthdayError(birthdayIssue?.message || message);
          if (code === "eligibility_review_required") setEligibilityBlocked(true);
          editBirthday();
          return;
        }


        if (
          code === "username_taken" ||
          code.startsWith("invalid_username_") ||
          code === "username_unavailable" ||
          code === "username_claim_expired" ||
          code === "username_reservation_unavailable"
        ) {
          setStep(3);
          setStepThreeErrors({ username: message, backerKey: "", form: "" });
          return;
        }
        if (code === "signup_waitlist_only") {
          // Server flipped into waitlist mode between page load and submit.
          setSignupMode("waitlist_only");
          return;
        }
        if (code === "invalid_backer_key" || code === "backer_key_unavailable") {
          setStep(3);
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
    }).finally(() => { completionBusy.current = false; });
  };

  if (signupGate || regionPayload) return <SignupGate code={signupGate || 'region_required'} nextPath={nextPath} busy={busy.complete}
    stopped={regionPayload?.stopped} notice={regionPayload?.notice}
    onRegionSubmit={region => completeProfile({ ...regionPayload.body, region }, regionPayload.generation)} />;

  return (
    <SignupLayout>
      <div className="auth-entry-card">
        <SignupProgress step={step} />
        <div className="auth-entry-header">
          <p className="auth-entry-kicker">{step === 1 ? "Join the Roraverse" : step === 2 ? "A quick check" : "Your space starts here"}</p>
          <h1 ref={headingRef} tabIndex={-1}>{step === 1 ? (accountResumeStep ? "Your account" : "Create your account") : step === 2 ? "Check your inbox" : "Make it yours"}</h1>
          <p className={step !== 2 ? "signup-intro-copy" : undefined}>{step === 1 ? "Your birthday isn’t public."
            : step === 2 ? `Enter the six-digit code sent to ${email}.`
            : "Choose how you show up in Rora."}</p>
        </div>

        {suggestedProviders.length > 0 ? (
          <div className="auth-entry-inline-actions">
            {suggestedProviders.map((provider) => (
              <button
                key={`suggested-${provider}`}
                type="button"
                className="auth-entry-secondary-btn"
                onClick={() => navigate(withNextQuery("/login", nextPath))}
              >
                {`Sign in with ${providerLabel(provider)}`}
              </button>
            ))}
          </div>
        ) : null}

        {oauthNotice ? (
          <div className={`auth-entry-alert ${oauthNotice.variant}`}>
            {oauthNotice.title ? <p><strong>{oauthNotice.title}</strong></p> : null}
            <p>{oauthNotice.message}</p>
          </div>
        ) : null}
        {oauthNotice ? (
          <div className="auth-entry-inline-actions">
            {/* Only offer a retry when retrying is actually the next step, and
                only name a provider we actually identified. */}
            {oauthNotice.action === "retry" && oauthNoticeProvider ? (
              <button type="button" className="auth-entry-secondary-btn" onClick={() => startOAuth(oauthNoticeProvider)}>
                {`Retry ${oauthNoticeProviderLabel} signup`}
              </button>
            ) : null}
            {oauthNotice.action === "waitlist" ? (
              <a className="auth-entry-secondary-btn" href={waitlistUrl} target="_blank" rel="noreferrer">
                Join the waitlist
              </a>
            ) : null}
            <button type="button" className="auth-entry-secondary-btn" onClick={() => navigate(withNextQuery("/login", nextPath))}>
              Go to sign in
            </button>
          </div>
        ) : null}
        {statusText ? <p className="auth-entry-alert is-neutral">{statusText}</p> : null}
        {skipStepNotice ? <p className="auth-entry-alert is-warning">{skipStepNotice}</p> : null}

        {step === 1 && providerLanding && !accountResumeStep ? (
          <>
            {/* Release 2.2.15: the provider account is not used by any Rora account. The age screen comes first;
                once the birthday passes, the SAME provider continues with the signup intent (startOAuth). */}
            <div className="auth-entry-alert is-neutral" role="status">
              <p>{describeProviderSignupLanding(providerLanding.provider).message}</p>
            </div>
            {stepOneErrors.form ? <p className="auth-entry-alert is-error">{stepOneErrors.form}</p> : null}
            <form noValidate className="auth-entry-form signup-account-form" onSubmit={(event) => { event.preventDefault(); void startOAuth(providerLanding.provider); }}>
              <BirthdayFields compact value={birthDate} onChange={value => { setBirthDate(value); setBirthdayError(""); }} error={birthdayError} disabled={eligibilityBlocked || busy.start || Boolean(busy.oauth)} idPrefix="signup-birthday" />
              <button type="submit" className={`auth-entry-oauth-btn is-${providerLanding.provider}`} disabled={busy.start || Boolean(busy.oauth) || eligibilityBlocked}>
                {busy.oauth === providerLanding.provider ? (
                  <>
                    <span className="auth-entry-inline-spinner" aria-hidden="true" />
                    Redirecting...
                  </>
                ) : (
                  <>
                    <OAuthProviderIcon provider={providerLanding.provider} />
                    Continue with {providerLabel(providerLanding.provider)}
                  </>
                )}
              </button>
            </form>
            <button type="button" className="auth-entry-secondary-btn" disabled={Boolean(busy.oauth)} onClick={() => setProviderLanding(null)}>
              Use email instead
            </button>
          </>
        ) : null}

        {step === 1 && !(providerLanding && !accountResumeStep) ? (
          <>
            {stepOneErrors.form ? <p className="auth-entry-alert is-error">{stepOneErrors.form}</p> : null}
            {!accountResumeStep && visibleProviders.length > 0 ? (
              <>
                <div className="auth-entry-oauth-grid">
                  {visibleProviders.map((provider) => (
                    <button
                      key={provider}
                      type="button"
                      className={`auth-entry-oauth-btn is-${provider}`}
                      aria-label={`Sign up with ${providerLabel(provider)}`}
                      onClick={() => startOAuth(provider)}
                      disabled={Boolean(busy.oauth) || busy.start || eligibilityBlocked}
                    >
                      {busy.oauth === provider ? (
                        <>
                          <span className="auth-entry-inline-spinner" aria-hidden="true" />
                          Redirecting...
                        </>
                      ) : (
                        <>
                          <OAuthProviderIcon provider={provider} />
                          Sign up with {providerLabel(provider)}
                        </>
                      )}
                    </button>
                  ))}
                </div>
                <div className="auth-entry-separator" role="separator" aria-label="Or use your email"><span>or use email</span></div>
              </>
            ) : null}
            <form noValidate className="auth-entry-form signup-account-form" onSubmit={handleStepOneSubmit}>
              {!accountResumeStep && <>
              <div className="auth-entry-field">
                <label htmlFor="signup-email">Email</label>
                <input
                  id="signup-email"
                  aria-invalid={Boolean(stepOneErrors.email)}
                  aria-describedby={stepOneErrors.email ? "signup-email-error" : undefined}
                  type="email"
                  className={stepOneErrors.email ? "is-error" : ""}
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setStepOneErrors((prev) => ({ ...prev, email: "" }));
                  }}
                  autoComplete="email"
                  maxLength={254}
                  required
                />
                {stepOneErrors.email ? <p className="auth-entry-field-error" id="signup-email-error" role="alert">{stepOneErrors.email}</p> : null}
              </div>

              <SignupPasswordField showStrength id="signup-password" label="Password" value={password}
                onChange={event => { setPassword(event.target.value); setStepOneErrors(previous => ({ ...previous, password: "" })); }}
                onBlur={checkPasswordConfirmation}
                error={stepOneErrors.password} hint="At least 8 characters." />
              <SignupPasswordField id="signup-confirm-password" label="Confirm password" value={confirmPassword}
                onChange={event => { setConfirmPassword(event.target.value); setStepOneErrors(previous => ({ ...previous, confirm: "" })); }}
                onBlur={checkPasswordConfirmation}
                error={confirmationError} />
              </>}

              <BirthdayFields compact value={birthDate} onChange={value => { setBirthDate(value); setBirthdayError(""); }} error={birthdayError} disabled={eligibilityBlocked || busy.start || Boolean(busy.oauth)} idPrefix="signup-birthday" />

              <button type="submit" className="auth-entry-submit" disabled={busy.start || Boolean(busy.oauth) || eligibilityBlocked}>
                {busy.start ? (
                  <>
                    <span className="auth-entry-inline-spinner" aria-hidden="true" />
                    Continuing...
                  </>
                ) : "Continue"}
              </button>
            </form>


          </>
        ) : null}

        {step === 2 ? (
          <>
            {stepTwoErrors.form ? <p className="auth-entry-alert is-error">{stepTwoErrors.form}</p> : null}
            <form noValidate className="auth-entry-form" onSubmit={handleVerifySubmit}>
              <div className="auth-entry-field">
                <label htmlFor="signup-code">Verification Code</label>
                <input
                  id="signup-code"
                  aria-invalid={Boolean(stepTwoErrors.code)}
                  aria-describedby={stepTwoErrors.code ? "signup-code-error" : undefined}
                  type="text"
                  inputMode="numeric"
                  className={stepTwoErrors.code ? "is-error" : ""}
                  placeholder="000000"
                  autoComplete="one-time-code"
                  maxLength={6}
                  pattern="[0-9]{6}"
                  value={verificationCode}
                  onChange={(event) => {
                    setVerificationCode(normalizeCode(event.target.value));
                    setStepTwoErrors((prev) => ({ ...prev, code: "" }));
                  }}
                  required
                />
                {stepTwoErrors.code ? <p className="auth-entry-field-error" id="signup-code-error" role="alert">{stepTwoErrors.code}</p> : null}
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
            {stepThreeErrors.form && stepThreeErrors.form !== LEGAL_REQUIRED_MESSAGE ? <p className="auth-entry-alert is-error">{stepThreeErrors.form}</p> : null}
            <form noValidate className="auth-entry-form signup-profile-form" onSubmit={handleStepThreeSubmit}>
              <div className="auth-entry-field">
                <label htmlFor="signup-username">Username</label>
                <input
                  id="signup-username"
                  aria-invalid={Boolean(stepThreeErrors.username)}
                  aria-describedby={stepThreeErrors.username ? "signup-username-error" : undefined}
                  type="text"
                  autoComplete="username"
                  maxLength={64}
                  placeholder="Your unique username"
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
                <p className="auth-entry-helper-copy signup-username-hint">3–30 letters, numbers, underscores or periods. Reserved? Use username/claim code.</p>
                {stepThreeErrors.username ? <p className="auth-entry-field-error" id="signup-username-error" role="alert">{stepThreeErrors.username}</p> : null}
              </div>

              <div className="auth-entry-field">
                <label htmlFor="signup-display-name">Display Name (optional)</label>
                <input
                  id="signup-display-name"
                  type="text"
                  autoComplete="nickname"
                  maxLength={120}
                  placeholder="What should people call you?"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                />
              </div>

              <details className="signup-backer" open={backerExpanded || Boolean(stepThreeErrors.backerKey)} onToggle={event => setBackerExpanded(event.currentTarget.open)}>
                <summary>Have a backer key?</summary>
              <div className="auth-entry-field">
                <label htmlFor="signup-backer-key">Backer key (optional)</label>
                <input
                  id="signup-backer-key"
                  aria-invalid={Boolean(stepThreeErrors.backerKey)}
                  aria-describedby={stepThreeErrors.backerKey ? "signup-backer-key-error" : undefined}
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
                  Claim your early supporter badge.
                </p>
                {stepThreeErrors.backerKey ? <p className="auth-entry-field-error" id="signup-backer-key-error" role="alert">{stepThreeErrors.backerKey}</p> : null}
              </div>
              </details>

              <div className={`auth-entry-legal-check${!legalAccepted && stepThreeErrors.form === LEGAL_REQUIRED_MESSAGE ? " has-error" : ""}`}>
                <label className="auth-entry-legal-label" htmlFor="signup-legal-check">
                  <input
                    id="signup-legal-check"
                    aria-invalid={!legalAccepted && stepThreeErrors.form === LEGAL_REQUIRED_MESSAGE}
                    aria-describedby={stepThreeErrors.form === LEGAL_REQUIRED_MESSAGE ? "signup-legal-error" : undefined}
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
                    I agree to the <InfoLink to="/terms">Terms of Service</InfoLink> and acknowledge the{" "}
                    <InfoLink to="/privacy">Privacy Policy</InfoLink>.
                  </span>
                </label>
                {stepThreeErrors.form === LEGAL_REQUIRED_MESSAGE && <p id="signup-legal-error" className="auth-entry-field-error" role="alert">Agree to the Terms and acknowledge the Privacy Policy.</p>}
              </div>

              <div className="auth-entry-inline-actions">
                <button
                  type="submit"
                  className={`auth-entry-submit${!legalAccepted ? " is-blocked" : ""}`}
                  aria-disabled={busy.complete || tokenExpired}
                  disabled={busy.complete || tokenExpired}
                >
                  {busy.complete ? (
                    <>
                      <span className="auth-entry-inline-spinner" aria-hidden="true" />
                      Finishing...
                    </>
                  ) : "Create account and join Rora"}
                </button>
                <button
                  type="button"
                  className="auth-entry-secondary-btn"
                  onClick={editBirthday}
                  disabled={busy.complete}
                >
                  Edit birthday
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

      {signupMode === "waitlist_only" ? (
        <SignupClosedOverlay
          waitlistUrl={waitlistUrl}
          secondaryTo={withNextQuery("/login", nextPath)}
        />
      ) : null}
    </SignupLayout>
  );
}
