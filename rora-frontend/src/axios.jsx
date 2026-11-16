import { multipartDeadline } from './platform/multipartDeadline.js';
import { localPostRequest } from './verses/postIdentity.js';
import { ownsShowcaseOutcome, ownsVerseDesignOutcome, ownsVersePostingOutcome } from './platform/verseRequestOutcome.js';
import { ownsTakedownOutcome } from './pages/legal/takedownSubmission.js';
import { ownsConnectedAccountOutcome } from './main/settings/connectedAccountsOutcome.js';
import { textScreeningOutcome } from './platform/textScreeningOutcome.js';
import { showTextScreeningNotice } from './platform/textScreeningNotice.jsx';
import axios from "axios";
import toast from 'react-hot-toast';
import { changesVerseHub, notifyVerseHubChanged } from "./api/verseHubInvalidation.js";
import { createMediaDeliveryTracker } from './api/mediaDeliveryProgress.js';
import { CLIENT_HEADER } from './main/contracts/installedClient.js';
import { appVersionPolicy, installedClientHeader } from './platform/installedBuild.js';
import { UPDATE_COPY, appApiRequest, versionGateExempt } from './platform/appVersionPolicy.js';
import {
    classifyServiceError,
} from "./api/serviceError.js";
import { quietServerFailure, serverNoticesHidden } from "./platform/serverNotices.js";
import { serviceNotices } from './api/serviceNoticeStore.js';
import { createOutageConfirmer } from './api/outageConfirmation.js';
import { readNetworkEvidence } from './platform/networkEvidence.js';
import { nativeSessionBoundary } from './platform/sessionBoundary.js';
import { captureServiceReturnFocus } from './platform/serviceNoticeFocus.js';

axios.defaults.baseURL = import.meta.env?.VITE_BACKEND_URL;
axios.defaults.withCredentials = true;
axios.defaults.xsrfCookieName = "XSRF-TOKEN";
axios.defaults.xsrfHeaderName = "X-CSRF-Token";
const configuredTimeout = Number(import.meta.env?.VITE_API_REQUEST_TIMEOUT_MS);
const API_REQUEST_TIMEOUT_MS = Number.isFinite(configuredTimeout)
    ? Math.min(60_000, Math.max(3_000, Math.round(configuredTimeout)))
    : 12_000;
axios.defaults.timeout = API_REQUEST_TIMEOUT_MS;
const uploadAttempts = new WeakMap();
let cachedCsrfToken = "";
let csrfTokenRequest = null;
nativeSessionBoundary.onReset(() => serviceNotices.reset());

const SAFE_METHODS = new Set(["get", "head", "options"]);
// When the page was last hidden, that is, the app went to the background. A
// request that started before then and failed without a response was cut off
// by the phone suspending the app, not by the server (serviceError:
// app_suspended), so it does not raise the outage notice.
let lastHiddenAt = typeof document !== "undefined" && document.hidden ? Date.now() : 0;
if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) lastHiddenAt = Date.now();
    });
}
function interruptedByBackground(config) {
    if (typeof document !== "undefined" && document.hidden) return true;
    const startedAt = Number(config?.roraStartedAt) || 0;
    return startedAt > 0 && lastHiddenAt >= startedAt;
}
let lastMediaWarningAt = -Infinity;
const trackMediaDelivery = createMediaDeliveryTracker({
    fetchStatus: async ticket => {
        const base = String(axios.defaults.baseURL || '').replace(/\/+$/, '');
        const response = await fetch(`${base}/media/delivery-status/${encodeURIComponent(ticket)}`, {
            credentials: 'include', signal: AbortSignal.timeout(5000),
        });
        if (!response.ok) throw new Error('Media progress unavailable');
        return response.json();
    },
    notify: state => {
        // Routine cache propagation is background work, not an action for the
        // person browsing. Only an unresolved update needs a bounded notice.
        if (state === 'complete') toast.dismiss('rora-media-delivery');
        if (state !== 'unconfirmed' || Date.now() - lastMediaWarningAt < 600_000) return;
        // A server-side notice: off in the app unless debugging (serverNotices.js).
        if (serverNoticesHidden()) return;
        lastMediaWarningAt = Date.now();
        toast.error('We couldn’t confirm some media updates. Please try again later.', {
            id: 'rora-media-delivery', duration: 8000,
        });
    },
});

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

