import { Navigate } from "react-router-dom";
import { useAuth } from "../../useAuth.js";
import LoadingState from "../../components/LoadingState.jsx";
import { getCurrentClientPath, withNextQuery } from "../../main/utils/authNext.js";
import { clearPendingOAuthIntent, getPendingOAuthIntent } from "../../main/utils/oauthIntent.js";

export default function Protect({children}){
    const {user, loading} = useAuth();

    if(loading){
        return <LoadingState fullScreen />;
    }

    if (!user) {
        const pendingOAuth = getPendingOAuthIntent();
        if (pendingOAuth) {
            if (import.meta.env.DEV) {
                console.warn("[oauth-guard] blocked protected route with missing session", {
                    trace: pendingOAuth.trace || null,
                    provider: pendingOAuth.provider || null,
                    intent: pendingOAuth.intent || null,
                });
            }
            clearPendingOAuthIntent();
            const params = new URLSearchParams({ error: "session_missing", oauth_bucket: "protect_guard_redirect" });
            if (pendingOAuth.trace) params.set("oauth_trace", pendingOAuth.trace);
            const nextPath = pendingOAuth.next || getCurrentClientPath();
            return <Navigate to={withNextQuery(`/login?${params.toString()}`, nextPath)} replace />;
        }
        const search = new URLSearchParams(window.location.search);
        const expired = search.get("session");
        return <Navigate to={withNextQuery(`/login?session=${expired ? "expired" : "true"}`, getCurrentClientPath())} replace />;
    }
    
    return children;
}
