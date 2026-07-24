import { logger } from "../../../shared/logger.js";
import * as verseModel from "../../verseModel.js";
import { getActiveRecipeInstanceForVerse } from "../../services/recipeInstanceService.js";
import {
  ChannelHubChatAuthorityError,
  createChannelHubChatAuthority,
} from "../../services/channelHubChatAuthority.js";
import { attachmentModel } from "./attachmentModel.js";
import { privateAttachmentStorage } from "./privateAttachmentStorage.js";
import {
  AttachmentInspectionError,
} from "./attachmentInspection.js";
import {
  ChannelHubAttachmentError,
  createChannelHubAttachmentService,
} from "./attachmentService.js";

const productionService = createChannelHubAttachmentService({
  resolveAuthority: createChannelHubChatAuthority({ model: verseModel }),
  getActiveRecipeInstance: getActiveRecipeInstanceForVerse,
  model: attachmentModel,
  storage: privateAttachmentStorage,
});

function respondError(res, error) {
  if (error instanceof ChannelHubChatAuthorityError) {
    return res.status(error.httpStatus).json({ code: error.code, error: error.message });
  }
  if (error instanceof AttachmentInspectionError) {
    return res.status(error.httpStatus).json({ code: error.code, error: error.publicMessage, retryable: false });
  }
  if (error instanceof ChannelHubAttachmentError) {
    return res.status(error.httpStatus).json({ code: error.code, error: error.publicMessage, retryable: error.retryable });
  }
  logger.error({ outcome: "temporary_failure" }, "Channel Hub attachment operation failed");
  return res.status(503).json({
    code: "CHANNEL_HUB_ATTACHMENT_TEMPORARY_FAILURE",
    error: "Attachment service temporarily unavailable",
    retryable: true,
  });
}

export function createAttachmentStageHandler({ service = productionService } = {}) {
  return async function attachmentStageHandler(req, res) {
    const actorUserId = req.verseCtx?.userId ?? req.user?.id;
    if (!actorUserId) return res.status(401).json({ code: "UNAUTHENTICATED", error: "Unauthorized" });
    try {
      const result = await service.stage({
        actorUserId,
        pathVerseId: req.params?.id,
        request: req.body,
        file: req.file,
      });
      logger.info({ outcome: result.replayed ? "replayed" : "verified" }, "Channel Hub attachment staged");
      return res.status(200).json(result);
    } catch (error) {
      logger.info({ outcome: "rejected", category: error?.code || "unknown" }, "Channel Hub attachment staging rejected");
      return respondError(res, error);
    }
  };
}

export function createAttachmentAccessHandler({ service = productionService } = {}) {
  return async function attachmentAccessHandler(req, res) {
    const actorUserId = req.verseCtx?.userId ?? req.user?.id;
    if (!actorUserId) return res.status(401).json({ code: "UNAUTHENTICATED", error: "Unauthorized" });
    try {
      const access = await service.access({
        actorUserId,
        pathVerseId: req.params?.id,
        messageId: req.params?.messageId,
        attachmentId: req.params?.attachmentId,
      });
      res.setHeader("Cache-Control", "private, no-store, max-age=0");
      res.setHeader("Pragma", "no-cache");
      return res.status(200).json({ version: 1, access });
    } catch (error) {
      logger.info({ outcome: "rejected", category: error?.code || "unknown" }, "Channel Hub attachment access rejected");
      return respondError(res, error);
    }
  };
}

export const stageChannelHubAttachment = createAttachmentStageHandler();
export const accessChannelHubAttachment = createAttachmentAccessHandler();
export const __test = Object.freeze({ respondError });
