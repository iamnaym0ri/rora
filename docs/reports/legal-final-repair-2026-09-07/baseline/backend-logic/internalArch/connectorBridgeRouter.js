// RORA INTERNAL SERVICE — CONNECTOR ACTIVITY BRIDGE ROUTE
// ============================================================================
//     POST /internal/connectors/activity-changed   { userId, connectorType }
//
// Mounted beside the resident observer, ahead of the cookie/session/CSRF stack,
// for the same reason: this is a non-browser bearer identity, so a session
// would be meaningless and a CSRF token would be nonsense. The router owns its
// own authentication and rate limit, exactly as `observerRouter` does.
//
// It rings ONE doorbell. It cannot name a topic, cannot name an event, cannot
// carry a payload, and cannot address a user who does not hold the connector it
// claims to have polled.

import { Router } from "express";

import { rateLimitKeyed } from "../shared/rateLimit.js";
import { logger } from "../shared/logger.js";
import { supabase } from "../shared/db.js";
import { emitProfileActivityChanged } from "../realtimeArch/realtimeEmit.js";
import {
  CONNECTOR_BRIDGE_ACTION,
  ConnectorBridgeError,
  authenticateConnectorBridge,
  parseConnectorActivityEvent,
} from "./connectorBridgeContract.js";

const router = Router();

function bearer(req) {
  const match = String(req.get("authorization") || "").match(/^Bearer\s+(.+)$/i);
  return match?.[1] || "";
}

function authenticate(req, res, next) {
  try {
    req.connectorBridgeActor = authenticateConnectorBridge(bearer(req));
    return next();
  } catch (error) {
    const status = error?.status || 403;
    // Deliberately terse. A caller learns that it was refused, never whether the
    // deployment has a credential configured or what the right one looks like.
    return res.status(status).json({ ok: false, code: error?.code || "connector_bridge_denied" });
  }
}

async function rateLimit(req, res, next) {
  // Keyed on the identity, not the IP: there is exactly one legitimate caller,
  // and a cron that has gone into a retry loop is the case worth bounding.
  const result = await rateLimitKeyed({ key: "connector-bridge", windowSec: 60, limit: 600 });
  if (!result.allowed) {
    res.setHeader("Retry-After", "60");
    return res.status(429).json({ ok: false, code: "connector_bridge_rate_limited" });
  }
  return next();
}

/**
 * Confirm the named account genuinely holds the named connector.
 *
 * This is what makes "wrong target user is refused" a real property rather than
 * a hope: the request body is not trusted to name a valid target. Without it, a
 * leaked credential could ring any account's doorbell; with it, only accounts
 * that actually have that connector linked.
 */
async function targetHoldsConnector({ userId, connectorType }) {
  const { data, error } = await supabase
    .from("user_connectors")
    .select("id")
    .eq("user_id", userId)
    .eq("connector_type", connectorType)
    // The same predicate the poller itself selects on. `status` is a live
    // CHECK-closed vocabulary of `linked | expired | revoked`, and a revoked
    // connector must not be able to ring anything.
    .eq("status", "linked")
    .limit(1);
  if (error) throw error;
  return Boolean(data?.length);
}

router.use(authenticate, rateLimit);

router.post("/activity-changed", async (req, res) => {
  let event;
  try {
    event = parseConnectorActivityEvent(req.body);
  } catch (error) {
    if (error instanceof ConnectorBridgeError) {
      return res.status(error.status).json({ ok: false, code: error.code, error: error.message });
    }
    throw error;
  }

  let holds;
  try {
    holds = await targetHoldsConnector(event);
  } catch (error) {
    // An authority lookup failure is an outage, not a verdict. 503 so a caller
    // may retry later; it must never be read as "the user does not exist".
    logger.warn({ err: error, action: CONNECTOR_BRIDGE_ACTION }, "[connector-bridge] target lookup failed");
    return res.status(503).json({ ok: false, code: "connector_bridge_unavailable" });
  }

  if (!holds) {
    // Same answer for "no such account" and "that account has no such
    // connector", so the endpoint cannot be used to probe who has linked what.
    return res.status(404).json({ ok: false, code: "connector_bridge_target_unknown" });
  }

  // Best-effort by contract. The emitter never throws, and the durable
  // connector_activity row the poller already wrote is what the browser reads
  // through the authoritative HTTP endpoint whether or not this delivers.
  const delivered = emitProfileActivityChanged(event.userId);

  // `delivered: 0` is the ordinary case — nobody has that profile open. It is
  // reported rather than treated as failure, so the poller never retries on it.
  return res.json({ ok: true, action: CONNECTOR_BRIDGE_ACTION, delivered });
});

export default router;
