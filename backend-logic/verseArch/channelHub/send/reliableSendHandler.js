import { sendRecipeCompatibilityFailure } from "../../shared/recipeCompatibilityGate.js";
import { logger } from "../../../shared/logger.js";
import { moderateVerseChatMessage } from "../../../moderationArch/moderationHooks.js";
import * as verseModel from "../../verseModel.js";
import { getActiveRecipeInstanceForVerse } from "../../services/recipeInstanceService.js";
import {
  ChannelHubChatAuthorityError,
  createChannelHubChatAuthority,
} from "../../services/channelHubChatAuthority.js";
import { reliableSendModel } from "./reliableSendModel.js";
import { createReliableSendService, ReliableSendError } from "./reliableSendService.js";
import {
  CHANNEL_HUB_RECEIPT_ERROR_CODE,
  ChannelHubReceiptLookupError,
  createChannelHubReceiptLookup,
} from "./sendReceiptLookup.js";

function durationBucket(startedAt) {
  const elapsed = Date.now() - startedAt;
  if (elapsed < 100) return "lt_100ms";
  if (elapsed < 500) return "lt_500ms";
  if (elapsed < 2000) return "lt_2s";
  return "gte_2s";
}

const productionService = createReliableSendService({
  resolveAuthority: createChannelHubChatAuthority({ model: verseModel }),
  getActiveRecipeInstance: getActiveRecipeInstanceForVerse,
  model: reliableSendModel,
  async onCreated(message) {
    await moderateVerseChatMessage({
      id: message.messageId,
      user_id: message.actorUserId,
      subaccount_id: message.senderSubaccountId,
      sender_subaccount_id: message.senderSubaccountId,
      content: message.content,
      reply_to_message_id: message.replyToMessageId,
      room_id: message.roomId,
      channel_id: message.channelId,
      channel_key: message.channelKey,
      created_at: message.createdAt,
      chat_id: message.channelKey,
      verse_id: message.verseId,
      attachments: Array.isArray(message.attachments) ? message.attachments : [],
      // Marks the subject as admission-held so the text pass escalates the
      // hold instead of writing a clean baseline over it.
      media_admission: message.admissionHeld ? { state: "checking", surface: "channel_hub" } : null,
    }, {
      verseType: message.verseType,
      verseId: message.verseId,
    });
  },
  onPostCommitFailure() {
    logger.warn({ outcome: "post_commit_hook_failed" }, "Reliable chat send post-commit hook failed");
  },
});

export function createReliableSendHandler({ service = productionService } = {}) {
  return async function reliableSendHandler(req, res) {
    const startedAt = Date.now();
    const actorUserId = req.verseCtx?.userId ?? req.user?.id;
    if (!actorUserId) {
      return res.status(401).json({ code: "UNAUTHENTICATED", error: "Unauthorized" });
    }

    try {
      const receipt = await service.send({
        actorUserId,
        pathVerseId: req.params?.id,
        request: req.body,
      });
      logger.info({
        outcome: receipt.replayed ? "replayed" : "created",
        duration: durationBucket(startedAt),
      }, "Reliable chat send completed");
      return res.status(200).json(receipt);
    } catch (error) {
      if (sendRecipeCompatibilityFailure(res, error)) return;
      if (error instanceof ChannelHubChatAuthorityError) {
        logger.info({ outcome: "rejected", category: error.code }, "Reliable chat send rejected");
        return res.status(error.httpStatus).json({ code: error.code, error: error.message });
      }
      if (error instanceof ReliableSendError) {
        logger.info({ outcome: "rejected", category: error.code }, "Reliable chat send rejected");
        return res.status(error.httpStatus).json({ code: error.code, error: error.publicMessage });
      }
      logger.error({ outcome: "temporary_failure" }, "Reliable chat send failed");
      return res.status(503).json({
        code: "CHANNEL_HUB_SEND_TEMPORARY_FAILURE",
        error: "Message service temporarily unavailable",
      });
    }
  };
}

export const sendReliableChannelHubMessage = createReliableSendHandler();

// PLATFORM-SWEEP release 2.2 CS6-HUB-RELEASE-RECEIPT: the read-only canonical
// receipt of one reliable send (sendReceiptLookup.js). Never writes or resends.
const productionReceiptLookup = createChannelHubReceiptLookup({
  resolveAuthority: createChannelHubChatAuthority({ model: verseModel }),
  getActiveRecipeInstance: getActiveRecipeInstanceForVerse,
});

export function createReceiptLookupHandler({ lookup = productionReceiptLookup } = {}) {
  return async function receiptLookupHandler(req, res) {
    const actorUserId = req.verseCtx?.userId ?? req.user?.id;
    if (!actorUserId) {
      return res.status(401).json({ code: "UNAUTHENTICATED", error: "Unauthorized" });
    }
    res.setHeader("Cache-Control", "no-store");
    try {
      const body = await lookup({
        actorUserId,
        pathVerseId: req.params?.id,
        actionKey: req.params?.actionKey,
        roomId: req.query?.roomId,
        channelId: req.query?.channelId,
      });
      logger.info({ outcome: "receipt_lookup", state: body.state }, "Reliable chat receipt lookup");
      return res.status(200).json(body);
    } catch (error) {
      if (sendRecipeCompatibilityFailure(res, error)) return;
      if (error instanceof ChannelHubChatAuthorityError || error instanceof ChannelHubReceiptLookupError) {
        logger.info({ outcome: "receipt_lookup_rejected", category: error.code }, "Reliable chat receipt lookup rejected");
        return res.status(error.httpStatus).json({ code: error.code, error: error.publicMessage || error.message });
      }
      logger.error({ outcome: "receipt_lookup_failed" }, "Reliable chat receipt lookup failed");
      return res.status(503).json({ code: CHANNEL_HUB_RECEIPT_ERROR_CODE.TEMPORARY_FAILURE, error: "Receipt lookup temporarily unavailable" });
    }
  };
}

export const lookupReliableChannelHubReceipt = createReceiptLookupHandler();
