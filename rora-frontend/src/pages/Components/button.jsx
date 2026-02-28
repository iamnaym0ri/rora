import { useNavigate } from "react-router-dom";
import { useAuth } from "../../useAuth.js";
import toast from "react-hot-toast";
import axios from "../../axios.jsx"

export default function Button({route, type, classN, children}){
    const navigate = useNavigate();
    const {logout} = useAuth()

    const logOut = async () => {
        try {
          const res = await logout();
          if(res.status == 200){
            console.log("Logged Out!");
            toast.success("Logged Out Successfully⭐");
            navigate(route, {replace: true});
          }
        } catch (err) {
            console.error("Logout error: ", err);
            toast.error("Logout failed or session expired!");
        }
    }

    const hit = async () => {
       try {
         const res = await axios.get(route);
          if(res.status == 200){
            console.log("It worked!");
            toast.success(res.data.message || "Alert is working fallback");
          }
       } catch (err) {
        console.error("Session Expired", err);
       }
    }

    if(type === "logout"){
        return(
        <button className={classN} onClick={logOut}>{children}</button>
    );
    }else if(type === "nav"){
        return(
        <button className={classN} onClick={() => navigate(route)}>{children}</button>
    );
    }else{
        return(
            <button className={classN} onClick={hit}>{children}</button>
        )
    }
}
