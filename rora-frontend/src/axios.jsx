import axios from "axios";

axios.defaults.baseURL = import.meta.env.VITE_BACKEND_URL;
axios.defaults.withCredentials = true;
axios.defaults.xsrfCookieName = "XSRF-TOKEN";
axios.defaults.xsrfHeaderName = "X-CSRF-Token";

function getCookieValue(name) {
    if (typeof document === "undefined" || !name) return "";
    const encodedName = `${encodeURIComponent(name)}=`;
    const parts = String(document.cookie || "").split(";");
    for (const chunk of parts) {
        const trimmed = chunk.trim();
        if (!trimmed.startsWith(encodedName)) continue;
        return decodeURIComponent(trimmed.slice(encodedName.length));
    }
    return "";
}

function getMetaCsrfToken() {
    if (typeof document === "undefined") return "";
    const node = document.querySelector('meta[name="csrf-token"]');
    return String(node?.getAttribute("content") || "").trim();
}

axios.interceptors.request.use((config) => {
    config.headers = config.headers || {};
    if (!config.headers["X-Requested-With"]) {
        config.headers["X-Requested-With"] = "XMLHttpRequest";
    }

    const csrfToken =
        getMetaCsrfToken()
        || getCookieValue("XSRF-TOKEN")
        || getCookieValue("csrf_token");
    if (csrfToken && !config.headers["X-CSRF-Token"]) {
        config.headers["X-CSRF-Token"] = csrfToken;
    }

    return config;
});

axios.interceptors.response.use(
    res => res,
    err => {
        if(err.response?.status === 440){
            if(typeof window.onSessionTimeout == "function"){
                window.onSessionTimeout();
            }
        }
        return Promise.reject(err);
    }
);

export default axios; 
