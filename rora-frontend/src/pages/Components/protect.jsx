import { useEffect } from "react";
import { Navigate, useNavigate } from "react-router";
import { useAuth } from "../../useAuth.js";
import LoadingState from "../../components/LoadingState.jsx";
import AccountStateScreen from "../../components/AccountStateScreen.jsx";
import ConnectivityBanner from "../../components/ConnectivityBanner.jsx";
import { getCurrentClientPath, withNextQuery } from "../../main/utils/authNext.js";
import { clearPendingOAuthIntent, getPendingOAuthIntent } from "../../main/utils/oauthIntent.js";
import { GATE, resolveGateDecision } from "../../main/contracts/accountGate.js";
import { serverNoticesHidden } from "../../platform/serverNotices.js";

/**
 * The protected-route gate.
 *
 * Renders from `accountState` — the projection of what the server already
 * decided — and never from a bare `user`. The distinction that matters most on
 * a phone: a backend that could not be reached is NOT a sign-out. A cold start
 * offline gets an offline screen with a retry; a session that was already on
 * screen keeps it and gets an inline retry. Only a decisive "no session" from
 * the server sends anyone to sign-in.
 *
 * In the app that inline retry (ConnectivityBanner) stays off with the other
 * server notices (serverNotices.js; owner, 8B: it covered the open DM, and the
 * screen that failed already says what happened, such as a message's "Not
 * confirmed · Tap to retry"). The state still recovers by itself: every
 * return to the app refreshes the session, and so does the phone coming back
 * online.
 */
export default function Protect({ children }) {
    const { accountState, retryAccountState, logout } = useAuth();
    const navigate = useNavigate();
    const pendingOAuth = getPendingOAuthIntent();
    const search = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const decision = resolveGateDecision(accountState, {
        pendingOAuth,
        currentPath: getCurrentClientPath(),
        sessionQuery: search?.get("session") || "",
    });

    // Clearing a stale OAuth intent is a side effect; keep it out of render.
    useEffect(() => {
        if (decision.kind === GATE.REDIRECT && decision.clearPendingOAuth) {
            if (import.meta.env.DEV) {
                console.warn("[oauth-guard] blocked protected route with missing session", {
                    trace: pendingOAuth?.trace || null,
                    provider: pendingOAuth?.provider || null,
                    intent: pendingOAuth?.intent || null,
                });
            }
            clearPendingOAuthIntent();
        }
    }, [decision.kind, decision.clearPendingOAuth, pendingOAuth?.trace, pendingOAuth?.provider, pendingOAuth?.intent]);

    const offlineBanner = decision.banner === "offline";
    const quietOffline = offlineBanner && serverNoticesHidden();
    // Cold-start failures have no warm-session banner. Reuse the same
    // coalesced /me retry on reconnect; its answer still owns every gate.
    const retryOnReconnect = quietOffline || decision.kind === GATE.OFFLINE;
    useEffect(() => {
        if (!retryOnReconnect) return undefined;
        // Android can emit online before DNS/routing is ready. Give that
        // reconnect a bounded tail of retries, using the existing coalesced
        // authority check. A successful or restricted answer leaves this
        // effect and cancels its timer; no account state is inferred here.
        const delays = [2000, 5000, 10000];
        let timer, remaining = 0, running = false, disposed = false;
        const retry = async () => {
            if (disposed || running || navigator.onLine === false) return;
            running = true;
            const user = await Promise.resolve().then(retryAccountState).catch(() => null);
            running = false;
            if (user) remaining = 0;
            if (!disposed && remaining > 0 && navigator.onLine !== false) {
                const delay = delays[delays.length - remaining];
                remaining -= 1;
                timer = window.setTimeout(retry, delay);
            }
        };
        const reconnect = () => {
            window.clearTimeout(timer);
            remaining = delays.length;
            void retry();
        };
        const offline = () => { window.clearTimeout(timer); remaining = 0; };
        window.addEventListener("online", reconnect);
        window.addEventListener("offline", offline);
        return () => {
            disposed = true;
            offline();
            window.removeEventListener("online", reconnect);
            window.removeEventListener("offline", offline);
        };
    }, [retryOnReconnect, retryAccountState]);

    if (decision.kind === GATE.LOADING) {
        return <LoadingState fullScreen />;
    }

    if (decision.kind === GATE.REDIRECT) {
        return <Navigate to={withNextQuery(decision.to, decision.next)} replace />;
    }

    const signOut = async () => {
        try { await logout(); }
        finally { navigate("/login", { replace: true }); }
    };

    if (decision.kind === GATE.OFFLINE || decision.kind === GATE.RESTRICTED) {
        return (
            <AccountStateScreen
                status={accountState.status}
                code={accountState.code}
                suspendedUntil={accountState.suspendedUntil}
                appealEligible={accountState.appealEligible}
                pendingDeletion={accountState.pendingDeletion}
                onRetry={retryAccountState}
                onSignOut={signOut}
            />
        );
    }

    return (
        <>
            {children}
            {offlineBanner && !quietOffline ? <ConnectivityBanner onRetry={retryAccountState} /> : null}
        </>
    );
}
