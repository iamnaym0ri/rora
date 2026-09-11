/**
 * Emergency Middleware
 *
 * Checks platform_emergency_state before requests to the main app.
 * Returns 503 when the platform is in an emergency state.
 *
 * - writes_disabled: blocks product writes while authenticated portal actions
 *   continue through their ordinary backend policy gates
 * - full_lockdown: blocks product traffic and all portal operations except the
 *   exact authenticated Root inspection/deactivation recovery chain
 *
 * The database read is bounded, cached briefly, and shared by concurrent
 * requests. A failed refresh opens a short circuit-breaker window so an
 * upstream outage cannot create one stalled Supabase request per HTTP request.
 * Successful admin changes invalidate/prime the local cache immediately.
 */

import { supabase } from "../shared/db.js";
import { logger } from "../shared/logger.js";
import { EMERGENCY_STATES } from "./shared/contracts.js";
import { isPrivPortalApiPath } from "./privilege/privPortalRouteAllowlist.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const VALID_STATES = new Set(Object.values(EMERGENCY_STATES));
const FULL_LOCKDOWN_RECOVERY_API = new Set([
  "GET /csrf",
  "POST /auth/login",
  "GET /auth/me",
  "POST /auth/logout",
  "POST /auth/step-up",
  "POST /auth/execution-intent/issue",
  "GET /emergency/state",
  "POST /emergency/deactivate",
]);

function envDuration(name, fallbackMs, minMs, maxMs) {
  const value = Number(process.env[name]);
  if (!Number.isFinite(value)) return fallbackMs;
  return Math.min(maxMs, Math.max(minMs, Math.round(value)));
}

export const emergencyStateRuntimeConfig = Object.freeze({
  cacheMs: envDuration("EMERGENCY_STATE_CACHE_MS", 1_000, 100, 10_000),
  lookupTimeoutMs: envDuration("EMERGENCY_STATE_LOOKUP_TIMEOUT_MS", 1_500, 250, 5_000),
  failureBackoffMs: envDuration("EMERGENCY_STATE_FAILURE_BACKOFF_MS", 5_000, 500, 30_000),
});

let cachedSnapshot = null;
let nextRefreshAt = 0;
let refreshPromise = null;
let cacheGeneration = 0;
let lastFailureLogAt = 0;

function normalizeState(value) {
  return VALID_STATES.has(value) ? value : EMERGENCY_STATES.NORMAL;
}

function snapshotFromRow(row, now = Date.now()) {
  return {
    state: normalizeState(row?.state),
    message: row?.message || null,
    databaseAvailable: true,
    source: "database",
    lastSuccessfulAt: now,
    unavailableSince: null,
    errorCode: null,
  };
}

function safeError(error) {
  return {
    name: String(error?.name || "Error"),
    code: String(error?.code || "emergency_state_lookup_failed"),
    message: String(error?.message || "Emergency state lookup failed").slice(0, 300),
  };
}

async function queryEmergencyState() {
  const controller = new AbortController();
  let timeout;

  try {
    let query = supabase
      .from("platform_emergency_state")
      .select("state, message")
      .eq("id", 1)
      .single();

    if (typeof query?.abortSignal === "function") {
      query = query.abortSignal(controller.signal);
    }

    const timeoutPromise = new Promise((_, reject) => {
      timeout = setTimeout(() => {
        const error = new Error(
          `Emergency state lookup timed out after ${emergencyStateRuntimeConfig.lookupTimeoutMs}ms`,
        );
        error.name = "EmergencyStateTimeoutError";
        error.code = "EMERGENCY_STATE_TIMEOUT";
        controller.abort(error);
        reject(error);
      }, emergencyStateRuntimeConfig.lookupTimeoutMs);
    });

    const { data, error } = await Promise.race([Promise.resolve(query), timeoutPromise]);
    if (error) {
      const lookupError = new Error(error.message || "Emergency state lookup failed");
      lookupError.name = "EmergencyStateLookupError";
      lookupError.code = error.code || "EMERGENCY_STATE_LOOKUP_FAILED";
      throw lookupError;
    }
    return data;
  } finally {
    clearTimeout(timeout);
  }
}

