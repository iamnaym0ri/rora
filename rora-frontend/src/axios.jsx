import axios from "axios";

axios.defaults.baseURL = import.meta.env?.VITE_BACKEND_URL;
axios.defaults.withCredentials = true;
axios.defaults.xsrfCookieName = "XSRF-TOKEN";
axios.defaults.xsrfHeaderName = "X-CSRF-Token";
let cachedCsrfToken = "";
let csrfTokenRequest = null;

const SAFE_METHODS = new Set(["get", "head", "options"]);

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

function buildCsrfUrl() {
    const base = String(axios.defaults.baseURL || "").trim().replace(/\/+$/, "");
    return base ? `${base}/rora/main/csrf` : "/rora/main/csrf";
}

async function fetchCsrfToken({ force = false } = {}) {
    if (!force && cachedCsrfToken) return cachedCsrfToken;
    if (csrfTokenRequest) return csrfTokenRequest;

    csrfTokenRequest = (async () => {
        try {
            const response = await fetch(buildCsrfUrl(), {
                method: "GET",
                credentials: "include",
                headers: { "X-Requested-With": "XMLHttpRequest" },
            });

            if (!response.ok) return "";

            const payload = await response.json().catch(() => ({}));
            const token = String(payload?.token || "").trim();
            if (token) cachedCsrfToken = token;
            return token;
        } catch {
            return "";
        } finally {
            csrfTokenRequest = null;
        }
    })();

    return csrfTokenRequest;
}

axios.interceptors.request.use(async (config) => {
    config.headers = config.headers || {};
    if (!config.headers["X-Requested-With"]) {
        config.headers["X-Requested-With"] = "XMLHttpRequest";
    }

    const method = String(config.method || "get").toLowerCase();
    if (SAFE_METHODS.has(method)) return config;

    let csrfToken =
        getMetaCsrfToken()
        || getCookieValue("XSRF-TOKEN")
        || getCookieValue("csrf_token");

    if (!csrfToken) {
        csrfToken = cachedCsrfToken || await fetchCsrfToken();
    }

    if (csrfToken && !config.headers["X-CSRF-Token"]) {
        config.headers["X-CSRF-Token"] = csrfToken;
    }

    return config;
});

axios.interceptors.response.use(
    res => res,
    async err => {
        const status = Number(err?.response?.status || 0);
        const code = String(err?.response?.data?.code || "").trim().toLowerCase();
        const originalConfig = err?.config;

        if (
            status === 403
            && code === "csrf_invalid"
            && originalConfig
            && originalConfig._csrfRetried !== true
        ) {
            const token = await fetchCsrfToken({ force: true });
            if (token) {
                originalConfig._csrfRetried = true;
                originalConfig.headers = originalConfig.headers || {};
                originalConfig.headers["X-CSRF-Token"] = token;
                return axios.request(originalConfig);
            }
        }

        if(err.response?.status === 440){
            if(typeof window.onSessionTimeout == "function"){
                window.onSessionTimeout();
            }
        }
        return Promise.reject(err);
    }
);

export default axios; 
