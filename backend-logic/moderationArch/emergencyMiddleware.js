/**
 * Emergency Middleware
 *
 * Checks platform_emergency_state on every request to the main app.
 * Returns 503 when the platform is in an emergency state.
 *
 * - writes_disabled: blocks all non-GET/HEAD/OPTIONS requests
 * - full_lockdown: blocks all requests (reads and writes)
 *
 * Cached in-memory with a short TTL to avoid DB hits on every request.
 */

import { supabase } from "../shared/db.js";
import { EMERGENCY_STATES } from "./shared/contracts.js";

let _cachedState = EMERGENCY_STATES.NORMAL;
let _cachedMessage = null;
let _cacheLoadedAt = 0;
const CACHE_TTL_MS = 5_000; // 5 seconds

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

async function loadEmergencyState() {
  const now = Date.now();
  if (now - _cacheLoadedAt < CACHE_TTL_MS) {
    return { state: _cachedState, message: _cachedMessage };
  }

  try {
    const { data } = await supabase
      .from("platform_emergency_state")
      .select("state, message")
      .eq("id", 1)
      .single();

    _cachedState = data?.state || EMERGENCY_STATES.NORMAL;
    _cachedMessage = data?.message || null;
    _cacheLoadedAt = now;
  } catch {
    // On error, assume normal — don't block the platform on a DB hiccup
  }

  return { state: _cachedState, message: _cachedMessage };
}

/**
 * Invalidate the emergency state cache.
 * Called by emergencyService after changing state.
 */
export function invalidateEmergencyCache() {
  _cacheLoadedAt = 0;
}

/**
 * Express middleware. Mount before route handlers.
 */
export default async function emergencyMiddleware(req, res, next) {
  const { state, message } = await loadEmergencyState();

  if (state === EMERGENCY_STATES.NORMAL) {
    return next();
  }

  // Exempt the privilege portal from emergency restrictions
  // (Root needs access during emergencies)
  const portalToken = process.env.PRIV_PORTAL_TOKEN;
  if (portalToken && req.path.startsWith(`/p/${portalToken}`)) {
    return next();
  }

  if (state === EMERGENCY_STATES.FULL_LOCKDOWN) {
    return res.status(503).json({
      code: "platform_lockdown",
      message: message || "Platform is temporarily unavailable for maintenance.",
    });
  }

  if (state === EMERGENCY_STATES.WRITES_DISABLED) {
    if (!SAFE_METHODS.has(req.method)) {
      return res.status(503).json({
        code: "writes_disabled",
        message: message || "Platform writes are temporarily disabled.",
      });
    }
  }

  next();
}
