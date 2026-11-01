import express from "express";
import { screenTextBeforeWrite, channelHubActionReceipt } from "../../../middlewares/textScreeningGate.js";
import requireAuth from "../../../middlewares/requireAuth.js";
import { validate } from "../../../middlewares/validate.js";
import { rateLimitKeyed } from "../../../shared/rateLimit.js";
import { attachVerseRuntimeContext } from "../../shared/verseRuntimeContext.js";
import { declareRoute } from "../../configCore/routeCapabilityRegistry.js";
import { channelHubSendIdempotencyRequestSchema } from "../contracts/sendIdempotencySchemas.js";
import { lookupReliableChannelHubReceipt, sendReliableChannelHubMessage } from "./reliableSendHandler.js";

export const CHANNEL_HUB_RELIABLE_SEND_ROUTE = "/:id/channel-hub/messages/send";

declareRoute({
  method: "POST",
  path: CHANNEL_HUB_RELIABLE_SEND_ROUTE,
  classification: "auth_only",
});

// PLATFORM-SWEEP release 2.2 CS6-HUB-RELEASE-RECEIPT: GET ?roomId=&channelId=.
export const CHANNEL_HUB_SEND_RECEIPT_ROUTE = "/:id/channel-hub/messages/send-receipts/:actionKey";

declareRoute({
  method: "GET",
  path: CHANNEL_HUB_SEND_RECEIPT_ROUTE,
  classification: "auth_only",
});

async function reliableSendRateLimit(req, res, next) {
  const userId = req.session?.user?.id || req.user?.id;
  if (!userId) return next();
  const { allowed } = await rateLimitKeyed({
    key: `vchat-reliable:${userId}`,
    windowSec: 60,
    limit: 60,
  });
  if (!allowed) {
    res.setHeader("Retry-After", "60");
    return res.status(429).json({ error: "Too many requests", code: "RATE_LIMITED" });
  }
  return next();
}

async function receiptLookupRateLimit(req, res, next) {
  const userId = req.session?.user?.id || req.user?.id;
  if (!userId) return next();
  const { allowed } = await rateLimitKeyed({
    key: `vchat-receipt:${userId}`,
    windowSec: 60,
    limit: 120,
  });
  if (!allowed) {
    res.setHeader("Retry-After", "60");
    return res.status(429).json({ error: "Too many requests", code: "RATE_LIMITED" });
  }
  return next();
}

const router = express.Router();
router.get(
  CHANNEL_HUB_SEND_RECEIPT_ROUTE,
  requireAuth,
  receiptLookupRateLimit,
  attachVerseRuntimeContext,
  lookupReliableChannelHubReceipt,
);
router.post(
  CHANNEL_HUB_RELIABLE_SEND_ROUTE,
  requireAuth,
  reliableSendRateLimit,
  validate(channelHubSendIdempotencyRequestSchema),
  screenTextBeforeWrite("verse_chat", ["body"], { existingOperation: channelHubActionReceipt() }),
  attachVerseRuntimeContext,
  sendReliableChannelHubMessage,
);

export default router;
export const __test = Object.freeze({ reliableSendRateLimit, receiptLookupRateLimit });
