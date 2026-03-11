import { Navigate } from "react-router-dom";
import { useAuth } from "../../useAuth.js";
import LoadingState from "../../components/LoadingState.jsx";

export default function Protect({children}){
    const {user, loading} = useAuth();

    if(loading){
        return <LoadingState fullScreen />;
    }

    if (!user) {
        const search = new URLSearchParams(window.location.search);
        const expired = search.get("session");
        return <Navigate to={`/login?session=${expired ? "expired" : "true"}`} replace />;
    }
    
    return children;
}
