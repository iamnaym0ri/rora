import { normalizeNextPath } from "./authNext.js";

const OAUTH_PENDING_KEY = "rora.oauth.pending";
const OAUTH_PENDING_TTL_MS = 15 * 60 * 1000;
const OAUTH_TRACE_KEY = "rora.oauth.trace";

function createTraceId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().replace(/-/g, "").slice(0, 16);
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

function parsePending(raw) {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;

    const provider = String(parsed.provider || "").trim().toLowerCase();
    const intent = String(parsed.intent || "").trim().toLowerCase();
    const createdAt = Number(parsed.createdAt || 0);
    const trace = String(parsed.trace || "").trim();
    const next = String(parsed.next || "").trim();
    if (!provider || !intent || !Number.isFinite(createdAt) || createdAt <= 0) return null;

    if (Date.now() - createdAt > OAUTH_PENDING_TTL_MS) return null;
    return { provider, intent, createdAt, trace, next };
  } catch {
    return null;
  }
}

export function setPendingOAuthIntent({ provider, intent, next = "" }) {
  if (typeof window === "undefined") return;
  try {
    const trace = createTraceId();
    const safeNext = normalizeNextPath(next, "");
    const payload = {
      provider: String(provider || "").trim().toLowerCase(),
      intent: String(intent || "").trim().toLowerCase(),
      createdAt: Date.now(),
      trace,
      ...(safeNext ? { next: safeNext } : {}),
    };
    if (!payload.provider || !payload.intent) return;
    window.sessionStorage.setItem(OAUTH_PENDING_KEY, JSON.stringify(payload));
    window.sessionStorage.setItem(OAUTH_TRACE_KEY, trace);
    return payload;
  } catch {
    // ignore
    return null;
  }
}

export function getPendingOAuthIntent() {
  if (typeof window === "undefined") return null;
  try {
    const parsed = parsePending(window.sessionStorage.getItem(OAUTH_PENDING_KEY));
    if (parsed) return parsed;
    window.sessionStorage.removeItem(OAUTH_PENDING_KEY);
    return null;
  } catch {
    return null;
  }
}

export function clearPendingOAuthIntent() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(OAUTH_PENDING_KEY);
    window.sessionStorage.removeItem(OAUTH_TRACE_KEY);
  } catch {
    // ignore
  }
}

export function getLastOAuthTrace() {
  if (typeof window === "undefined") return "";
  try {
    return String(window.sessionStorage.getItem(OAUTH_TRACE_KEY) || "").trim();
  } catch {
    return "";
  }
}
