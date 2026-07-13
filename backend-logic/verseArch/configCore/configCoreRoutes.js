// =====================================================================
// Variant Layer — Config Core — Owner-only routes (Phase 2)
// =====================================================================
//
// The minimum new Config Core routes to exercise mutation + rollback through
// real backend boundaries. Every route is DECLARED in the route–capability
// registry as it is mounted (so the CI check can catch an unregistered route)
// and is HARD-CODED OWNER-ONLY via requireCapability (Phase 2 skeleton — no
// delegation). These routes are wired into the app behind an OFF-by-default
// rollout flag (see verseController.js) so they are unreachable in production
// until an assigned cutover; the SQL they drive is also dormant because no live
// Verse is canonical yet.
//
// Mounted under /verses (verse-scoped by :id), same pattern as the resource /
// signal sub-routers.

import express from "express";
import requireAuth from "../../middlewares/requireAuth.js";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import { declareRoute, requireCapability, CONFIG_CORE_CAPABILITY } from "./routeCapabilityRegistry.js";
import * as ctrl from "./configCoreController.js";

// Per-user coarse guard (same shape as verseController's local rate limiter);
// the service applies the fine per-verse/per-actor limits + DB backstop.
function rateLimit(prefix, windowSec, limit) {
  return async (req, res, next) => {
    const uid = req.session?.user?.id || req.user?.id;
    if (!uid) return next();
    const { allowed } = await rateLimitKeyed({ key: `${prefix}:${uid}`, windowSec, limit });
    if (!allowed) return res.status(429).json({ code: "rate_limited", message: "Too many requests" });
    next();
  };
}

const MUTATE_PATH = "/:id/config-core/mutations";
const ROLLBACK_PATH = "/:id/config-core/rollbacks";

// Register BEFORE mounting so the declaration exists for the CI check.
declareRoute({ method: "POST", path: MUTATE_PATH, capability: CONFIG_CORE_CAPABILITY, ownerOnly: true });
declareRoute({ method: "POST", path: ROLLBACK_PATH, capability: CONFIG_CORE_CAPABILITY, ownerOnly: true });

const router = express.Router();

router.post(
  MUTATE_PATH,
  requireAuth,
  rateLimit("cfgcore-mut", 60, 120),
  requireCapability(CONFIG_CORE_CAPABILITY),
  ctrl.mutate
);

router.post(
  ROLLBACK_PATH,
  requireAuth,
  rateLimit("cfgcore-rb", 60, 60),
  requireCapability(CONFIG_CORE_CAPABILITY),
  ctrl.rollback
);

export default router;
export { MUTATE_PATH, ROLLBACK_PATH };