// Release 2.2.17 (owner item 6): the full-screen "Can't reach Rora" notice only for a confirmed outage
// (api/outageConfirmation.js). The check is a connection-check request, which never raises a notice itself.
const confirmOutage = createOutageConfirmer({
    probe: () => axios.get('/health', { roraConnectionCheck: true, timeout: 5000 }),
});

async function reportServiceFailure(error) {
    const evidence = await readNetworkEvidence(error);
    const details = classifyServiceError(error, { ...evidence, suspended: interruptedByBackground(error?.config) });
    error.roraServiceError = details;
    if (!interruptedByBackground(error?.config)) {
        const ticket = error?.config?.roraServiceTicket;
        // Not awaited: the caller gets its error at once and shows it in place. A later success for the same
        // request supersedes the ticket inside the store, so a recovered read never raises the notice.
        if (details?.notify) void confirmOutage().then((real) => { if (real) serviceNotices.fail(ticket, details); });
        else serviceNotices.fail(ticket, details);
    }
    return details;
}

axios.interceptors.request.use(async (config) => {
    if (localPostRequest(config)) throw Object.assign(new axios.CanceledError('This post is still being posted.', config), { roraLocalPost: true });
    config.roraStartedAt = Date.now();
    const path = new URL(config.url || '/', config.baseURL || window.location.origin).pathname;
    // No replay after an authoritative version refusal, including background
    // controllers. Keep their exact payload/operation identity with the caller.
    if (appVersionPolicy.isRequired() && appApiRequest(config, axios.defaults.baseURL, window.location.origin)
      && !versionGateExempt(path, String(config.method || 'get').toLowerCase())) {
        const err = new axios.AxiosError(UPDATE_COPY, 'ERR_APP_UPDATE_REQUIRED', config, null, {
            status: 426, data: { ok: false, code: 'update_required', ...appVersionPolicy.getSnapshot().required, message: UPDATE_COPY },
        });
        err.roraAppUpdate = true;
        throw err;
    }
    // This ancillary Verse log is never the user's operation. Its failure
    // must not cover a successful command/editor with the connection dialog.
    // Restrict opt-out to that exact endpoint; foreground and Main requests
    // retain their notice, auth, CSRF and recovery behavior.
    const quietTelemetry = config.roraQuietTelemetry === true
        && String(config.method).toLowerCase() === 'post'
        && /^\/verses\/[^/]+\/operational-telemetry\/command-results$/.test(path);
    // These Verse task pages own their read failures and Retry. Scope the opt-out
    // to explicit safe reads; Main, mutations and every other caller keep notices.
    const localVerseRead = config.roraLocalVerseRead === true
        && String(config.method).toLowerCase() === 'get'
        && /^\/verses\/[1-9]\d*\/(?:recipeState|moderation\/reports(?:\/[1-9]\d*)?|channels\/restricted|channels\/[1-9]\d*\/analytics)$/.test(path);
    // Native Showcase owns its inline read/recovery outcome. Opt-in is only
    // used by that runtime/editor; Main's shared renderers never set this flag.
    const localShowcaseOutcome = ownsShowcaseOutcome(config, path) || ownsVerseDesignOutcome(config, path) || ownsVersePostingOutcome(config, path);
    // Release 2.2.19g: Create Verse polls its assembly's progress about once a
    // second. One missed poll is not the person's operation failing (the
    // assembly request itself keeps its notices), so these exact reads stay quiet.
    const assemblyProgressRead = config.roraAssemblyProgress === true
        && String(config.method).toLowerCase() === 'get'
        && /^\/verses\/generate\/progress\/[A-Za-z0-9-]{8,64}$/.test(path);
    config.roraServiceTicket = serviceNotices.begin({ path, method: config.method, check: config.roraConnectionCheck === true || quietTelemetry || localVerseRead || localShowcaseOutcome || assemblyProgressRead || ownsTakedownOutcome(config, path) || ownsConnectedAccountOutcome(config, path),
        returnFocus: captureServiceReturnFocus(),
        query: JSON.stringify(config.params || {}) + new URL(config.url || '/', config.baseURL || window.location.origin).search,
        operationKey: config.headers?.get?.('Idempotency-Key') || config.headers?.['Idempotency-Key'] || null });
    config.headers = config.headers || {};
    if (typeof FormData !== 'undefined' && config.data instanceof FormData && !config.headers['Idempotency-Key']) {
        if (!uploadAttempts.has(config.data)) uploadAttempts.set(config.data, requestId());
        config.headers['Idempotency-Key'] = uploadAttempts.get(config.data);
    }
    if (!config.headers["X-Requested-With"]) {
        config.headers["X-Requested-With"] = "XMLHttpRequest";
    }
    if (!config.headers["X-Request-ID"]) {
        config.headers["X-Request-ID"] = requestId();
    }
    // Compatibility only. Absent on web, and the server grants nothing on it.
    if (installedClientHeader && !config.headers[CLIENT_HEADER]) {
        config.headers[CLIENT_HEADER] = installedClientHeader;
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

    if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
        config.roraUploadDone?.();
        config.roraUploadDone = multipartDeadline(config);
    }
    return config;
});

