import express from "express";
import requireAuth from "../../../middlewares/requireAuth.js";
import { rateLimitKeyed } from "../../../shared/rateLimit.js";
import { declareRoute } from "../../configCore/routeCapabilityRegistry.js";
import { channelHubDockController } from "./dockController.js";

export const CHANNEL_HUB_DOCK_ROUTE = "/:id/channel-hub/dock";

declareRoute({
  method: "GET",
  path: CHANNEL_HUB_DOCK_ROUTE,
  classification: "auth_only",
});

async function dockReadRateLimit(req, res, next) {
  const userId = req.session?.user?.id || req.user?.id;
  if (!userId) return next();
  const { allowed } = await rateLimitKeyed({
    key: `chdock:${userId}`,
    windowSec: 60,
    limit: 60,
  });
  if (!allowed) {
    res.setHeader("Retry-After", "60");
    return res.status(429).json({
      error: "Too many requests",
      code: "RATE_LIMITED",
    });
  }
  return next();
}

const router = express.Router();
router.get(
  CHANNEL_HUB_DOCK_ROUTE,
  requireAuth,
  dockReadRateLimit,
  channelHubDockController,
);

export default router;
export const __test = Object.freeze({ dockReadRateLimit });
