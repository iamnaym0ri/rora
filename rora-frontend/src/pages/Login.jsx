import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Eye, EyeOff } from "lucide-react";
import toast from "react-hot-toast";
import axios from "../axios.jsx";
import { serviceFailureText } from '../api/servicePresentation.js';
import { useAuth } from "../useAuth.js";
import { buildBackendUrl, getBackendBaseUrl } from "../main/utils/backendUrl.js";
import { authProviderButtons, getRememberedAuthProviderAvailability, loadAuthProviderAvailability, visibleAuthProviders } from "../main/utils/authProviderAvailability.js";
import { normalizeNextPath, withNextQuery } from "../main/utils/authNext.js";
import { getPendingOAuthIntent, setPendingOAuthIntent, clearPendingOAuthIntent } from "../main/utils/oauthIntent.js";
import { isNativeTrial } from '../platform/native.js';
import { startMobileOAuth, isMobileOAuthCancel, MOBILE_OAUTH_SETTLED } from '../platform/mobileOAuth.js';
import { describeOAuthError, providerLabel as oauthProviderLabel } from "../main/utils/oauthErrorCopy.js";
import LoginLayout from "./auth/LoginLayout.jsx";
import SignupClosedOverlay from "./auth/SignupClosedOverlay.jsx";
import { getCachedSignupAvailability, loadSignupAvailability } from "./auth/signupAvailability.js";
import OAuthProviderIcon from "../main/components/OAuthProviderIcon.jsx";
import SignupGate from './auth/SignupGate.jsx';
import { signInRegionRequired } from './auth/signInRegion.js';
import AuthAlert from "./auth/AuthAlert.jsx";
import ErrorToast from "../platform/ErrorToast.jsx";
import { withoutErrorQuery } from "./auth/authErrorQuery.js";
import { addAccountIdentifier, isAddingAccount, withAddAccount } from "../platform/accountSwitch.js";
import { cameFrom, fromScreen, stepBackTo } from "../platform/addAccountGestures.js";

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

  // Deliberately NOT defaulting to Discord any more. With Google live, a wrong
  // guess puts the wrong service's name in an error the person is trying to
  // act on; an unnamed provider is better than a misnamed one.
  return normalizeOAuthProvider(fallbackProvider);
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
    // A non-secret UI hint survives reload; authority stays in the session cookie.
    if (key === 'error' && params.get(key) === 'region_required') continue;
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

/**
 * Turn an OAuth redirect payload into something the person can read and act on.
 *
 * This used to hand-roll five codes and return null for everything else, which
 * meant the most common Google outcome — `oauth_email_match_needs_link`, hit by
 * anyone whose Google address already has a Rora account — produced no message
 * at all. The copy now lives in one shared module and covers every code the
 * backend can emit, with an explicit fallback so an unmapped code still speaks.
 */
function mapOauthNotice(payload, fallbackProvider = "") {
  const provider = inferOauthProvider(payload, fallbackProvider);
  const providerName = providerLabel(provider);

  // Not an error: a half-finished signup that just needs a username.
  if (payload.token && payload.via) {
    return {
      code: "needs_complete",
      title: "Finish setting up your account",
      message: `Your ${providerName} signup just needs a username before you can sign in.`,
      token: payload.token,
      via: payload.via,
      provider,
      variant: "is-warning",
    };
  }

  if (!payload.error) return null;
  return describeOAuthError(payload.error, provider);
}

