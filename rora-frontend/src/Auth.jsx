import { useEffect, useState } from "react";
import axios from "./axios.jsx";
import { useNavigate } from "react-router-dom";
import { AuthContext } from "./authContext.js";
import { clearPendingOAuthIntent, getPendingOAuthIntent } from "./main/utils/oauthIntent.js";

function wait(ms) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export default function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const navigate = useNavigate();

    const setAuthedUser = (nextUser, source = "manual") => {
        if (!nextUser || typeof nextUser !== "object") {
            setUser(null);
            return;
        }
        clearPendingOAuthIntent();
        setUser({ ...nextUser, source });
    };

    //timeout useEffect
    useEffect(() => {
        window.onSessionTimeout = () =>{
            console.log("session expired");
            setUser(null);
            navigate("/login?session=expired", { replace: true });
        };
    }, [navigate]);

    //checks login
    useEffect(() => {
      const checkSession = async () => {
        const pendingOAuth = getPendingOAuthIntent();
        const onAppRoute = typeof window !== "undefined"
          && String(window.location?.pathname || "").startsWith("/app");
        const shouldRetryOAuthSession = !!pendingOAuth && onAppRoute;
        const attemptDelays = shouldRetryOAuthSession ? [0, 250, 750] : [0];

        let authed = null;
        for (const delay of attemptDelays) {
          if (delay > 0) {
            await wait(delay);
          }

          try {
            const res = await axios.get("/rora/main/me", { withCredentials: true });
            authed = res?.data?.user || null;
            if (authed) break;
          } catch {
            // keep retrying
          }
        }

        if (authed) {
          setAuthedUser(authed, shouldRetryOAuthSession ? "oauth-session" : "session");
          setLoading(false);
          return;
        }

        setUser(null);
        if (shouldRetryOAuthSession) {
          clearPendingOAuthIntent();
          navigate("/login?error=session_missing", { replace: true });
        }
        setLoading(false);
      };

      checkSession();
    }, [navigate]);

    //login
    const login = async (identifier, password, source = "manual") => {
        try {
            const res = await axios.post("/rora/main/login", { identifier, password }, { withCredentials: true });
            setAuthedUser(res.data.user, source);
            return res.data;
        } catch (err) {
            console.log("Error inside login:", err);
            throw err; 
        }
    };


    //logout
    const logout = async () => {
        const result = await axios.post("/rora/main/logout", {}, { withCredentials: true });
        setUser(null);
        clearPendingOAuthIntent();
        return result;
    };

    //refresh
    const refreshUser = async ({ clearOnError = true, source = "session" } = {}) => {
        try {
            const res = await axios.get("/rora/main/me", { withCredentials: true });
            setAuthedUser(res.data.user, source);
            return res.data.user;
        } catch (err) {
            console.error("Failed to refresh user:", err);
            if (clearOnError) {
                setUser(null);
            }
            return null;
        }
    };


    return(
        <AuthContext.Provider value={{ user, login, logout, refreshUser, setAuthedUser, loading }}>
            {children}
        </AuthContext.Provider>
    );
}

