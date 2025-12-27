import axios from "axios";

axios.defaults.baseURL = import.meta.env.VITE_BACKEND_URL;
console.log("Backend URL:", import.meta.env.VITE_BACKEND_URL);
axios.defaults.withCredentials = true;

axios.interceptors.response.use(
    res => res,
    err => {
        if(err.response?.status === 440){
            console.log("440 error was caught");
            if(typeof window.onSessionTimeout == "function"){
                window.onSessionTimeout();
            }
        }
        return Promise.reject(err);
    }
);

export default axios; 