import express from "express";
import requireAuth from "../../../middlewares/requireAuth.js";
import { uploadResource } from "../../../middlewares/multer.js";
import { rateLimitKeyed } from "../../../shared/rateLimit.js";
import { declareRoute } from "../../configCore/routeCapabilityRegistry.js";
import {
  discardChannelHubProfileMediaHandler,
  getChannelHubProfileHandler,
  patchChannelHubProfileHandler,
  uploadChannelHubProfileMediaHandler,
} from "./profileHandlers.js";

// Channel Hub Profile Overlay V1 — the recipe-owned member profile surface.
//
// The path is deliberately distinct from the legacy `/:verseId/accounts/...`
// pair. Legacy reads stay live; legacy Channel Hub writes return the explicit
// retirement contract and never touch profiledata.
export const CHANNEL_HUB_PROFILE_READ_ROUTE = "/:verseId/channel-hub/profile/:subaccountId";
// `me` is literal: the save target is always the authenticated actor's own
// subaccount, derived server-side. The path cannot express another member.
export const CHANNEL_HUB_PROFILE_SAVE_ROUTE = "/:verseId/channel-hub/profile/me";
export const CHANNEL_HUB_PROFILE_MEDIA_ROUTE = "/:verseId/channel-hub/profile/media";
export const CHANNEL_HUB_PROFILE_MEDIA_DISCARD_ROUTE = "/:verseId/channel-hub/profile/media/:resourceId";

declareRoute({ method: "GET", path: CHANNEL_HUB_PROFILE_READ_ROUTE, classification: "auth_only" });
declareRoute({ method: "PATCH", path: CHANNEL_HUB_PROFILE_SAVE_ROUTE, classification: "auth_only" });
declareRoute({ method: "POST", path: CHANNEL_HUB_PROFILE_MEDIA_ROUTE, classification: "auth_only" });
declareRoute({ method: "DELETE", path: CHANNEL_HUB_PROFILE_MEDIA_DISCARD_ROUTE, classification: "auth_only" });

async function profileReadRateLimit(req, res, next) {
  const userId = req.session?.user?.id || req.user?.id;
  if (!userId) return next();
  const { allowed } = await rateLimitKeyed({
    key: `chprofile:${userId}`,
    windowSec: 60,
    limit: 120,
  });
  if (!allowed) {
    res.setHeader("Retry-After", "60");
    return res.status(429).json({ error: "Too many requests", code: "RATE_LIMITED" });
  }
  return next();
}

// Writes are rate-limited far more tightly than reads: a profile save is a
// deliberate, infrequent act, and duplicate-submit protection already lives in
// the controller and the idempotency key.
async function profileSaveRateLimit(req, res, next) {
  const userId = req.session?.user?.id || req.user?.id;
  if (!userId) return next();
  const { allowed } = await rateLimitKeyed({
    key: `chprofile_save:${userId}`,
    windowSec: 60,
    limit: 10,
  });
  if (!allowed) {
    res.setHeader("Retry-After", "60");
    return res.status(429).json({ error: "Too many requests", code: "RATE_LIMITED" });
  }
  return next();
}

const router = express.Router();

// The literal `/me` save route is declared BEFORE the parameterised read route
// so `me` can never be captured as a `:subaccountId`.
router.patch(
  CHANNEL_HUB_PROFILE_SAVE_ROUTE,
  requireAuth,
  profileSaveRateLimit,
  patchChannelHubProfileHandler,
);

router.post(
  CHANNEL_HUB_PROFILE_MEDIA_ROUTE,
  requireAuth,
  profileSaveRateLimit,
  uploadResource.single("file"),
  uploadChannelHubProfileMediaHandler,
);

router.delete(
  CHANNEL_HUB_PROFILE_MEDIA_DISCARD_ROUTE,
  requireAuth,
  profileSaveRateLimit,
  discardChannelHubProfileMediaHandler,
);

router.get(
  CHANNEL_HUB_PROFILE_READ_ROUTE,
  requireAuth,
  profileReadRateLimit,
  getChannelHubProfileHandler,
);

export default router;
export const __test = Object.freeze({ profileReadRateLimit, profileSaveRateLimit });
