/**
 * Emergency Middleware
 *
 * Checks platform_emergency_state on every request to the main app.
 * Returns 503 when the platform is in an emergency state.
 *
 * - writes_disabled: blocks all non-GET/HEAD/OPTIONS requests
 * - full_lockdown: blocks all requests (reads and writes)
 *
 * Reads the database on every request so admin portal emergency controls take
 * effect on the next request across every running backend process.
 */

import { supabase } from "../shared/db.js";
import { EMERGENCY_STATES } from "./shared/contracts.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

async function loadEmergencyState() {
  try {
    const { data } = await supabase
      .from("platform_emergency_state")
      .select("state, message")
      .eq("id", 1)
      .single();

    return {
      state: data?.state || EMERGENCY_STATES.NORMAL,
      message: data?.message || null,
    };
  } catch {
    // On error, assume normal — don't block the platform on a DB hiccup
    return { state: EMERGENCY_STATES.NORMAL, message: null };
  }
}

/**
 * Invalidate the emergency state cache.
 * Called by emergencyService after changing state.
 */
export function invalidateEmergencyCache() {
  // Kept as a compatibility hook for callers from the previous cached
  // implementation. Emergency state now reads DB-first on every request.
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
