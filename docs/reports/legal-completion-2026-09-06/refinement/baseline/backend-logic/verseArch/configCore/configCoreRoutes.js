// =====================================================================
// Variant Layer — Config Core — Owner-only routes (Phase 3, Gate J §15)
// =====================================================================
//
// The SAFE Config Core owner mutation + rollback routes. Every route is DECLARED
// in the route–capability registry as it is mounted (so the CI check can catch an
// unregistered route) and is HARD-CODED OWNER-ONLY via requireCapability (no
// delegation until Phase 8). Gate J (§15): the mutation route accepts ONLY a
// structured `operations` list + expectedRevision + a stable client idempotency
// UUID + an optional dry-run — a trusted full afterConfig / builderSurface /
// builder_config / compiled payload / hash / resolver output / mutation class /
// impact is refused at the controller envelope; the SERVER derives everything.
// Wired into the app behind the OFF-by-default rollout flag
// VARIANT_CONFIG_CORE_ROUTES_ENABLED (see verseController.js); enabled at Gate O.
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
// Gate K (§16) — owner-only client-invalidation capability (GET, read-only).
const INVALIDATION_CAPABILITY_PATH = "/:id/config-core/invalidation-capability";

// Register BEFORE mounting so the declaration exists for the CI check.
declareRoute({ method: "POST", path: MUTATE_PATH, capability: CONFIG_CORE_CAPABILITY, ownerOnly: true });
declareRoute({ method: "POST", path: ROLLBACK_PATH, capability: CONFIG_CORE_CAPABILITY, ownerOnly: true });
declareRoute({ method: "GET", path: INVALIDATION_CAPABILITY_PATH, capability: CONFIG_CORE_CAPABILITY, ownerOnly: true });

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

router.get(
  INVALIDATION_CAPABILITY_PATH,
  requireAuth,
  rateLimit("cfgcore-inv", 60, 120),
  requireCapability(CONFIG_CORE_CAPABILITY),
  ctrl.invalidationCapability
);

export default router;
export { MUTATE_PATH, ROLLBACK_PATH, INVALIDATION_CAPABILITY_PATH };
