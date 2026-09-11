import express from "express";
import requireAuth from "../../../middlewares/requireAuth.js";
import { rateLimitKeyed } from "../../../shared/rateLimit.js";
import { declareRoute } from "../../configCore/routeCapabilityRegistry.js";
import { channelHubContextController } from "./contextController.js";

export const CHANNEL_HUB_PEOPLE_CONTEXT_ROUTE = "/:id/channel-hub/context/people";
export const CHANNEL_HUB_MATERIAL_CONTEXT_ROUTE = "/:id/channel-hub/context/material";
export const CHANNEL_HUB_REFERENCE_CONTEXT_ROUTE = "/:id/channel-hub/context/references";

for (const path of [
  CHANNEL_HUB_PEOPLE_CONTEXT_ROUTE,
  CHANNEL_HUB_MATERIAL_CONTEXT_ROUTE,
  CHANNEL_HUB_REFERENCE_CONTEXT_ROUTE,
]) {
  declareRoute({ method: "GET", path, classification: "auth_only" });
}

async function contextReadRateLimit(req, res, next) {
  const userId = req.session?.user?.id || req.user?.id;
  if (!userId) return next();
  const { allowed } = await rateLimitKeyed({
    key: `chcontext:${userId}`,
    windowSec: 60,
    limit: 120,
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
  CHANNEL_HUB_PEOPLE_CONTEXT_ROUTE,
  requireAuth,
  contextReadRateLimit,
  channelHubContextController.people,
);
router.get(
  CHANNEL_HUB_MATERIAL_CONTEXT_ROUTE,
  requireAuth,
  contextReadRateLimit,
  channelHubContextController.material,
);
router.get(
  CHANNEL_HUB_REFERENCE_CONTEXT_ROUTE,
  requireAuth,
  contextReadRateLimit,
  channelHubContextController.references,
);

export default router;
export const __test = Object.freeze({ contextReadRateLimit });
