import { Navigate } from "react-router-dom";
import { useAuth } from "../../useAuth.js";

export default function Protect({children}){
    const {user, loading} = useAuth();

    if(loading){
        return <p>Loading...</p>;
    }

    if (!user) {
        const search = new URLSearchParams(window.location.search);
        const expired = search.get("session");
        return <Navigate to={`/?session=${expired ? "expired" : "true"}`} replace />;
    }
    
    return children;
}
