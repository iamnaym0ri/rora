import { Navigate } from "react-router-dom";
import { useAuth } from "../../useAuth.js";
import LoadingState from "../../components/LoadingState.jsx";
import { clearPendingOAuthIntent, getPendingOAuthIntent } from "../../main/utils/oauthIntent.js";

export default function Protect({children}){
    const {user, loading} = useAuth();

    if(loading){
        return <LoadingState fullScreen />;
    }

    if (!user) {
        const pendingOAuth = getPendingOAuthIntent();
        if (pendingOAuth) {
            clearPendingOAuthIntent();
            return <Navigate to="/login?error=session_missing" replace />;
        }
        const search = new URLSearchParams(window.location.search);
        const expired = search.get("session");
        return <Navigate to={`/login?session=${expired ? "expired" : "true"}`} replace />;
    }
    
    return children;
}
