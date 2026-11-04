import express from "express";
import requireAuth from "../../../middlewares/requireAuth.js";
import { messageUploadTransport } from "../../../middlewares/messageUploadTransport.js";
import { validate } from "../../../middlewares/validate.js";
import { rateLimitKeyed } from "../../../shared/rateLimit.js";
import { attachVerseRuntimeContext } from "../../shared/verseRuntimeContext.js";
import { declareRoute } from "../../configCore/routeCapabilityRegistry.js";
import { channelHubAttachmentStageRequestSchema, channelHubProviderGifStageRequestSchema } from "./attachmentSchemas.js";
import {
  accessChannelHubAttachment,
  contentChannelHubAttachment,
  stageChannelHubAttachment,
  stageChannelHubProviderGif,
} from "./attachmentHandler.js";

export const CHANNEL_HUB_PROVIDER_GIF_STAGE_ROUTE = "/:id/channel-hub/attachments/provider-gif";
export const CHANNEL_HUB_ATTACHMENT_STAGE_ROUTE = "/:id/channel-hub/attachments/stage";
export const CHANNEL_HUB_ATTACHMENT_ACCESS_ROUTE = "/:id/channel-hub/messages/:messageId/attachments/:attachmentId/access";
// The byte route. Same authority, same shape, one segment further on — the
// receipt names it and the browser fetches it with its session.
export const CHANNEL_HUB_ATTACHMENT_CONTENT_ROUTE = "/:id/channel-hub/messages/:messageId/attachments/:attachmentId/content";

declareRoute({ method: "POST", path: CHANNEL_HUB_PROVIDER_GIF_STAGE_ROUTE, classification: "auth_only" });
declareRoute({ method: "POST", path: CHANNEL_HUB_ATTACHMENT_STAGE_ROUTE, classification: "auth_only" });
declareRoute({ method: "GET", path: CHANNEL_HUB_ATTACHMENT_ACCESS_ROUTE, classification: "auth_only" });
declareRoute({ method: "GET", path: CHANNEL_HUB_ATTACHMENT_CONTENT_ROUTE, classification: "auth_only" });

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
  CHANNEL_HUB_PROVIDER_GIF_STAGE_ROUTE,
  requireAuth,
  attachmentRateLimit({ prefix: "vchat-attachment-stage", limit: 20 }),
  validate(channelHubProviderGifStageRequestSchema),
  attachVerseRuntimeContext,
  stageChannelHubProviderGif,
);
router.post(
  CHANNEL_HUB_ATTACHMENT_STAGE_ROUTE,
  requireAuth,
  attachmentRateLimit({ prefix: "vchat-attachment-stage", limit: 20 }),
  messageUploadTransport.stage('channelHub'),
  validate(channelHubAttachmentStageRequestSchema),
  attachVerseRuntimeContext,
  messageUploadTransport.run(stageChannelHubAttachment),
);
router.get(
  CHANNEL_HUB_ATTACHMENT_ACCESS_ROUTE,
  requireAuth,
  attachmentRateLimit({ prefix: "vchat-attachment-access", limit: 60 }),
  attachVerseRuntimeContext,
  accessChannelHubAttachment,
);
// A higher ceiling than the receipt route: one open or preview is one receipt
// but can be several byte requests once a client starts ranging, and a limit
// tuned for receipts would throttle scrubbing rather than abuse. HEAD is
// registered explicitly so it is answered without pulling a body.
const attachmentContentChain = [
  requireAuth,
  attachmentRateLimit({ prefix: "vchat-attachment-content", limit: 240 }),
  attachVerseRuntimeContext,
  contentChannelHubAttachment,
];
router.get(CHANNEL_HUB_ATTACHMENT_CONTENT_ROUTE, ...attachmentContentChain);
router.head(CHANNEL_HUB_ATTACHMENT_CONTENT_ROUTE, ...attachmentContentChain);

export default router;
export const __test = Object.freeze({ attachmentRateLimit });
