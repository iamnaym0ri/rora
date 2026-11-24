import { createSessionRefresh } from "./platform/lifecycleRecovery.js";
import useStoreAgeSignalSync from './platform/useStoreAgeSignalSync.js';
import DeletionRecovery from "./components/DeletionRecovery.jsx";
import { loadLegalSelection, readShownLegal, reconcileLegalSelection } from "./pages/legal/currentLegal.js";
import { isInfoPath } from "./pages/legal/infoNavigation.js";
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
import ServiceAccessPlaceholder from './components/ServiceAccessPlaceholder.jsx';
import ServiceNoticeHost from './platform/ServiceNoticeHost.jsx';
import useServiceReadRecovery from './platform/useServiceReadRecovery.js';
import { serviceFailureText } from './api/servicePresentation.js';
import './platform/accountRequests.js';
import { isNativeTrial } from './platform/native.js';
import { nativeSessionBoundary, accountDocumentDestination } from './platform/sessionBoundary.js';
import { recoveryStore } from './platform/browserRecovery.js';
import { cancelMobileOAuth, mobileOAuthAccountChanged } from './platform/mobileOAuth.js';
import { ACCOUNT_STATUS, classifyAuthFailure, resolveAccountState } from './main/contracts/accountState.js';
import { confirmSignInRegion, signInRegionRequired } from './pages/auth/signInRegion.js';
import { LOGOUT_SWITCH_BODY, readLogoutOutcome, rememberDeviceLinkNotice } from './platform/accountSwitch.js';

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

