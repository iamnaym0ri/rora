import axios from "../../axios.jsx";
import { normalizeVerseKey } from "../utils/verseVisuals.js";

const EVENT_ENDPOINT = "/rora/main/verses/event";
const IMPRESSION_STORAGE_KEY = "rora.main.verses.impressions.v1";
const IMPRESSION_TTL_MS = 10 * 60 * 1000;
const impressionCache = new Map();
let cacheHydrated = false;
const IS_DEV = Boolean(import.meta?.env?.DEV);

function debugLog(...args) {
  if (IS_DEV) {
    console.debug(...args);
  }
}

function normalizeSurface(surface) {
  const value = String(surface || "").trim();
  return value || undefined;
}

function sanitizeContext(context = {}) {
  if (!context || typeof context !== "object" || Array.isArray(context)) return undefined;
  const clean = {};
  for (const [key, value] of Object.entries(context)) {
    if (value == null) continue;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (!trimmed) continue;
      clean[key] = trimmed;
      continue;
    }
    clean[key] = value;
  }
  return Object.keys(clean).length > 0 ? clean : undefined;
}

function safeSessionStorage() {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function nowMs() {
  return Date.now();
}

function pruneImpressionCache(now = nowMs()) {
  for (const [cacheKey, timestamp] of impressionCache.entries()) {
    if (!Number.isFinite(timestamp) || (now - timestamp) >= IMPRESSION_TTL_MS) {
      impressionCache.delete(cacheKey);
    }
  }
}

function hydrateImpressionCache() {
  if (cacheHydrated) return;
  cacheHydrated = true;
  const storage = safeSessionStorage();
  if (!storage) return;

  try {
    const raw = storage.getItem(IMPRESSION_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return;

    const at = nowMs();
    for (const [cacheKey, timestamp] of Object.entries(parsed)) {
      const value = Number(timestamp);
      if (!Number.isFinite(value)) continue;
      if ((at - value) >= IMPRESSION_TTL_MS) continue;
      impressionCache.set(cacheKey, value);
    }
  } catch {
    // Ignore malformed storage payloads.
  }
}

function persistImpressionCache() {
  const storage = safeSessionStorage();
  if (!storage) return;

  try {
    const payload = {};
    for (const [cacheKey, timestamp] of impressionCache.entries()) {
      payload[cacheKey] = timestamp;
    }
    storage.setItem(IMPRESSION_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage write failures.
  }
}

function buildImpressionCacheKey({ verseKey, surface, context, sessionKey }) {
  const explicitKey = String(sessionKey || "").trim();
  if (explicitKey) return explicitKey;

  const key = normalizeVerseKey(verseKey);
  const source = String(surface || "unknown").trim() || "unknown";
  const bucket = String(context?.bucket || "default").trim().toLowerCase() || "default";
  return `${source}:${bucket}:${key || "unknown"}`;
}

function hasRecentImpression(cacheKey, now = nowMs()) {
  hydrateImpressionCache();
  const timestamp = Number(impressionCache.get(cacheKey));
  return Number.isFinite(timestamp) && (now - timestamp) < IMPRESSION_TTL_MS;
}

function rememberImpression(cacheKey, now = nowMs()) {
  hydrateImpressionCache();
  impressionCache.set(cacheKey, now);
  pruneImpressionCache(now);
  persistImpressionCache();
}

export async function emitVerseEvent({ verseKey, eventType, surface, context } = {}) {
  const key = normalizeVerseKey(verseKey);
  const type = String(eventType || "").trim().toLowerCase();
  if (!key || !type) return false;

  const payload = {
    verseKey: key,
    eventType: type,
  };

  const nextSurface = normalizeSurface(surface);
  const nextContext = sanitizeContext(context);
  // Self-Verse templates are shared by many instances. Do not emit an event
  // without an instance lookup; the server cannot safely resolve it. This is
  // optional telemetry, never a reason to interrupt or retry navigation.
  const selfVerse = nextContext?.isPredefined !== true
    && (nextContext?.isPredefined === false || key === "aesthetic_club"
      || String(nextContext?.templateKey || "").toLowerCase() === "aesthetic_club");
  const instanceId = Number(nextContext?.verseId ?? nextContext?.verse_id);
  const slug = String(nextContext?.slug || nextContext?.verseSlug || nextContext?.verse_slug || "").trim();
  if (selfVerse && !(Number.isFinite(instanceId) && instanceId > 0) && !slug) return false;
  if (nextSurface) payload.surface = nextSurface;
  if (nextContext) payload.context = nextContext;

  try {
    await axios.post(EVENT_ENDPOINT, payload, { withCredentials: true });
    return true;
  } catch (error) {
    debugLog("[verseEvents] failed", { payload, message: error?.message });
    return false;
  }
}

export async function emitVerseImpressionOnce({ verseKey, surface, context, sessionKey } = {}) {
  const key = normalizeVerseKey(verseKey);
  if (!key) return false;
  const cacheKey = buildImpressionCacheKey({ verseKey: key, surface, context, sessionKey });
  const at = nowMs();
  if (hasRecentImpression(cacheKey, at)) return false;

  rememberImpression(cacheKey, at);
  return emitVerseEvent({
    verseKey: key,
    eventType: "impression",
    surface,
    context,
  });
}

export function emitVerseEnter({ verseKey, surface, context } = {}) {
  return emitVerseEvent({ verseKey, eventType: "enter", surface, context });
}

export function emitVerseClick({ verseKey, surface, context } = {}) {
  return emitVerseEvent({ verseKey, eventType: "click", surface, context });
}

export function emitVerseDwell({ verseKey, surface, seconds, postId, context } = {}) {
  const dwellSeconds = Number(seconds);
  const pid = postId != null ? Number(postId) : undefined;
  return emitVerseEvent({
    verseKey,
    eventType: "dwell",
    surface,
    context: {
      ...(context || {}),
      seconds: Number.isFinite(dwellSeconds) && dwellSeconds > 0
        ? Number(dwellSeconds.toFixed(2))
        : undefined,
      postId: Number.isFinite(pid) && pid > 0 ? pid : undefined,
    },
  });
}
