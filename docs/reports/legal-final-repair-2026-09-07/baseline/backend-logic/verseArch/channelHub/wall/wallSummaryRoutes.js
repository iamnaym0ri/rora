import express from "express";
import requireAuth from "../../../middlewares/requireAuth.js";
import { rateLimitKeyed } from "../../../shared/rateLimit.js";
import { declareRoute } from "../../configCore/routeCapabilityRegistry.js";
import { channelHubWallSummaryController } from "./wallSummaryController.js";

export const CHANNEL_HUB_WALL_SUMMARY_ROUTE = "/:id/channel-hub/wall-summary";

declareRoute({
  method: "GET",
  path: CHANNEL_HUB_WALL_SUMMARY_ROUTE,
  classification: "auth_only",
});

async function wallReadRateLimit(req, res, next) {
  const userId = req.session?.user?.id || req.user?.id;
  if (!userId) return next();
  const { allowed } = await rateLimitKeyed({
    key: `chwall:${userId}`,
    windowSec: 60,
    limit: 60,
  });
  if (!allowed) {
    return res.status(429).json({
      error: "Too many requests",
      code: "RATE_LIMITED",
    });
  }
  return next();
}

const router = express.Router();
router.get(
  CHANNEL_HUB_WALL_SUMMARY_ROUTE,
  requireAuth,
  wallReadRateLimit,
  channelHubWallSummaryController,
);

export default router;

export const __test = Object.freeze({ wallReadRateLimit });
