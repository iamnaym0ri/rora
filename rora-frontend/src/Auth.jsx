import { useEffect, useState } from "react";
import axios from "./axios.jsx"
import { useNavigate } from "react-router-dom";
import { AuthContext } from "./authContext.js";

export default function AuthProvider({children}){
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const navigate = useNavigate();

    //timeout useEffect
    useEffect(() => {
        window.onSessionTimeout = () =>{
            console.log("session expired");
            setUser(null);
            navigate("/?session=expired", { replace: true });
        };
    }, [navigate]);

    //checks login
    useEffect(() => {
      const checkSession = async () => {
        try{
         const res = await axios.get("/rora/main/me", { withCredentials: true }); 
         setUser(res.data.user);
        } catch {
            setUser(null);
        } finally {
            setLoading(false);
        }
      };

      checkSession();
    }, []);

    //login
    const login = async (identifier, password, source = "manual") => {
        try {
            const res = await axios.post("/rora/main/login", { identifier, password });
            console.log("🔥 I got hit");
            console.log(res.data);
            setUser({ ...res.data.user, source });
            return res.data;
        } catch (err) {
            console.log("Error inside login:", err);
            throw err; 
        }
    };


    //logout
    const logout = async () => {
        const result = await axios.post("/rora/main/logout");
        setUser(null);
        console.log("Logged out");
        return result;
    };

    //refresh
    const refreshUser = async () => {
        try {
            console.log("I got hit!");
            const res = await axios.get("/rora/main/me", { withCredentials: true });
            setUser(res.data.user);
            return res.data.user;
        } catch (err) {
            console.error("Failed to refresh user:", err);
            setUser(null);
            return null;
        }
    };


    return(
        <AuthContext.Provider value={{user, login, logout, refreshUser, loading}}>
            {children}
        </AuthContext.Provider>
    );
}

