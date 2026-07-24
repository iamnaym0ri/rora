import express from "express";
import requireAuth from "../../../middlewares/requireAuth.js";
import { uploadReliableAttachment } from "../../../middlewares/multer.js";
import { validate } from "../../../middlewares/validate.js";
import { rateLimitKeyed } from "../../../shared/rateLimit.js";
import { attachVerseRuntimeContext } from "../../shared/verseRuntimeContext.js";
import { declareRoute } from "../../configCore/routeCapabilityRegistry.js";
import { channelHubAttachmentStageRequestSchema } from "./attachmentSchemas.js";
import {
  accessChannelHubAttachment,
  stageChannelHubAttachment,
} from "./attachmentHandler.js";

export const CHANNEL_HUB_ATTACHMENT_STAGE_ROUTE = "/:id/channel-hub/attachments/stage";
export const CHANNEL_HUB_ATTACHMENT_ACCESS_ROUTE = "/:id/channel-hub/messages/:messageId/attachments/:attachmentId/access";

declareRoute({ method: "POST", path: CHANNEL_HUB_ATTACHMENT_STAGE_ROUTE, classification: "auth_only" });
declareRoute({ method: "GET", path: CHANNEL_HUB_ATTACHMENT_ACCESS_ROUTE, classification: "auth_only" });

function attachmentRateLimit({ prefix, limit }) {
  return async (req, res, next) => {
    const userId = req.session?.user?.id || req.user?.id;
    if (!userId) return next();
    const { allowed } = await rateLimitKeyed({ key: `${prefix}:${userId}`, windowSec: 60, limit });
    if (!allowed) {
      res.setHeader("Retry-After", "60");
      return res.status(429).json({ error: "Too many requests", code: "RATE_LIMITED" });
    }
    return next();
  };
}

const router = express.Router();
router.post(
  CHANNEL_HUB_ATTACHMENT_STAGE_ROUTE,
  requireAuth,
  attachmentRateLimit({ prefix: "vchat-attachment-stage", limit: 20 }),
  uploadReliableAttachment.single("attachment"),
  validate(channelHubAttachmentStageRequestSchema),
  attachVerseRuntimeContext,
  stageChannelHubAttachment,
);
router.get(
  CHANNEL_HUB_ATTACHMENT_ACCESS_ROUTE,
  requireAuth,
  attachmentRateLimit({ prefix: "vchat-attachment-access", limit: 60 }),
  attachVerseRuntimeContext,
  accessChannelHubAttachment,
);

export default router;
export const __test = Object.freeze({ attachmentRateLimit });
