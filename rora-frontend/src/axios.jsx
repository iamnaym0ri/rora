import axios from "axios";
import toast from "react-hot-toast";
import {
    classifyServiceError,
    formatServiceErrorNotice,
} from "./api/serviceError.js";

axios.defaults.baseURL = import.meta.env?.VITE_BACKEND_URL;
axios.defaults.withCredentials = true;
axios.defaults.xsrfCookieName = "XSRF-TOKEN";
axios.defaults.xsrfHeaderName = "X-CSRF-Token";
const configuredTimeout = Number(import.meta.env?.VITE_API_REQUEST_TIMEOUT_MS);
const API_REQUEST_TIMEOUT_MS = Number.isFinite(configuredTimeout)
    ? Math.min(60_000, Math.max(3_000, Math.round(configuredTimeout)))
    : 12_000;
axios.defaults.timeout = API_REQUEST_TIMEOUT_MS;
let cachedCsrfToken = "";
let csrfTokenRequest = null;
let activeServiceFailure = null;

const SERVICE_STATUS_TOAST_ID = "rora-service-status";
const SERVICE_STATUS_EVENT = "rora:service-status";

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
                signal: AbortSignal.timeout(Math.min(API_REQUEST_TIMEOUT_MS, 5_000)),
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

function requestId() {
    if (typeof globalThis.crypto?.randomUUID === "function") {
        return globalThis.crypto.randomUUID();
    }
    return `client-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function emitServiceStatus(detail) {
    if (typeof window === "undefined" || typeof window.dispatchEvent !== "function") return;
    window.dispatchEvent(new CustomEvent(SERVICE_STATUS_EVENT, { detail }));
}

function reportServiceFailure(error) {
    const details = classifyServiceError(error);
    error.roraServiceError = details;
    if (!details.notify) return details;

    activeServiceFailure = details;
    toast.error(formatServiceErrorNotice(details), {
        id: SERVICE_STATUS_TOAST_ID,
        duration: 10_000,
    });
    emitServiceStatus({ status: "degraded", error: details });
    return details;
}

function reportServiceRecovery(response) {
    if (!activeServiceFailure) return;
    const recoveredFrom = activeServiceFailure;
    activeServiceFailure = null;
    toast.success("Rora's server connection is responding again.", {
        id: SERVICE_STATUS_TOAST_ID,
        duration: 3_500,
    });
    emitServiceStatus({
        status: "available",
        recoveredFrom: recoveredFrom.code,
        requestId: response?.headers?.["x-request-id"] || null,
    });
}

axios.interceptors.request.use(async (config) => {
    config.headers = config.headers || {};
    if (!config.headers["X-Requested-With"]) {
        config.headers["X-Requested-With"] = "XMLHttpRequest";
    }
    if (!config.headers["X-Request-ID"]) {
        config.headers["X-Request-ID"] = requestId();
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
    res => {
        reportServiceRecovery(res);
        return res;
    },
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
        reportServiceFailure(err);
        return Promise.reject(err);
    }
);

export default axios; 
