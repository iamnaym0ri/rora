import { sendRecipeCompatibilityFailure } from "../../shared/recipeCompatibilityGate.js";
import { logger } from "../../../shared/logger.js";
import { CACHE_POLICY, privateCorpPolicy } from "../../../mediaArch/mediaContract.js";
import { roraApiUrl } from "../../../mediaArch/mediaReference.js";
import { sendMediaFailure, streamStorageObject } from "../../../mediaArch/storageObjectStream.js";
import * as verseModel from "../../verseModel.js";
import { getActiveRecipeInstanceForVerse } from "../../services/recipeInstanceService.js";
import {
  ChannelHubChatAuthorityError,
  createChannelHubChatAuthority,
} from "../../services/channelHubChatAuthority.js";
import { attachmentModel } from "./attachmentModel.js";
import {
  channelHubAttachmentSignedUrlTtl,
  privateAttachmentStorage,
} from "./privateAttachmentStorage.js";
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
  if (sendRecipeCompatibilityFailure(res, error)) return;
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

export function createAttachmentStageHandler({ service = productionService, providerGif = false } = {}) {
  return async function attachmentStageHandler(req, res) {
    const actorUserId = req.verseCtx?.userId ?? req.user?.id;
    if (!actorUserId) return res.status(401).json({ code: "UNAUTHENTICATED", error: "Unauthorized" });
    try {
      const result = await (providerGif ? service.stageProviderGif : service.stage)({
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

// The access receipt keeps its exact envelope — { version: 1, access: { url,
// expiresAt } } — because the browser transport validates it field by field and
// rejects anything else as `receipt_invalid`. What changed is what `url` names:
// it was a signed Storage URL, and it is now a Rora byte route.
//
// That is a strictly narrower capability than the one it replaces. A signed URL
// is a bearer token: whoever holds it reads the bytes, from anywhere, until it
// expires, with no further reference to the viewer. The byte route is bound to
// the session and re-runs the whole authority chain on every request, so losing
// chat access, having the message moderated, or signing out all take effect at
// once instead of after the TTL.
//
// `expiresAt` is retained and still bounded by the signed-URL TTL, but it now
// means "revalidate by then", not "this grant dies then".
export function createAttachmentAccessHandler({ service = productionService } = {}) {
  return async function attachmentAccessHandler(req, res) {
    const actorUserId = req.verseCtx?.userId ?? req.user?.id;
    if (!actorUserId) return res.status(401).json({ code: "UNAUTHENTICATED", error: "Unauthorized" });
    try {
      // Full authority runs here too: a receipt is only issued to a viewer who
      // would also be served the bytes.
      await service.resolveAccessTarget({
        actorUserId,
        pathVerseId: req.params?.id,
        messageId: req.params?.messageId,
        attachmentId: req.params?.attachmentId,
      });
      const ttl = channelHubAttachmentSignedUrlTtl();
      const url = roraApiUrl(
        `/verses/${encodeURIComponent(req.params.id)}`
        + `/channel-hub/messages/${encodeURIComponent(req.params.messageId)}`
        + `/attachments/${encodeURIComponent(req.params.attachmentId)}/content`,
      );
      if (!url) {
        return res.status(503).json({ code: "FILE_DELIVERY_UNAVAILABLE", error: "File delivery is temporarily unavailable." });
      }
      res.setHeader("Cache-Control", "private, no-store, max-age=0");
      res.setHeader("Pragma", "no-cache");
      return res.status(200).json({
        version: 1,
        access: {
          url,
          expiresInSeconds: ttl,
          expiresAt: new Date(Date.now() + ttl * 1000).toISOString(),
        },
      });
    } catch (error) {
      logger.info({ outcome: "rejected", category: error?.code || "unknown" }, "Channel Hub attachment access rejected");
      return respondError(res, error);
    }
  };
}

// The byte route. It repeats the authority rather than trusting the receipt,
// which is the property that makes the receipt safe to hand out at all.
export function createAttachmentContentHandler({ service = productionService } = {}) {
  return async function attachmentContentHandler(req, res) {
    const actorUserId = req.verseCtx?.userId ?? req.user?.id;
    if (!actorUserId) return res.status(401).json({ code: "UNAUTHENTICATED", error: "Unauthorized" });
    let target;
    try {
      target = await service.resolveAccessTarget({
        actorUserId,
        pathVerseId: req.params?.id,
        messageId: req.params?.messageId,
        attachmentId: req.params?.attachmentId,
      });
    } catch (error) {
      logger.info({ outcome: "rejected", category: error?.code || "unknown" }, "Channel Hub attachment content rejected");
      return respondError(res, error);
    }

    try {
      await streamStorageObject({
        req,
        res,
        bucket: target.bucket,
        objectKey: target.objectKey,
        cacheControl: CACHE_POLICY.PRIVATE,
        corp: privateCorpPolicy(),
        // The row's type, not the object's: every object in this bucket reads
        // as application/octet-stream since the Storage import, and an image
        // preview that is handed octet-stream refuses to render.
        contentType: target.mimeType || undefined,
        disposition: String(req.query?.dl || "") === "1"
          ? { type: "attachment", filename: target.filename }
          : null,
        // Re-decided before the first byte (and so on every Range request):
        // a message held or removed while the upstream fetch was in flight is
        // not served (media safety M04.7).
        beforeResponse: async () => {
          try {
            await service.resolveAccessTarget({
              actorUserId,
              pathVerseId: req.params?.id,
              messageId: req.params?.messageId,
              attachmentId: req.params?.attachmentId,
            });
            return true;
          } catch {
            return false;
          }
        },
      });
    } catch (error) {
      sendMediaFailure(res, error);
    }
  };
}

export const stageChannelHubAttachment = createAttachmentStageHandler();
export const stageChannelHubProviderGif = createAttachmentStageHandler({ providerGif: true });
export const accessChannelHubAttachment = createAttachmentAccessHandler();
export const contentChannelHubAttachment = createAttachmentContentHandler();
export const __test = Object.freeze({ respondError });