// Why a session was lost, for the session boundary (sessionBoundary.js). A
// 401 or 440 ends the web session, not the phone's notification enrollment:
// "session_ended" has the phone ask whether its binding still holds
// (notification contract r5 §8). Only an account that no longer exists is a
// boundary in itself.
function sessionLossReason(error) {
  const code = String(error?.response?.data?.code || "").trim().toLowerCase();
  if (code === "session_user_missing") return "account_missing";
  return "session_ended";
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
    const [legalReadFailure, setLegalReadFailure] = useState(null);
    const legalReadSequence = useRef(0);
    const [legalAccepting, setLegalAccepting] = useState(false);
    // Outcome of the last authoritative /me probe. Feeds resolveAccountState,
    // which is what Phase 3 renders from.
    const [probe, setProbe] = useState({ settled: false });
    // Lets an unreachable-backend retry remember who was signed in without
    // making `refreshUser` depend on render order.
    const userRef = useRef(null);
    // A correct password with 2FA on is a challenge, not a session. Tracked
    // here so the account state can name it; the server is still the authority
    // (req.session.pendingTwoFactor), and this flag grants nothing.
    const [twoFactorPending, setTwoFactorPending] = useState(false);
    // `refreshUser` is a plain function redefined each render; the retry
    // callback stays stable by reaching it through a ref.
    const refreshUserRef = useRef(null);
    const refreshFlight = useRef(null);
    refreshFlight.current ??= createSessionRefresh({ boundary: nativeSessionBoundary });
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
    useEffect(() => {
        userRef.current = user;
    }, [user]);

    const setAuthedUser = (nextUser, source = "manual", { reason = null } = {}) => {
        const nativeAccount = nextUser?.id ? String(nextUser.id) : null;
        const previousAccount = nativeSessionBoundary.account();
        if (previousAccount !== nativeAccount) {
            nativeSessionBoundary.reset(nativeAccount, {
                reason: reason || (nativeAccount ? (previousAccount ? "account_change" : "session_start") : "session_ended"),
            });
            // Release 2.2.16: an app sign-in belongs to the account it began under; only a change to another
            // account ends it (a fresh process learning the same account is still signed in does not).
            if (isNativeTrial()) mobileOAuthAccountChanged(nativeAccount);
        }
        const nextDocument = isNativeTrial()
            ? accountDocumentDestination(realtimeAccountIdRef.current, nativeAccount)
            : null;
        if (nextDocument) {
            closeRealtime();
            realtimeAccountIdRef.current = null;
            setUser(null);
            setLoading(true);
            // The boundary kept each account's own unsent work (2.2.19n addendum: drafts per account; a sign-out
            // erases that account's). Finish the disk checkpoint before dropping the native document.
            const generation = nativeSessionBoundary.capture();
            void recoveryStore.flush().finally(() => {
                if (nativeSessionBoundary.current(generation)) window.location.replace(nextDocument);
            });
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
            setProbe({ settled: true, user: null });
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
        setProbe({ settled: true, user: nextUser });
    };

    //timeout useEffect
    useEffect(() => {
        window.onSessionTimeout = () =>{
            setAuthedUser(null, "session", { reason: "session_ended" });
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
      const initialGeneration = nativeSessionBoundary.capture();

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
        let lastFailure = null;
        for (let index = 0; index < attemptDelays.length; index += 1) {
          const delay = attemptDelays[index];
          if (delay > 0) {
            await wait(delay);
          }
          if (cancelled || !nativeSessionBoundary.current(initialGeneration)) return;

          try {
            const res = await axios.get("/rora/main/me", { withCredentials: true });
            if (cancelled || !nativeSessionBoundary.current(initialGeneration)) return;
            authed = res?.data?.user || null;
            lastFailure = null;
            if (authed) break;
          } catch (error) {
            if (cancelled || !nativeSessionBoundary.current(initialGeneration)) return;
            // The app update host owns this reply, above Auth. It says nothing
            // about the session and must not trigger OAuth retries or logout.
            if (error?.roraAppUpdate) return;
            lastFailure = error;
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

        if (cancelled || !nativeSessionBoundary.current(initialGeneration)) return;

        if (authed) {
          setAuthedUser(authed, shouldRetryOAuthSession ? "oauth-session" : "session");
          setProbe({ settled: true, user: authed });
          setLoading(false);
          return;
        }

        // A backend we could not reach has told us nothing about the account.
        // Signing the person out here is a guess, and on a phone — which cold
        // starts offline routinely — it is usually the wrong one. Hold the
        // session, surface a retryable state, and do not navigate anywhere.
        if (lastFailure && classifyAuthFailure(lastFailure).status === ACCOUNT_STATUS.BACKEND_UNAVAILABLE) {
          setProbe({ settled: true, failure: lastFailure, lastKnownUser: null });
          setLoading(false);
          return;
        }

        setAuthedUser(null);
        setProbe({ settled: true, failure: lastFailure, user: null });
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
            const res = await axios.post("/rora/main/login", {
                identifier, password,
                ...(options.oauthLinkToken ? { oauthLinkToken: options.oauthLinkToken } : {}),
            }, { withCredentials: true });
            // With 2FA on, a correct password is not a session yet — the server
            // returns a challenge and no user. Setting an undefined user here
            // would clear the auth state and look like a failed login.
            if (res.data?.twoFactorRequired) {
                setTwoFactorPending(true);
                return res.data;
            }
            setTwoFactorPending(false);
            // 2.2.19n (N11): a sign-in that could not add its account to this device says so once it shows.
            rememberDeviceLinkNotice(res.data);
            setAuthedUser(res.data.user, source);
            return res.data;
    };

    // Second step of a 2FA login. The pending challenge lives in the session
    // cookie, so only the code travels.
    const verifyTwoFactor = async (code, source = "manual") => {
        let res;
        try { res = await axios.post("/rora/main/auth/2fa/verify", { code }, { withCredentials: true }); }
        catch (error) { if (signInRegionRequired(error)) setTwoFactorPending(false); throw error; }
        setTwoFactorPending(false);
        rememberDeviceLinkNotice(res.data);
        setAuthedUser(res.data.user, source);
        return res.data;
    };

    const confirmRegionLogin = async (region, { signal } = {}) => {
        const generation = nativeSessionBoundary.capture();
        const result = await confirmSignInRegion(axios, region, {
            signal, current: () => nativeSessionBoundary.current(generation),
        });
        setTwoFactorPending(false);
        rememberDeviceLinkNotice(result);
        setAuthedUser(result.user, 'login-region');
        return result;
    };


    //logout
    // 2.2.19n (owner, 20 Nov: N15): Settings' Log out passes `{ switchToNext: true }`. With another live account on
    // this device the server signs it in (S2), and it is adopted as a switch adopts one: the app's document reloads
    // for the new account at /app, and the website starts it at /app. The answer then says `switched`, so the caller
    // does not go to Log in. Without one (or with an API that ignores the flag), the account is signed out as before.
    const logout = async (options) => {
        const switchToNext = options?.switchToNext === true;
        nativeSessionBoundary.reset(null, { reason: "logout" });
        if (isNativeTrial()) await cancelMobileOAuth();
        // Close the prior account's stream before the network request. Even if
        // logout fails, no session-bound subscription remains open in this tab.
        closeRealtime();
        const result = await axios.post("/rora/main/logout", switchToNext ? { ...LOGOUT_SWITCH_BODY } : {}, { withCredentials: true });
        const outcome = switchToNext ? readLogoutOutcome(result?.data) : null;
        if (outcome?.switched) {
            clearPendingOAuthIntent();
            let next = outcome.user;
            if (!next) {
                try { next = (await axios.get("/rora/main/me", { withCredentials: true }))?.data?.user || null; }
                catch { next = null; }
            }
            if (next?.id != null) {
                setAuthedUser(next, "account-switch");
                if (!isNativeTrial()) window.location.replace("/app");
            } else {
                // The next account's session is set; the next document reads it through /me.
                void recoveryStore.flush().finally(() => window.location.replace("/app"));
            }
            return { ...result, switched: true, account: outcome.account };
        }
        setAuthedUser(null);
        clearPendingOAuthIntent();
        return result;
    };

    //refresh
    const refreshUser = ({ clearOnError = true, source = "session" } = {}) => refreshFlight.current(
        signal => axios.get("/rora/main/me", { withCredentials: true, signal }),
        res => { setAuthedUser(res.data.user, source); return res.data.user; },
        err => {
            if (err?.roraAppUpdate) return null;
            if (shouldInvalidateAuthedSession(err)) { setAuthedUser(null, source, { reason: sessionLossReason(err) }); return null; }
            const status = classifyAuthFailure(err).status;
            if (status === ACCOUNT_STATUS.BACKEND_UNAVAILABLE) {
                setProbe(previous => ({ settled: true, failure: err, lastKnownUser: previous?.user || userRef.current || null }));
                return null;
            }
            // A confirmed restriction must gate even a non-clearing foreground
            // refresh. Retain that account's drafts, invalidate active work.
            closeRealtime();
            nativeSessionBoundary.reset(nativeSessionBoundary.account(), { reason: "restricted" });
            setProbe({ settled: true, failure: err, user: null });
            if (clearOnError) setUser(null);
            return null;
        },
    );
    refreshUserRef.current = refreshUser;

    const refreshLegalStatus = useCallback(async () => {
        const generation = nativeSessionBoundary.capture();
        const sequence = ++legalReadSequence.current;
        const current = () => nativeSessionBoundary.current(generation) && sequence === legalReadSequence.current;
        if (!user?.id) {
            setLegalStatus(null);
            setLegalError("");
            setLegalLoading(false);
            setLegalReadFailure(null);
            return null;
        }

        setLegalLoading(true);
        setLegalError("");
        try {
            const response = await axios.get("/rora/main/legal/consent-status", { withCredentials: true });
            if (!current()) return null;
            const normalized = normalizeLegalStatusPayload(response?.data || {});
            setLegalStatus(normalized);
            setLegalReadFailure(null);
            return normalized;
        } catch (err) {
            if (!current()) return null;
            if (err?.roraAppUpdate) return null;
            if (shouldInvalidateAuthedSession(err)) {
                setAuthedUser(null, "session", { reason: sessionLossReason(err) });
                return null;
            }
            const message = serviceFailureText(err, String(err?.response?.data?.message || "Unable to verify policy acceptance status."));
            setLegalReadFailure({ status: err?.response?.status, infrastructure: err?.roraServiceError?.infrastructure === true });
            // Preserve an already-authorized warm view during a dependency
            // outage. A cold gate still has no status and remains closed.
            if (!err?.roraServiceError?.infrastructure) setLegalStatus(null);
            setLegalError(message);
            return null;
        } finally {
            if (current()) setLegalLoading(false);
        }
    }, [user?.id]);
    useServiceReadRecovery('/rora/main/me', () => refreshUserRef.current?.({ clearOnError: false, source: 'retry' }));
    useServiceReadRecovery('/rora/main/legal/consent-status', refreshLegalStatus);

    const acceptLegalPolicies = useCallback(async () => {
        if (!user?.id) return null;
        setLegalAccepting(true);
        setLegalError("");
        try {
            legalSubmissionKey.current ??= createIdempotencyKey();
            // REFINEMENT 2.2.19z (#2700): the pair the server has in force (currentLegal.js), never only the bundle's.
            const shownLegal = await readShownLegal(legalSubmissionKey.current);
            const response = await axios.post("/rora/main/legal/accept", { acceptedTerms: true, acceptedPrivacy: true, shownLegal }, { withCredentials: true });
            const normalized = normalizeLegalStatusPayload(response?.data || {});
            setLegalStatus(normalized);
            return normalized;
        } catch (err) {
            if (shouldInvalidateAuthedSession(err)) {
                setAuthedUser(null, "session", { reason: sessionLossReason(err) });
                return null;
            }
            // The pair changed since it was read (refused, nothing recorded): read it again, so /terms and /privacy
            // show the new versions and the next Accept submits them.
            if (err?.response?.data?.code === "legal_version_stale") {
                legalSubmissionKey.current = null;
                await loadLegalSelection({ refresh: true });
            }
            const message = serviceFailureText(err, String(err?.response?.data?.message || "Unable to record legal acceptance."));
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

    useStoreAgeSignalSync(user?.id, legalStatus?.acceptedAll === true, refreshUser);

    // `delete-account` and `child-safety` join this list for the same reason
    // the others are on it: both stores require them to be reachable, and the
    // people most likely to need them are exactly the ones a gate would stop —
    // someone mid-deletion, or someone who has not accepted a policy update.
    const onLegalDocRoute = isInfoPath(String(location.pathname || ""));
    const legalStatusKnown = Boolean(legalStatus && typeof legalStatus === "object");
    // A pending protective store report is not a missing birthday. If signup's
    // legal receipt also needs recovery, finish that gate before reporting.
    const shouldShowBirthdayGate = Boolean(user?.birthdayRequired) && !legalStatus?.pendingDeletion && !loading && !onLegalDocRoute
        && (user?.eligibilityReviewRequired !== true || legalStatus?.acceptedAll === true);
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
    // REFINEMENT 2.2.19z (#2700): a shown gate reads the pair in force now (before Terms or Privacy is opened), and
    // again when the server requires versions other than the ones read.
    const requiredTerms = legalStatus?.requiredVersions?.terms || null;
    const requiredPrivacy = legalStatus?.requiredVersions?.privacy || null;
    useEffect(() => {
        if (shouldShowLegalGate) void reconcileLegalSelection({ terms: requiredTerms, privacy: requiredPrivacy });
    }, [shouldShowLegalGate, requiredTerms, requiredPrivacy]);
    // Adopt the account's stored appearance theme once a session exists. The
    // device's own copy already painted before the first frame; this only
    // corrects a device that disagrees with the account.
    useAppearanceTheme(user);
    const shouldSuspendChildren = legalStatusPending || shouldShowLegalGate || shouldShowBirthdayGate || shouldShowRecovery;

    // One name for the whole picture, projected from the server's own codes.
    // The gates above still own what this provider renders; this is the stable
    // value Phase 3 reads so it never re-derives an authorization decision.
    const accountState = resolveAccountState({
        probe,
        legalStatus,
        legalKnown: legalStatusKnown,
        twoFactorPending,
    });
    // Retry for an unreachable backend. Never clears the account: an
    // unsuccessful retry leaves the same retryable state in place.
    const retryAccountState = useCallback(
        () => refreshUserRef.current?.({ clearOnError: false, source: "retry" }),
        [],
    );


    return(
        <AuthContext.Provider value={{
            user,
            login,
            verifyTwoFactor,
            confirmRegionLogin,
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
            accountState,
            retryAccountState,
            twoFactorPending,
        }}>
            <ServiceNoticeHost />
            {shouldSuspendChildren ? null : children}
            {legalStatusPending && !legalError ? <LoadingState fullScreen label="Loading Rora" /> : null}
            {Boolean(user?.birthdayRequired) && !legalStatus?.pendingDeletion && !loading
              && (user?.eligibilityReviewRequired !== true || legalStatus?.acceptedAll === true)
              ? <div hidden={onLegalDocRoute} inert={onLegalDocRoute}><BirthdayCompletion /></div> : null}
            {shouldShowRecovery && <DeletionRecovery pending={legalStatus.pendingDeletion} onRestored={refreshLegalStatus} onExit={logout} />}
            {shouldShowLegalError ? <ServiceAccessPlaceholder onRetry={refreshLegalStatus} busy={legalLoading}
                rateLimited={Number(legalReadFailure?.status) === 429}
                message={legalReadFailure?.infrastructure ? null : legalError} /> : null}
            <LegalConsentOverlay
                visible={shouldShowLegalGate}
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