async function refreshEmergencyState() {
  const generation = cacheGeneration;
  const previousSnapshot = cachedSnapshot;
  const startedAt = Date.now();

  try {
    const row = await queryEmergencyState();
    const nextSnapshot = snapshotFromRow(row);
    if (generation !== cacheGeneration) return cachedSnapshot || nextSnapshot;

    cachedSnapshot = nextSnapshot;
    nextRefreshAt = Date.now() + emergencyStateRuntimeConfig.cacheMs;
    if (previousSnapshot?.databaseAvailable === false) {
      logger.info(
        {
          context: "emergencyState",
          outageMs: previousSnapshot.unavailableSince
            ? Date.now() - previousSnapshot.unavailableSince
            : null,
          recoveryProbeMs: Date.now() - startedAt,
        },
        "Emergency state database lookup recovered",
      );
    }
    return cachedSnapshot;
  } catch (error) {
    if (generation !== cacheGeneration && cachedSnapshot) return cachedSnapshot;

    const failure = safeError(error);
    cachedSnapshot = {
      state: previousSnapshot?.state || EMERGENCY_STATES.NORMAL,
      message: previousSnapshot?.message || null,
      databaseAvailable: false,
      source: previousSnapshot ? "stale_cache" : "safe_fallback",
      lastSuccessfulAt: previousSnapshot?.lastSuccessfulAt || null,
      unavailableSince: previousSnapshot?.databaseAvailable === false
        ? previousSnapshot.unavailableSince
        : Date.now(),
      errorCode: failure.code,
    };
    nextRefreshAt = Date.now() + emergencyStateRuntimeConfig.failureBackoffMs;

    const now = Date.now();
    if (now - lastFailureLogAt >= emergencyStateRuntimeConfig.failureBackoffMs) {
      lastFailureLogAt = now;
      logger.warn(
        {
          context: "emergencyState",
          err: failure,
          retryAfterMs: emergencyStateRuntimeConfig.failureBackoffMs,
          hasLastKnownState: Boolean(previousSnapshot),
        },
        "Emergency state lookup failed; database circuit opened",
      );
    }
    return cachedSnapshot;
  }
}

async function loadEmergencyState() {
  if (cachedSnapshot && Date.now() < nextRefreshAt) {
    return {
      ...cachedSnapshot,
      source: cachedSnapshot.databaseAvailable ? "memory_cache" : cachedSnapshot.source,
    };
  }
  if (refreshPromise) return refreshPromise;

  const pending = refreshEmergencyState();
  refreshPromise = pending;
  try {
    return await pending;
  } finally {
    if (refreshPromise === pending) refreshPromise = null;
  }
}

/**
 * Invalidate the emergency state cache.
 * Called by emergencyService after changing state.
 */
export function invalidateEmergencyCache(nextState = null) {
  cacheGeneration += 1;
  nextRefreshAt = 0;

  if (nextState && typeof nextState === "object") {
    cachedSnapshot = snapshotFromRow(nextState);
    nextRefreshAt = Date.now() + emergencyStateRuntimeConfig.cacheMs;
    return;
  }

  cachedSnapshot = null;
}

function portalRelativePath(pathname, portalToken) {
  const prefix = `/p/${portalToken}`;
  if (!portalToken || !String(pathname || "").startsWith(prefix)) return null;
  const relative = String(pathname || "").slice(prefix.length) || "/";
  return relative.startsWith("/") ? relative : `/${relative}`;
}

/**
 * Pure role-independent edge decision. Recovery API routes still pass through
 * the privilege router, where `platform_kill_switch` enforces Root. The edge
 * deliberately does not trust a role header or decode a session itself.
 */
