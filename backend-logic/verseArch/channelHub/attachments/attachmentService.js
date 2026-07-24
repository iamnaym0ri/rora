import crypto from "node:crypto";
import {
  ChannelHubChatAuthorityError,
  normalizeChatNumericId,
} from "../../services/channelHubChatAuthority.js";
import { filterVerseChatMessages } from "../../../moderationArch/moderationHooks.js";
import {
  AttachmentInspectionError,
  inspectAttachmentBytes,
} from "./attachmentInspection.js";
import {
  channelHubAttachmentStageReceiptSchema,
  channelHubAttachmentStageRequestSchema,
} from "./attachmentSchemas.js";
import {
  channelHubAttachmentSignedUrlTtl,
  channelHubPrivateBucket,
  PrivateAttachmentStorageError,
} from "./privateAttachmentStorage.js";

const DB_CONFLICT = "R4B01";
const DB_AUTHORITY = "R4B02";
const DB_INVALID = "R4B03";
const DB_UNAVAILABLE = "R4B04";

export class ChannelHubAttachmentError extends Error {
  constructor(code, httpStatus, publicMessage, { retryable = false } = {}) {
    super(publicMessage || code);
    this.name = "ChannelHubAttachmentError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.publicMessage = publicMessage || "Attachment unavailable";
    this.retryable = retryable;
  }
}

function mapError(error) {
  if (error instanceof ChannelHubAttachmentError
      || error instanceof ChannelHubChatAuthorityError
      || error instanceof AttachmentInspectionError) return error;
  if (error?.code === DB_CONFLICT) {
    return new ChannelHubAttachmentError("CHANNEL_HUB_ATTACHMENT_ACTION_CONFLICT", 409, "This attachment action conflicts with its original file");
  }
  if (error?.code === DB_AUTHORITY || error?.code === "R4A02") {
    return new ChannelHubAttachmentError("CHAT_TARGET_UNAVAILABLE", 404, "Chat target unavailable");
  }
  if (error?.code === DB_INVALID || error?.code === DB_UNAVAILABLE) {
    return new ChannelHubAttachmentError("CHANNEL_HUB_ATTACHMENT_INVALID", 409, "Attachment stage is unavailable");
  }
  if (error instanceof PrivateAttachmentStorageError) {
    return new ChannelHubAttachmentError("CHANNEL_HUB_ATTACHMENT_STORAGE_UNAVAILABLE", 503, "Attachment storage temporarily unavailable", { retryable: true });
  }
  return new ChannelHubAttachmentError("CHANNEL_HUB_ATTACHMENT_TEMPORARY_FAILURE", 503, "Attachment service temporarily unavailable", { retryable: true });
}

function receipt(stage) {
  return channelHubAttachmentStageReceiptSchema.parse({
    version: 1,
    stageId: stage.stageId,
    actionKey: stage.actionKey,
    target: { verseId: stage.verseId, roomId: stage.roomId, channelId: stage.channelId },
    ordinal: stage.ordinal,
    attachment: {
      name: stage.displayName,
      mediaClass: stage.mediaClass,
      mimeType: stage.mimeType,
      sizeBytes: stage.sizeBytes,
    },
    status: "verified",
    expiresAt: stage.expiresAt,
    replayed: stage.replayed,
  });
}