axios.interceptors.response.use(
    res => {
        res.config?.roraUploadDone?.();
        if (changesVerseHub(res.config)) notifyVerseHubChanged();
        serviceNotices.succeed(res.config?.roraServiceTicket);
        // An existing same-ID receipt proves this action's service answered.
        // The action controller still owns canonical matching and its journal.
        const receipt = /^\/rora\/main\/actions\/[^/]+\/([^/]+)$/.exec(res.config?.roraServiceTicket?.path || '');
        if (receipt && res.data?.result && typeof res.data.result === 'object') {
            serviceNotices.receipt(res.config.roraServiceTicket, decodeURIComponent(receipt[1]));
        }
        trackMediaDelivery(res.headers?.['x-rora-media-delivery']);
        return res;
    },
    async err => {
        if (err.roraLocalPost) return Promise.reject(err);
        err?.config?.roraUploadDone?.();
        // A response can fail after a durable mutation; still follow its receipt.
        trackMediaDelivery(err?.response?.headers?.['x-rora-media-delivery']);
        const status = Number(err?.response?.status || 0);
        const code = String(err?.response?.data?.code || "").trim().toLowerCase();
        const originalConfig = err?.config;

        if (err.roraAppUpdate || (appApiRequest(originalConfig, axios.defaults.baseURL, window.location.origin) && appVersionPolicy.receive(err))) {
            err.roraAppUpdate = true;
            err.message = UPDATE_COPY;
            // Neither auth recovery, connection Retry nor CSRF replay owns 426.
            return Promise.reject(err);
        }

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
        const screening = textScreeningOutcome(err);
        if (screening) {
            err.message = screening.message;
            err.response.data = { ...err.response.data, message: screening.message, error: screening.message };
            const path = new URL(originalConfig?.url || '/', originalConfig?.baseURL || window.location.origin).pathname;
            if (!ownsVersePostingOutcome(originalConfig, path)) showTextScreeningNotice(screening);
            return Promise.reject(err);
        }
        await reportServiceFailure(err);
        // After classifying it: in the app, a server-side failure carries no
        // server or transport text on to the screen (serverNotices.js).
        return Promise.reject(quietServerFailure(err));
    }
);

export default axios; 