export function classifyEmergencyRequest({
  state,
  databaseAvailable,
  method,
  portalPath = null,
} = {}) {
  const normalizedMethod = String(method || "GET").toUpperCase();
  const isPortal = portalPath != null;
  const portalApi = isPortal && isPrivPortalApiPath(portalPath);
  const recoveryApi = isPortal && FULL_LOCKDOWN_RECOVERY_API.has(`${normalizedMethod} ${portalPath}`);
  const shellOrAssetRead = isPortal && SAFE_METHODS.has(normalizedMethod) && !portalApi;

  if (!databaseAvailable) {
    return {
      allow: recoveryApi || shellOrAssetRead,
      reason: recoveryApi || shellOrAssetRead ? "portal_recovery" : "database_unavailable",
    };
  }
  if (state === EMERGENCY_STATES.NORMAL) return { allow: true, reason: "normal" };
  if (state === EMERGENCY_STATES.WRITES_DISABLED) {
    if (isPortal) return { allow: true, reason: "portal_operations_during_write_containment" };
    return SAFE_METHODS.has(normalizedMethod)
      ? { allow: true, reason: "read_allowed" }
      : { allow: false, reason: "writes_disabled" };
  }
  if (state === EMERGENCY_STATES.FULL_LOCKDOWN) {
    return {
      allow: recoveryApi || shellOrAssetRead,
      reason: recoveryApi || shellOrAssetRead ? "portal_recovery" : "platform_lockdown",
    };
  }
  return { allow: false, reason: "platform_lockdown" };
}

/**
 * Express middleware. Mount before route handlers.
 */
export default async function emergencyMiddleware(req, res, next) {
  const snapshot = await loadEmergencyState();
  const { state, message } = snapshot;

  const portalToken = process.env.PRIV_PORTAL_TOKEN;
  const relativePortalPath = portalRelativePath(req.path, portalToken);
  const isPrivilegePortal = relativePortalPath != null;
  const decision = classifyEmergencyRequest({
    state,
    databaseAvailable: snapshot.databaseAvailable,
    method: req.method,
    portalPath: relativePortalPath,
  });

  if (typeof res.setHeader === "function") {
    res.setHeader(
      "X-Rora-Service-State",
      snapshot.databaseAvailable ? "available" : "degraded",
    );
    res.setHeader("X-Rora-Emergency-State-Source", snapshot.source);
  }

  if (!snapshot.databaseAvailable) {
    if (decision.allow) return next();

    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((nextRefreshAt - Date.now()) / 1_000),
    );
    if (typeof res.setHeader === "function") {
      res.setHeader("Retry-After", String(retryAfterSeconds));
    }

    if (state === EMERGENCY_STATES.FULL_LOCKDOWN) {
      return res.status(503).json({
        code: "platform_lockdown",
        message: message || "Platform is temporarily unavailable for maintenance.",
      });
    }

    if (state === EMERGENCY_STATES.WRITES_DISABLED && !SAFE_METHODS.has(req.method)) {
      return res.status(503).json({
        code: "writes_disabled",
        message: message || "Platform writes are temporarily disabled.",
      });
    }

    return res.status(503).json({
      code: "database_unavailable",
      message: "Rora's database is temporarily unavailable. Please retry shortly.",
      dependency: "supabase_database",
      retryable: true,
      retryAfterSeconds,
      requestId: req.requestId || null,
    });
  }

  if (state === EMERGENCY_STATES.NORMAL) {
    return next();
  }

  // During write containment, portal roles retain their ordinary policy-gated
  // operations. During full lockdown only shell assets and the exact Root
  // recovery chain pass; the downstream router still authenticates and gates.
  if (isPrivilegePortal && decision.allow) return next();

  if (state === EMERGENCY_STATES.FULL_LOCKDOWN) {
    return res.status(503).json({
      code: "platform_lockdown",
      message: message || "Platform is temporarily unavailable for maintenance.",
    });
  }

  if (state === EMERGENCY_STATES.WRITES_DISABLED) {
    if (!decision.allow) {
      return res.status(503).json({
        code: "writes_disabled",
        message: message || "Platform writes are temporarily disabled.",
      });
    }
  }

  next();
}