export function createChannelHubAttachmentService({
  resolveAuthority,
  getActiveRecipeInstance,
  model,
  storage,
  moderationFilter = filterVerseChatMessages,
} = {}) {
  if (typeof resolveAuthority !== "function") throw new TypeError("Attachment staging requires chat authority");
  if (typeof getActiveRecipeInstance !== "function") throw new TypeError("Attachment staging requires recipe identity");
  if (!model || typeof model.allocateStage !== "function") throw new TypeError("Attachment staging requires a model");
  if (!storage || typeof storage.upload !== "function") throw new TypeError("Attachment staging requires private storage");

  return Object.freeze({
    async stage({ actorUserId, pathVerseId, request, file } = {}) {
      let actorId;
      let verseId;
      let parsed;
      let inspected;
      try {
        actorId = normalizeChatNumericId(actorUserId);
        verseId = normalizeChatNumericId(pathVerseId);
        parsed = channelHubAttachmentStageRequestSchema.parse(request);
        if (!file?.buffer) throw new AttachmentInspectionError("CHANNEL_HUB_ATTACHMENT_REQUIRED", "Attachment is required");
        inspected = inspectAttachmentBytes({
          buffer: file.buffer,
          claimedMimeType: file.mimetype,
          displayName: file.originalname,
        });
      } catch (error) {
        throw mapError(error);
      }

      let authority;
      try {
        authority = await resolveAuthority({
          requestVerseId: verseId,
          actorUserId: actorId,
          roomId: parsed.roomId,
          channelId: parsed.channelId,
          action: "write",
          requireChannel: true,
        });
        const instance = await getActiveRecipeInstance(verseId);
        if (!instance || instance.status !== "active" || instance.recipe_key !== "channel_hub") {
          throw new ChannelHubAttachmentError("CHAT_TARGET_UNAVAILABLE", 404, "Chat target unavailable");
        }
        if (authority.channel?.recipe_instance_id != null
          && String(authority.channel.recipe_instance_id) !== String(instance.id)) {
          throw new ChannelHubAttachmentError("CHAT_TARGET_UNAVAILABLE", 404, "Chat target unavailable");
        }
      } catch (error) {
        throw mapError(error);
      }

      const stageId = crypto.randomUUID();
      const objectKey = `channel-hub/stages/${stageId}/${crypto.randomBytes(16).toString("hex")}`;
      let stage;
      try {
        stage = await model.allocateStage({
          stageId,
          actorUserId: actorId,
          verseId,
          roomId: parsed.roomId,
          channelId: parsed.channelId,
          senderSubaccountId: Number(authority.senderSubaccount.id),
          actionKey: parsed.actionKey,
          ordinal: parsed.ordinal,
          bucket: channelHubPrivateBucket(),
          objectKey,
          ...inspected,
        });
        if (stage?.status === "committed" || stage?.status === "verified") return receipt(stage);
      } catch (error) {
        throw mapError(error);
      }

      let storedBytes;
      try {
        try {
          await storage.upload({
            objectKey: stage.objectKey,
            bytes: file.buffer,
            mimeType: inspected.mimeType,
          });
        } catch {
          // Upload responses can be lost. Reading the same server-generated key
          // resolves the ambiguity without allocating another durable object.
        }
        storedBytes = await storage.download({ bucket: stage.bucket, objectKey: stage.objectKey });
        await model.markUploaded({ stageId: stage.stageId, actorUserId: actorId, actionKey: parsed.actionKey });
      } catch (error) {
        try {
          await model.recordFailure({
            stageId: stage.stageId,
            actorUserId: actorId,
            actionKey: parsed.actionKey,
            category: "storage_unavailable",
            terminal: false,
          });
        } catch { /* primary storage error remains authoritative */ }
        throw mapError(error);
      }

      let storedInspection;
      try {
        storedInspection = inspectAttachmentBytes({
          buffer: storedBytes,
          claimedMimeType: inspected.mimeType,
          displayName: inspected.displayName,
        });
        if (
          storedInspection.sha256 !== inspected.sha256
          || storedInspection.sizeBytes !== inspected.sizeBytes
          || storedInspection.mimeType !== inspected.mimeType
        ) throw new AttachmentInspectionError("CHANNEL_HUB_ATTACHMENT_STORED_MISMATCH", "Stored attachment verification failed");
      } catch (error) {
        try {
          await model.recordFailure({
            stageId: stage.stageId,
            actorUserId: actorId,
            actionKey: parsed.actionKey,
            category: "verification_mismatch",
            terminal: true,
          });
        } catch { /* preserve content-verification error */ }
        try { await storage.remove({ bucket: stage.bucket, objectKey: stage.objectKey }); } catch { /* cleanup worker retries */ }
        throw mapError(error);
      }

      try {
        stage = await model.markVerified({
          stageId: stage.stageId,
          actorUserId: actorId,
          actionKey: parsed.actionKey,
          sha256: storedInspection.sha256,
          sizeBytes: storedInspection.sizeBytes,
          mimeType: storedInspection.mimeType,
        });
        return receipt(stage);
      } catch (error) {
        throw mapError(error);
      }
    },

    async access({ actorUserId, pathVerseId, messageId, attachmentId } = {}) {
      let actorId;
      let verseId;
      try {
        actorId = normalizeChatNumericId(actorUserId);
        verseId = normalizeChatNumericId(pathVerseId);
      } catch (error) {
        throw mapError(error);
      }
      let target;
      try {
        target = await model.getAccessTarget({ messageId, attachmentId });
        if (!target || target.verseId !== verseId) {
          throw new ChannelHubAttachmentError("CHANNEL_HUB_ATTACHMENT_NOT_FOUND", 404, "Attachment unavailable");
        }
        await resolveAuthority({
          requestVerseId: verseId,
          actorUserId: actorId,
          roomId: target.roomId,
          channelId: target.channelId,
          action: "read",
          requireChannel: true,
        });
        const filtered = await moderationFilter([target.message], actorId);
        const visibility = filtered[0]?._moderation?.viewerVisibility;
        if (!filtered[0] || !new Set(["full", "full_audit", "own_content"]).has(visibility)) {
          throw new ChannelHubAttachmentError("CHANNEL_HUB_ATTACHMENT_NOT_FOUND", 404, "Attachment unavailable");
        }
        return storage.sign({
          bucket: target.bucket,
          objectKey: target.objectKey,
          expiresInSeconds: channelHubAttachmentSignedUrlTtl(),
        });
      } catch (error) {
        throw mapError(error);
      }
    },
  });
}

export const __test = Object.freeze({ mapError, receipt });
