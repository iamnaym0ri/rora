import DeletionRecovery from "./components/DeletionRecovery.jsx";
import { shownLegalSubmission } from "./pages/legal/currentLegal.js";
import { createIdempotencyKey } from "./main/utils/createIdempotencyKey.js";
import { useCallback, useEffect, useRef, useState } from "react";
import axios from "./axios.jsx";
import { useLocation, useNavigate } from "react-router";
import { AuthContext } from "./authContext.js";
import { getCurrentClientPath, withNextQuery } from "./main/utils/authNext.js";
import { clearPendingOAuthIntent, getPendingOAuthIntent } from "./main/utils/oauthIntent.js";
import { closeRealtime } from "./main/lib/roraRealtimeAdapter.js";
import useAppearanceTheme from "./theme/useAppearanceTheme.js";
import LegalConsentOverlay from "./components/LegalConsentOverlay.jsx";
import BirthdayCompletion from "./pages/auth/BirthdayCompletion.jsx";
import LoadingState from "./components/LoadingState.jsx";
import './platform/accountRequests.js';
import { isNativeTrial } from './platform/native.js';
import { nativeSessionBoundary, accountDocumentDestination } from './platform/sessionBoundary.js';
import { cancelMobileOAuth } from './platform/mobileOAuth.js';

function wait(ms) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function normalizeLegalStatusPayload(payload) {
  const terms = payload?.acceptedTerms || {};
  const privacy = payload?.acceptedPrivacy || {};
  const acceptedTermsCurrent = terms?.isCurrent === true;
  const acceptedPrivacyCurrent = privacy?.isCurrent === true;

  return {
    pendingDeletion: payload.pendingDeletion || null,
    history: payload.history || [],
    evidence: payload.evidence || null,
    requiredVersions: {
      terms: String(payload?.requiredVersions?.terms || "").trim() || null,
      privacy: String(payload?.requiredVersions?.privacy || "").trim() || null,
    },
    acceptedTerms: {
      isCurrent: acceptedTermsCurrent,
      version: String(terms?.version || "").trim() || null,
      acceptedAt: String(terms?.acceptedAt || "").trim() || null,
    },
    acceptedPrivacy: {
      isCurrent: acceptedPrivacyCurrent,
      version: String(privacy?.version || "").trim() || null,
      acceptedAt: String(privacy?.acceptedAt || "").trim() || null,
    },
    acceptedAll:
      payload?.acceptedAll === true
      || (acceptedTermsCurrent && acceptedPrivacyCurrent),
  };
}

function shouldInvalidateAuthedSession(error) {
  const status = Number(error?.response?.status || 0);
  const code = String(error?.response?.data?.code || "").trim().toLowerCase();
  return (
    status === 401
    || status === 440
    || code === "session_user_missing"
    || code === "not_authenticated"
    || code === "unauthorized"
  );
}

