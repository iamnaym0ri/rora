import axios from "axios";

axios.defaults.baseURL = "https://fictional-tribble-q744jgp9qw9739p96-5000.app.github.dev";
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