export default function Login() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, login, verifyTwoFactor, confirmRegionLogin } = useAuth();

  // Release 2.2.19k (J5): signing an account on this device in again (`?account=add&identifier=`) starts at its name.
  const [identifier, setIdentifier] = useState(() => addAccountIdentifier(location.search));
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [oauthBusy, setOauthBusy] = useState("");
  const [oauthNotice, setOauthNotice] = useState(null);
  // Release 2.2.16 (owner brief 4): a closed banner stays closed after a reload: its ?error= (if still in the URL) and
  // the unfinished-sign-in marker that can raise "pending_unknown" are cleared with it.
  const dismissOauthNotice = () => {
    setOauthNotice(null);
    clearPendingOAuthIntent();
    const stripped = withoutErrorQuery(location.search);
    if (stripped !== null) navigate({ pathname: location.pathname, search: stripped }, { replace: true });
  };
  const [oauthEntry, setOauthEntry] = useState(() => parseOAuthParams(location.search));
  // Release 2.2.15: the app reaches the password confirm step by navigating HERE with the web's own signal, possibly
  // while this screen is already open (the person started on Login). Each new arrival (a new navigation key, even
  // with the same address) re-reads the link context; the arrival this screen opened with is read once, below.
  const handledArrival = useRef(location.key);
  const [oauthLink, setOauthLink] = useState(null);
  const [oauthLinkLoading, setOauthLinkLoading] = useState(true);
  const [suggestedProviders, setSuggestedProviders] = useState([]);
  const [lastOauthDebug, setLastOauthDebug] = useState(null);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [signupAvailability, setSignupAvailability] = useState(() => getCachedSignupAvailability());
  const [signupGateOpen, setSignupGateOpen] = useState(false);
  const [signupGateChecking, setSignupGateChecking] = useState(false);
  const [regionStep, setRegionStep] = useState('');
  const [regionNotice, setRegionNotice] = useState('');
  const regionFlight = useRef(null);
  useEffect(() => () => { regionFlight.current?.abort(); regionFlight.current = null; }, []);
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
  // Release 2.2.19n (owner, 20 Nov: N10/N11): opened to add an account, every link to Create account, profile setup
  // or back here keeps the flow (and its way back), and a provider button adds the account (`add_account`: signs an
  // existing account in, or goes on to create one).
  const addingAccount = isAddingAccount(location, user);
  const flowPath = (path) => withAddAccount(withNextQuery(path, nextPath), {
    adding: addingAccount,
    identifier: addAccountIdentifier(location.search),
  });
  // 2.2.19n (N11): the account already signed in when the state step began (adding an account keeps it signed in)
  // is not the sign-in being confirmed: only another account resumes from here.
  const signedInAccount = useRef("");
  signedInAccount.current = String(user?.id ?? "");
  const regionStartAccount = useRef("");
  useEffect(() => {
    regionStartAccount.current = regionStep === 'region_required' ? signedInAccount.current : "";
  }, [regionStep]);
  useEffect(() => {
    // Auth can temporarily unmount this screen while checking legal consent
    // after the confirmed session. Resume navigation from that auth state.
    if (regionStep === 'region_required' && user?.id && String(user.id) !== regionStartAccount.current) navigate(nextPath || '/app', { replace: true });
  }, [regionStep, user?.id, nextPath, navigate]);
  const oauthDiagnostics = useMemo(() => ({
    backendOrigin: getBackendBaseUrl() || "(missing backend origin)",
    frontendOrigin: typeof window !== "undefined" ? String(window.location?.origin || "(unknown)") : "(unknown)",
  }), []);
  // Two authorities, both required: the build flag says a provider MAY be
  // shown; the server says it is ready (registered, and for Apple able to
  // store the token it revokes at deletion). Release 2.2.17 (owner item 26): the screen starts from the last
  // answer this device saw; on a first-ever load the buttons' space is held, invisibly, until the server answers,
  // and then every button appears at once.
  const [providerAvailability, setProviderAvailability] = useState(getRememberedAuthProviderAvailability);
  useEffect(() => {
    let live = true;
    void loadAuthProviderAvailability().then((result) => { if (live) setProviderAvailability(result); });
    return () => { live = false; };
  }, []);
  const visibleProviders = useMemo(() => visibleAuthProviders(providerAvailability), [providerAvailability]);
  const providerButtons = useMemo(() => authProviderButtons(providerAvailability), [providerAvailability]);
  const providerReserve = providerButtons.pending ? { "aria-hidden": true, style: { visibility: "hidden" } } : null;
  // Release 2.2.15 (owner brief 8): every ending of an app sign-in (success, any error, the browser closed on
  // Android, Cancel on iOS) resets "Redirecting...".
  useEffect(() => {
    const reset = () => setOauthBusy("");
    window.addEventListener(MOBILE_OAUTH_SETTLED, reset);
    return () => window.removeEventListener(MOBILE_OAUTH_SETTLED, reset);
  }, []);

  useEffect(() => {
    let cancelled = false;

    axios.get("/rora/main/auth/oauth/link-context", { timeout: 8000 }).then(({ data }) => {
      if (cancelled) return;
      if (data?.twoFactorRequired) setTwoFactorPending(true);
      if (data?.link) {
        setOauthLink(data.link);
        setIdentifier(data.link.identifier);
        setOauthNotice(data.twoFactorRequired ? null : describeOAuthError("oauth_email_match_confirm_link", data.link.provider));
      } else if (oauthEntry.error === "oauth_email_match_confirm_link") {
        setOauthNotice(describeOAuthError("oauth_link_context_unavailable", oauthEntry.provider));
      }
    }).catch(() => {
      if (!cancelled && oauthEntry.error === "oauth_email_match_confirm_link") {
        setOauthNotice(describeOAuthError("oauth_link_context_unavailable", oauthEntry.provider));
      }
    }).finally(() => { if (!cancelled) setOauthLinkLoading(false); });

    return () => { cancelled = true; };
  }, [oauthEntry]);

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
      if ((pending?.intent === "login" || pending?.intent === "add_account") && !sessionNotice) {
        // The diagnostic detail belongs in the console, not on an auth screen.
        setOauthNotice((current) => current || describeOAuthError("pending_unknown", pending?.provider || ""));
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
    if (parsed.error === "oauth_email_match_confirm_link" && location.key !== handledArrival.current) {
      handledArrival.current = location.key;
      setOauthLinkLoading(true);
      setOauthEntry(parsed);
    }
    if (mapped?.action === 'confirm_region') { setRegionStep('region_required'); setOauthNotice(null); }
    if (parsed.error === "oauth_two_factor_required") setTwoFactorPending(true);

    const stripped = stripOAuthQuery(location.search);
    if (stripped !== null) {
      navigate(
        { pathname: location.pathname, search: stripped },
        { replace: true }
      );
    }
  }, [location.key, location.pathname, location.search, navigate, oauthDiagnostics.backendOrigin, oauthDiagnostics.frontendOrigin, sessionNotice]);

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
    if (!oauthNotice?.message || oauthNotice.variant === "is-neutral") return;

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
    const payload = await loadSignupAvailability();
    setSignupAvailability(payload);
    return payload;
  };

  const beginSignupFlow = async ({ provider = "" } = {}) => {
    if (signupGateChecking) return;

    setSignupGateChecking(true);
    try {
      const availability = await resolveSignupAvailability();
      if (availability.available === false && availability.code === 'country_not_available') {
        navigate(flowPath('/register?error=country_not_available'));
        return;
      }
      if (availability.mode === "waitlist_only") {
        setSignupGateOpen(true);
        return;
      }

      if (provider) {
        startOAuth(provider, "signup");
        return;
      }

      // 2.2.19n addendum (owner, 20 Nov): while adding an account, Create account is opened with a note that it came from
      // here; if this Log in was itself opened from Create account, this link steps back to it instead. The screens
      // never pile up, so going back walks them in order: Create account › Log in › where the flow began.
      // #2744 (owner, 24 Nov): signed out too, so Back never alternates between the two (stepBackTo).
      if (cameFrom(location.state, "register")) navigate(-1);
      else navigate(flowPath("/register"), { state: fromScreen("login") });
    } finally {
      setSignupGateChecking(false);
    }
  };

  const startOAuth = async (provider, intent = "login") => {
    const cleanProvider = String(provider || "").trim().toLowerCase();
    const askedIntent = String(intent || "").trim().toLowerCase();
    // N11: from the add-account Log in, "Continue with …" adds the account (server brief 2219n S3).
    const cleanIntent = addingAccount && askedIntent === "login" ? "add_account" : askedIntent;
    if (!cleanProvider) return;

    if (isNativeTrial()) {
      setOauthBusy(cleanProvider);
      setOauthNotice(null);
      // Release 2.2.15: a refusal is shown in place with the web's sentence; Cancel on iOS says nothing.
      try { await startMobileOAuth(cleanProvider, cleanIntent, nextPath); }
      catch (error) { if (!isMobileOAuthCancel(error)) setOauthNotice(describeOAuthError(error?.oauthCode || "oauth_failed", cleanProvider)); }
      finally { setOauthBusy(''); }
      return;
    }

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

  // No Discord default: with Google live, guessing puts the wrong service name
  // into an error the person is trying to act on.
  const oauthNoticeProvider = normalizeOAuthProvider(oauthNotice?.provider);
  const oauthNoticeProviderLabel = providerLabel(oauthNoticeProvider);

  // ── Two-factor challenge ──
  // A correct password with 2FA on returns a challenge instead of a session.
  const [twoFactorPending, setTwoFactorPending] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState("");

  const beginRegionSignIn = () => {
    setPassword(''); setTwoFactorCode(''); setTwoFactorPending(false); setOauthNotice(null);
    setRegionNotice(''); setRegionStep('region_required');
    navigate(flowPath('/login?error=region_required'), { replace: true });
  };
  const returnToSignIn = (event, notice = '') => {
    event?.preventDefault();
    regionFlight.current?.abort(); regionFlight.current = null;
    setRegionStep(''); setRegionNotice(''); setSubmitting(false); setPassword(''); setTwoFactorCode('');
    setTwoFactorPending(false); setOauthNotice(null); setOauthLink(null);
    setErrors({ identifier: '', password: '', form: notice });
    navigate(flowPath('/login'), { replace: true });
  };
  const handleRegionSubmit = async region => {
    if (regionFlight.current || submitting) return;
    const controller = new AbortController(); regionFlight.current = controller;
    setSubmitting(true); setRegionNotice('');
    try {
      await confirmRegionLogin(region, { signal: controller.signal });
      if (regionFlight.current !== controller || controller.signal.aborted) return;
      navigate(nextPath || '/app', { replace: true });
    } catch (error) {
      if (regionFlight.current !== controller || controller.signal.aborted) return;
      const status = error?.response?.status, code = error?.response?.data?.code;
      if (status === 401 && code === 'region_confirmation_expired') {
        returnToSignIn(null, 'Sign in again to continue.');
      } else if (status === 403 && code === 'region_requires_adult') {
        setRegionStep('region_requires_adult');
      } else {
        const message = status === 400 && code === 'invalid_region' ? 'Choose your state to continue.'
          : 'We couldn’t finish signing you in. Your selection is kept. Try again.';
        setRegionNotice(message); toast.error(message);
      }
    } finally {
      if (regionFlight.current === controller) { regionFlight.current = null; setSubmitting(false); }
    }
  };

  // The confirm-link step's two exits. Both end the server's pending connection; "Return to login" also empties
  // the fields, so the person is back on the ordinary login with every provider.
  const cancelOauthLink = async ({ returnToLogin = false } = {}) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await axios.delete("/rora/main/auth/oauth/link-context");
      setOauthLink(null);
      setOauthNotice(null);
      setSuggestedProviders([]);
      if (returnToLogin) {
        clearPendingOAuthIntent();
        setIdentifier("");
        setPassword("");
        setPasswordVisible(false);
      }
      setErrors({ identifier: "", password: "", form: "" });
    } catch {
      setErrors((prev) => ({ ...prev, form: "Could not cancel the connection request. Please try again." }));
    } finally {
      setSubmitting(false);
    }
  };

  const handleTwoFactorSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    if (twoFactorCode.trim().length !== 6) {
      setErrors((prev) => ({ ...prev, form: "Enter the 6-digit code from your email." }));
      return;
    }

    setSubmitting(true);
    setErrors({ identifier: "", password: "", form: "" });
    try {
      const result = await verifyTwoFactor(twoFactorCode.trim(), "login");
      if (result?.linkedProvider) toast.success(`${providerLabel(result.linkedProvider)} connected. Your password still works.`);
      navigate(nextPath || "/app", { replace: true });
    } catch (error) {
      if (signInRegionRequired(error)) { beginRegionSignIn(); return; }
      const code = String(error?.response?.data?.code || "");
      // An expired or missing challenge means the password step must be redone —
      // dropping back is clearer than leaving them on a code box that cannot work.
      if (code === "challenge_expired" || code === "no_challenge") {
        setTwoFactorPending(false);
        setTwoFactorCode("");
        setPassword("");
      }
      setErrors((prev) => ({
        ...prev,
        form: serviceFailureText(error, String(error?.response?.data?.message || "That code did not work.")),
      }));
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (event) => {
    event.preventDefault();
    if (submitting || oauthLinkLoading) return;

    setSubmitting(true);
    setErrors({ identifier: "", password: "", form: "" });

    try {
      const submittedIdentifier = String(identifier || "").trim();
      const result = await login(submittedIdentifier, password, "login", { oauthLinkToken: oauthLink?.token });
      if (result?.twoFactorRequired) {
        setOauthNotice(null);
        setTwoFactorPending(true);
        setTwoFactorCode("");
        setPassword("");
        return;
      }
      if (result?.linkedProvider) toast.success(`${providerLabel(result.linkedProvider)} connected. Your password still works.`);
      navigate(nextPath || "/app", { replace: true });
    } catch (error) {
      if (signInRegionRequired(error)) { beginRegionSignIn(); return; }
      const status = Number(error?.response?.status || 0);
      const code = String(error?.response?.data?.code || "");
      const message = serviceFailureText(error, String(error?.response?.data?.message || "Unable to log in right now."));
      // Which providers this account can actually sign in with, when the server
      // knows. Drives the inline CTA below the form.
      const providers = Array.isArray(error?.response?.data?.providers)
        ? error.response.data.providers.filter((p) => visibleProviders.includes(normalizeOAuthProvider(p)))
        : [];

      if (code === "account_banned") {
        setErrors((prev) => ({ ...prev, form: "Your account has been permanently banned.", _banned: true }));
      } else if (code === "account_suspended") {
        const until = error?.response?.data?.suspended_until;
        const formattedDate = until ? new Date(until).toLocaleDateString() : "a future date";
        setErrors((prev) => ({
          ...prev,
          form: `Your account has been suspended until ${formattedDate}. You may submit an appeal.`,
          _suspended: true,
        }));
      } else if (status === 404 || code === "account_not_found") {
        // Server copy names the likely causes (typo, different email, signed up
        // with a provider); it is more useful than anything we can say here.
        setErrors((prev) => ({ ...prev, identifier: message }));
      } else if (code === "password_login_unavailable") {
        // Offer the known provider after a password mismatch. An account
        // created through OAuth may or may not have set a real password yet.
        setErrors((prev) => ({ ...prev, form: message }));
        setSuggestedProviders(providers);
      } else if (status === 401) {
        setErrors((prev) => ({ ...prev, password: message }));
        setSuggestedProviders(providers);
      } else {
        setErrors((prev) => ({ ...prev, form: message }));
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (regionStep) return <SignupGate code={regionStep} nextPath={nextPath} loginTo={flowPath('/login')} busy={submitting}
    notice={regionNotice} onRegionSubmit={handleRegionSubmit} onReturn={returnToSignIn} />;

  // 2.2.19h (owner: errors are 5-second toasts): a sign-in failure is a toast; a ban or suspension notice stays in place.
  const formRestriction = Boolean(errors._suspended || errors._banned);

  return (
    <LoginLayout>
      <div className="auth-entry-card">
        <div className="auth-entry-header">
          <p className="auth-entry-kicker">Rora Main</p>
          <h1>Log in</h1>
          <p>Use your account to continue to Main.</p>
        </div>

        {sessionNotice ? <p className="auth-entry-session-note">{sessionNotice}</p> : null}
        {oauthNotice ? (
          <AuthAlert variant={oauthNotice.variant} onDismiss={dismissOauthNotice}>
            <p><strong>{oauthNotice.title}</strong></p>
            <p>{oauthNotice.message}</p>
          </AuthAlert>
        ) : null}
        {/* A ban or suspension stays in place (with the appeal link); other form errors are toasts. */}
        <ErrorToast message={formRestriction ? "" : errors.form} id="login-error" />
        {errors.form && formRestriction ? (
          <AuthAlert variant="is-error" role="alert" onDismiss={() => setErrors((previous) => ({ ...previous, form: "" }))}>
            <p>{errors.form}</p>
            {errors._suspended ? (
              <Link
                to="/appeal"
                state={fromScreen("login")}
                className="auth-entry-appeal-link"
                onClick={(event) => { stepBackTo(event, location.state, "appeal", navigate); }}
              >
                Submit an appeal
              </Link>
            ) : null}
          </AuthAlert>
        ) : null}

        {/* When the server tells us how this account actually signs in, put
            that button here rather than describing it. Someone who created
            their account with Google should not have to work out that the
            answer is further down the page. */}
        {suggestedProviders.length > 0 ? (
          <div className="auth-entry-inline-actions">
            {suggestedProviders.map((provider) => (
              <button
                key={`suggested-${provider}`}
                type="button"
                className="auth-entry-secondary-btn"
                onClick={() => startOAuth(provider, "login")}
                disabled={oauthBusy === provider}
              >
                {`Continue with ${providerLabel(provider)}`}
              </button>
            ))}
            <Link
              to="/forgot-password"
              state={fromScreen("login")}
              className="auth-entry-secondary-btn"
              onClick={(event) => { stepBackTo(event, location.state, "forgot", navigate); }}
            >
              Set a password instead
            </Link>
          </div>
        ) : null}

        {oauthNotice || (oauthLink && !twoFactorPending) ? (
          <div className="auth-entry-inline-actions">
            {oauthLink && !twoFactorPending ? (
              <>
                <button
                  type="button"
                  className="auth-entry-secondary-btn"
                  disabled={submitting}
                  onClick={() => cancelOauthLink()}
                >Continue without connecting</button>
                {/* Release 2.2.17 (owner item 24): changed their mind. The same cancel, then the ordinary
                    login with every provider and empty fields. Kept even after the notice is closed. */}
                <button
                  type="button"
                  className="auth-entry-secondary-btn"
                  disabled={submitting}
                  onClick={() => cancelOauthLink({ returnToLogin: true })}
                >Return to login</button>
              </>
            ) : null}
            {/* Actions come from the notice's `action`, not its code, so every
                retryable failure offers a retry rather than only the handful of
                codes that happened to be spelled out here. */}
            {oauthNotice?.action === "retry" && oauthNoticeProvider ? (
              <button type="button" className="auth-entry-secondary-btn" onClick={() => startOAuth(oauthNoticeProvider, "login")}>
                {`Try ${oauthNoticeProviderLabel} again`}
              </button>
            ) : null}
            {oauthNotice?.action === "retry" || oauthNotice?.action === "password_login" ? (
              <button type="button" className="auth-entry-secondary-btn" onClick={focusPasswordLogin}>
                Sign in with password
              </button>
            ) : null}
            {oauthNotice?.action === "link_or_signup" ? (
              <button type="button" className="auth-entry-secondary-btn" onClick={focusPasswordLogin}>
                Sign in with password
              </button>
            ) : null}
            {oauthNotice?.action === "link_or_signup" && oauthNoticeProvider ? (
              <button
                type="button"
                className="auth-entry-secondary-btn"
                onClick={() => beginSignupFlow({ provider: oauthNoticeProvider })}
              >
                {signupGateChecking ? "Checking signup..." : `Create account with ${oauthNoticeProviderLabel}`}
              </button>
            ) : null}
            {oauthNotice?.action === "waitlist" ? (
              <Link
                className="auth-entry-secondary-btn"
                to={addingAccount ? flowPath("/register") : "/register"}
                state={fromScreen("login")}
                onClick={(event) => { stepBackTo(event, location.state, "register", navigate); }}
              >
                Join the waitlist
              </Link>
            ) : null}
            {oauthNotice?.code === "needs_complete" ? (
              <button
                type="button"
                className="auth-entry-secondary-btn"
                onClick={() => navigate(flowPath(`/register/complete?token=${encodeURIComponent(oauthNotice?.token)}&via=${encodeURIComponent(oauthNotice?.via)}`), { state: fromScreen("login") })}
              >
                Continue signup
              </button>
            ) : null}
          </div>
        ) : null}

        {twoFactorPending ? (
          <form className="auth-entry-form" onSubmit={handleTwoFactorSubmit}>
            <p className="auth-entry-footer-copy">
              We emailed you a 6-digit code. Enter it to finish signing in.
            </p>

            <div className="auth-entry-field">
              <label htmlFor="login-2fa-code">Verification code</label>
              <input
                id="login-2fa-code"
                aria-invalid={Boolean(errors.form)}
                aria-describedby={errors.form ? "login-2fa-code-error" : undefined}
                inputMode="numeric"
                maxLength={6}
                autoFocus
                autoComplete="one-time-code"
                value={twoFactorCode}
                className={errors.form ? "is-error" : ""}
                onChange={(event) => {
                  setTwoFactorCode(event.target.value.replace(/\D/g, ""));
                  setErrors((prev) => ({ ...prev, form: "" }));
                }}
                required
              />
              {/* The alert above already announces this text. */}
              {errors.form ? <p className="auth-entry-field-error" id="login-2fa-code-error">{errors.form}</p> : null}
            </div>

            <button type="submit" className="auth-entry-submit" disabled={submitting}>
              {submitting ? (
                <>
                  <span className="auth-entry-inline-spinner" aria-hidden="true" />
                  Verifying...
                </>
              ) : "Verify and sign in"}
            </button>

            <button
              type="button"
              className="auth-entry-secondary-btn"
              disabled={submitting}
              onClick={async () => {
                setSubmitting(true);
                try {
                  await axios.delete("/rora/main/auth/oauth/link-context");
                  setTwoFactorPending(false);
                  setTwoFactorCode("");
                  setPassword("");
                  setOauthLink(null);
                  setOauthNotice(null);
                  setErrors({ identifier: "", password: "", form: "" });
                } catch {
                  setErrors((prev) => ({ ...prev, form: "Could not restart sign-in. Please try again." }));
                } finally {
                  setSubmitting(false);
                }
              }}
            >
              Start over
            </button>
          </form>
        ) : (
        <form className="auth-entry-form" onSubmit={handleLoginSubmit}>
          <div className="auth-entry-field">
            <label htmlFor="login-identifier">Email or Username</label>
            <input
              ref={identifierRef}
              id="login-identifier"
              aria-invalid={Boolean(errors.identifier)}
              aria-describedby={errors.identifier ? "login-identifier-error" : undefined}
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
            {errors.identifier ? <p className="auth-entry-field-error" id="login-identifier-error" role="alert">{errors.identifier}</p> : null}
          </div>

          <div className="auth-entry-field">
            <label htmlFor="login-password">Password</label>
            <div className="auth-entry-password-shell">
              <input
                ref={passwordRef}
                id="login-password"
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? "login-password-error" : undefined}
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
            {errors.password ? <p className="auth-entry-field-error" id="login-password-error" role="alert">{errors.password}</p> : null}
            <div className="auth-entry-password-footer">
              {/* #2744 (owner, 24 Nov): opened from Forgot password, this steps back to it instead of piling another on. */}
              <Link
                to="/forgot-password"
                state={fromScreen("login")}
                className="auth-entry-link"
                onClick={(event) => { stepBackTo(event, location.state, "forgot", navigate); }}
              >
                Forgot password?
              </Link>
            </div>
          </div>

          <button type="submit" className="auth-entry-submit" disabled={submitting || oauthLinkLoading}>
            {submitting ? (
              <>
                <span className="auth-entry-inline-spinner" aria-hidden="true" />
                Logging in...
              </>
            ) : oauthLink ? `Sign in and connect ${providerLabel(oauthLink.provider)}` : "Log in"}
          </button>
        </form>
        )}

        {!twoFactorPending && !oauthLink && providerButtons.providers.length > 0 ? (
          <>
            <div className="auth-entry-separator" role="separator" aria-label="Or continue with" {...providerReserve}>
              <span>or</span>
            </div>
            <div className="auth-entry-oauth-grid" {...providerReserve}>
              {providerButtons.providers.map((provider) => (
                <button
                  key={provider}
                  type="button"
                  className={`auth-entry-oauth-btn is-${provider}`}
                  onClick={() => startOAuth(provider, "login")}
                  disabled={oauthBusy === provider}
                >
                  {oauthBusy === provider ? (
                    <>
                      <span className="auth-entry-inline-spinner" aria-hidden="true" />
                      Redirecting...
                    </>
                  ) : (
                    <>
                      <OAuthProviderIcon provider={provider} />
                      Continue with {providerLabel(provider)}
                    </>
                  )}
                </button>
              ))}
            </div>
          </>
        ) : null}

        {!oauthLink && !twoFactorPending ? <p className="auth-entry-footer-copy">
          New to Rora?{" "}
          <Link
            to={flowPath("/register")}
            onClick={async (event) => {
              event.preventDefault();
              await beginSignupFlow();
            }}
          >
            {signupGateChecking ? "Checking signup..." : "Create an account"}
          </Link>
        </p> : null}
      </div>

      {signupGateOpen ? (
        <SignupClosedOverlay
          waitlistUrl={signupAvailability?.waitlistUrl}
          onSecondaryClick={focusPasswordLogin}
        />
      ) : null}
    </LoginLayout>
  );
}