export default function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [legalStatus, setLegalStatus] = useState(null);
    const [legalLoading, setLegalLoading] = useState(false);
    const [legalError, setLegalError] = useState("");
    const [legalAccepting, setLegalAccepting] = useState(false);
    const navigate = useNavigate();
    const location = useLocation();
    const realtimeAccountIdRef = useRef(null);
    const legalSubmissionKey = useRef(null);

    // Stash navigate in a ref so effects that should run only once don't have
    // to depend on it. In react-router v6/v7, useNavigate() returns a NEW
    // function reference whenever the location changes, which would otherwise
    // re-fire any effect that lists `navigate` as a dependency.
    const navigateRef = useRef(navigate);
    useEffect(() => {
        navigateRef.current = navigate;
    }, [navigate]);

    const setAuthedUser = (nextUser, source = "manual") => {
        const nativeAccount = nextUser?.id ? String(nextUser.id) : null;
        if (isNativeTrial() && nativeSessionBoundary.account() !== nativeAccount) {
            nativeSessionBoundary.reset(nativeAccount);
            void cancelMobileOAuth();
        }
        const nextDocument = isNativeTrial()
            ? accountDocumentDestination(realtimeAccountIdRef.current, nativeAccount)
            : null;
        if (nextDocument) {
            closeRealtime();
            realtimeAccountIdRef.current = null;
            setUser(null);
            setLoading(true);
            window.location.replace(nextDocument);
            return;
        }
        if (!nextUser || typeof nextUser !== "object") {
            closeRealtime();
            realtimeAccountIdRef.current = null;
            setLegalStatus(null);
            setLegalLoading(false);
            setLegalError("");
            setLegalAccepting(false);
            setUser(null);
            return;
        }
        const nextAccountId = String(nextUser.id ?? nextUser.userId ?? "").trim();
        if (
            realtimeAccountIdRef.current
            && nextAccountId !== realtimeAccountIdRef.current
        ) {
            closeRealtime();
        }
        realtimeAccountIdRef.current = nextAccountId || null;
        clearPendingOAuthIntent();
        setUser({ ...nextUser, source });
    };

    //timeout useEffect
    useEffect(() => {
        window.onSessionTimeout = () =>{
            setAuthedUser(null);
            const nextPath = getCurrentClientPath();
            navigateRef.current(withNextQuery("/login?session=expired", nextPath), { replace: true });
        };
    }, []);

    //checks login — runs ONCE on mount. Do NOT depend on `navigate`: in
    //react-router v7 useNavigate() is rebuilt on every location change, so a
    //`[navigate]` dep would re-fire this effect after every navigation and
    //race against login() (clobbering the freshly-set user via setUser(null)).
    useEffect(() => {
      let cancelled = false;

      const checkSession = async () => {
        const pendingOAuth = getPendingOAuthIntent();
        const pathname = typeof window !== "undefined"
          ? String(window.location?.pathname || "")
          : "";
        const onAuthRoute = /^\/(?:login|register)(?:\/|$)/i.test(pathname);
        const shouldRetryOAuthSession = !!pendingOAuth && !onAuthRoute;
        const attemptDelays = shouldRetryOAuthSession ? [0, 250, 750] : [0];
        const trace = String(pendingOAuth?.trace || "").trim();

        let authed = null;
        for (let index = 0; index < attemptDelays.length; index += 1) {
          const delay = attemptDelays[index];
          if (delay > 0) {
            await wait(delay);
          }
          if (cancelled) return;

          try {
            const res = await axios.get("/rora/main/me", { withCredentials: true });
            if (cancelled) return;
            authed = res?.data?.user || null;
            if (authed) break;
          } catch (error) {
            if (cancelled) return;
            if (shouldRetryOAuthSession && import.meta.env.DEV) {
              console.warn("[oauth-session-retry] /me attempt failed", {
                attempt: `${index + 1}/${attemptDelays.length}`,
                status: Number(error?.response?.status || 0) || "network_or_unknown",
                trace: trace || null,
                provider: pendingOAuth?.provider || null,
                intent: pendingOAuth?.intent || null,
              });
            }
          }
        }

        if (cancelled) return;

        if (authed) {
          setAuthedUser(authed, shouldRetryOAuthSession ? "oauth-session" : "session");
          setLoading(false);
          return;
        }

        setAuthedUser(null);
        if (shouldRetryOAuthSession) {
          if (import.meta.env.DEV) {
            console.error("[oauth-session-retry] exhausted retries; redirecting to login", {
              trace: trace || null,
              provider: pendingOAuth?.provider || null,
              intent: pendingOAuth?.intent || null,
            });
          }
          clearPendingOAuthIntent();
          const params = new URLSearchParams({ error: "session_missing" });
          if (trace) params.set("oauth_trace", trace);
          params.set("oauth_bucket", "session_recovery_failed");
          const nextPath = pendingOAuth?.next || getCurrentClientPath();
          navigateRef.current(withNextQuery(`/login?${params.toString()}`, nextPath), { replace: true });
        }
        setLoading(false);
      };

      checkSession();

      return () => {
        cancelled = true;
      };
    }, []);

    //login
    const login = async (identifier, password, source = "manual", options = {}) => {
        try {
            const res = await axios.post("/rora/main/login", {
                identifier, password,
                ...(options.oauthLinkToken ? { oauthLinkToken: options.oauthLinkToken } : {}),
            }, { withCredentials: true });
            // With 2FA on, a correct password is not a session yet — the server
            // returns a challenge and no user. Setting an undefined user here
            // would clear the auth state and look like a failed login.
            if (res.data?.twoFactorRequired) return res.data;
            setAuthedUser(res.data.user, source);
            return res.data;
        } catch (err) {
            if (!isNativeTrial()) console.error("Error inside login:", err);
            throw err; 
        }
    };

    // Second step of a 2FA login. The pending challenge lives in the session
    // cookie, so only the code travels.
    const verifyTwoFactor = async (code, source = "manual") => {
        const res = await axios.post("/rora/main/auth/2fa/verify", { code }, { withCredentials: true });
        setAuthedUser(res.data.user, source);
        return res.data;
    };


    //logout
    const logout = async () => {
        if (isNativeTrial()) { nativeSessionBoundary.reset(); await cancelMobileOAuth(); }
        // Close the prior account's stream before the network request. Even if
        // logout fails, no session-bound subscription remains open in this tab.
        closeRealtime();
        const result = await axios.post("/rora/main/logout", {}, { withCredentials: true });
        setAuthedUser(null);
        clearPendingOAuthIntent();
        return result;
    };

    //refresh
    const refreshUser = async ({ clearOnError = true, source = "session" } = {}) => {
        const nativeVersion = nativeSessionBoundary.capture();
        try {
            const res = await axios.get("/rora/main/me", { withCredentials: true });
            if (isNativeTrial() && !nativeSessionBoundary.current(nativeVersion)) return null;
            setAuthedUser(res.data.user, source);
            return res.data.user;
        } catch (err) {
            if (isNativeTrial() && !nativeSessionBoundary.current(nativeVersion)) return null;
            if (shouldInvalidateAuthedSession(err)) {
                setAuthedUser(null);
                return null;
            }
            if (!isNativeTrial()) console.error("Failed to refresh user:", err);
            if (clearOnError) {
                setAuthedUser(null);
            }
            return null;
        }
    };

    const refreshLegalStatus = useCallback(async () => {
        if (!user?.id) {
            setLegalStatus(null);
            setLegalError("");
            setLegalLoading(false);
            return null;
        }

        setLegalLoading(true);
        setLegalError("");
        try {
            const response = await axios.get("/rora/main/legal/consent-status", { withCredentials: true });
            const normalized = normalizeLegalStatusPayload(response?.data || {});
            setLegalStatus(normalized);
            return normalized;
        } catch (err) {
            if (shouldInvalidateAuthedSession(err)) {
                setAuthedUser(null);
                return null;
            }
            const message = String(err?.response?.data?.message || "Unable to verify policy acceptance status.");
            setLegalStatus(null);
            setLegalError(message);
            return null;
        } finally {
            setLegalLoading(false);
        }
    }, [user?.id]);

    const acceptLegalPolicies = useCallback(async () => {
        if (!user?.id) return null;
        setLegalAccepting(true);
        setLegalError("");
        try {
            legalSubmissionKey.current ??= createIdempotencyKey();
            const response = await axios.post("/rora/main/legal/accept", { acceptedTerms: true, acceptedPrivacy: true, shownLegal: shownLegalSubmission(legalSubmissionKey.current) }, { withCredentials: true });
            const normalized = normalizeLegalStatusPayload(response?.data || {});
            setLegalStatus(normalized);
            return normalized;
        } catch (err) {
            if (shouldInvalidateAuthedSession(err)) {
                setAuthedUser(null);
                return null;
            }
            const message = String(err?.response?.data?.message || "Unable to record legal acceptance.");
            setLegalError(message);
            return null;
        } finally {
            setLegalAccepting(false);
        }
    }, [user?.id]);

    useEffect(() => {
        if (!user?.id) {
            setLegalStatus(null);
            setLegalLoading(false);
            setLegalError("");
            setLegalAccepting(false);
            return;
        }
        void refreshLegalStatus();
    }, [user?.id, refreshLegalStatus]);

    const onLegalDocRoute = /^\/(?:terms|privacy|contact)(?:\/|$)/i.test(String(location.pathname || ""))
        || /^\/legal\/history\/?$/i.test(String(location.pathname || ""));
    const legalStatusKnown = Boolean(legalStatus && typeof legalStatus === "object");
    const shouldShowBirthdayGate = Boolean(user?.birthdayRequired) && !legalStatus?.pendingDeletion && !loading && !onLegalDocRoute;
    const shouldShowRecovery = Boolean(user && legalStatus?.pendingDeletion) && !loading && !onLegalDocRoute;
    const shouldCheckLegalAccess =
        Boolean(user)
        && !loading
        && !onLegalDocRoute
        && !shouldShowBirthdayGate
        && !shouldShowRecovery;
    // An outstanding status request is not evidence that agreement is missing.
    // Keep protected routes suspended, but only show acceptance after a reply.
    const legalStatusPending = shouldCheckLegalAccess && !legalStatusKnown;
    const shouldShowLegalError = legalStatusPending && Boolean(legalError);
    const shouldShowLegalGate = shouldCheckLegalAccess && legalStatusKnown && legalStatus.acceptedAll !== true;
    useEffect(() => { if (legalStatus?.pendingDeletion) closeRealtime(); }, [legalStatus?.pendingDeletion]);
    // Adopt the account's stored appearance theme once a session exists. The
    // device's own copy already painted before the first frame; this only
    // corrects a device that disagrees with the account.
    useAppearanceTheme(user);
    const shouldSuspendChildren = legalStatusPending || shouldShowLegalGate || shouldShowBirthdayGate || shouldShowRecovery;


    return(
        <AuthContext.Provider value={{
            user,
            login,
            verifyTwoFactor,
            logout,
            refreshUser,
            setAuthedUser,
            loading,
            legalStatus,
            legalLoading,
            legalError,
            legalAccepting,
            refreshLegalStatus,
            acceptLegalPolicies,
        }}>
            {shouldSuspendChildren ? null : children}
            {legalStatusPending && !legalError ? <LoadingState fullScreen label="Loading Rora" /> : null}
            {Boolean(user?.birthdayRequired) && !legalStatus?.pendingDeletion && !loading ? <div hidden={onLegalDocRoute} inert={onLegalDocRoute}><BirthdayCompletion /></div> : null}
            {shouldShowRecovery && <DeletionRecovery pending={legalStatus.pendingDeletion} onRestored={refreshLegalStatus} onExit={logout} />}
            <LegalConsentOverlay
                visible={shouldShowLegalGate || shouldShowLegalError}
                statusUnavailable={shouldShowLegalError}
                loading={legalLoading}
                accepting={legalAccepting}
                error={legalError}
                onAccept={() => {
                    void acceptLegalPolicies();
                }}
                onRetry={() => {
                    void refreshLegalStatus();
                }}
                onExit={logout}
            />
        </AuthContext.Provider>
    );
}
