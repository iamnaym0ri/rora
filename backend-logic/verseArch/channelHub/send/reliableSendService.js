import crypto from "node:crypto";
import { noteMessagePublication } from "../../health/healthSignalRecorder.js";
import { messageColumns } from "../../../roraArch/contracts/protectedConversations.js";
import {
  CHANNEL_HUB_RELIABLE_SEND_ERROR_CODE,
  CHANNEL_HUB_SEND_RECEIPT_STATUS,
  channelHubReliableSendReceiptSchema,
  channelHubSendIdempotencyRequestSchema,
} from "../contracts/sendIdempotencySchemas.js";
import {
  ChannelHubChatAuthorityError,
  normalizeChatNumericId,
} from "../../services/channelHubChatAuthority.js";
import { RELIABLE_SEND_DB_CODE } from "./reliableSendDbCodes.js";
import { emitVerseChatChanged } from "../../../realtimeArch/realtimeEmit.js";
import { wakeMediaReleaseDrainer } from "../../../roraArch/services/mediaReleaseDrainer.js";

export class ReliableSendError extends Error {
  constructor(code, httpStatus, publicMessage) {
    super(publicMessage || code);
    this.name = "ReliableSendError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.publicMessage = publicMessage || "Unable to send message";
  }
}

function stableIntentJson(value) {
  return JSON.stringify({
    version: value.version,
    actorUserId: value.actorUserId,
    target: {
      verseId: value.target.verseId,
      roomId: value.target.roomId,
      channelId: value.target.channelId,
    },
    senderSubaccountId: value.senderSubaccountId,
    messageKind: value.attachments.length > 0 ? "channel_attachment_v1" : "channel_text_v1",
    body: value.body,
    replyToMessageId: value.replyToMessageId,
    // Stage metadata is server-owned and immutable. The locked request's name
    // and mediaType fields are hints only; only the stage id belongs in the
    // semantic send identity.
    attachments: value.attachments.map((attachment) => ({
      clientAttachmentId: attachment.clientAttachmentId,
    })),
  });
}

export function computeReliableSendFingerprint(value) {
  return crypto.createHash("sha256").update(stableIntentJson(value), "utf8").digest("hex");
}

function mapCommitError(error) {
  if (error instanceof ReliableSendError || error instanceof ChannelHubChatAuthorityError) {
    return error;
  }
  if (error?.code === RELIABLE_SEND_DB_CODE.IDEMPOTENCY_CONFLICT) {
    return new ReliableSendError(
      CHANNEL_HUB_RELIABLE_SEND_ERROR_CODE.IDEMPOTENCY_CONFLICT,
      409,
      "This send action conflicts with its original content",
    );
  }
  if (error?.code === RELIABLE_SEND_DB_CODE.COMMITTED_UNAVAILABLE) {
    return new ReliableSendError(
      CHANNEL_HUB_RELIABLE_SEND_ERROR_CODE.COMMITTED_UNAVAILABLE,
      410,
      "This message was sent and is no longer available",
    );
  }
  if (error?.code === RELIABLE_SEND_DB_CODE.AUTHORITY_DENIED) {
    return new ReliableSendError("CHAT_TARGET_UNAVAILABLE", 404, "Chat target unavailable");
  }
  if (error?.code === RELIABLE_SEND_DB_CODE.INVALID) {
    return new ReliableSendError(
      CHANNEL_HUB_RELIABLE_SEND_ERROR_CODE.INVALID,
      400,
      "Invalid send action",
    );
  }
  if (error?.code === "reliable_send_multi_unavailable") {
    return new ReliableSendError(
      CHANNEL_HUB_RELIABLE_SEND_ERROR_CODE.MULTI_ATTACHMENT_UNAVAILABLE,
      503,
      "Sending several attachments in one message isn't available yet",
    );
  }
  if (error?.code === "R4B04") {
    return new ReliableSendError(
      CHANNEL_HUB_RELIABLE_SEND_ERROR_CODE.ATTACHMENT_UNAVAILABLE,
      409,
      "Attachment stage is unavailable",
    );
  }
  return new ReliableSendError(
    CHANNEL_HUB_RELIABLE_SEND_ERROR_CODE.TEMPORARY_FAILURE,
    503,
    "Message service temporarily unavailable",
  );
}

export function createReliableSendService({
  resolveAuthority,
  getActiveRecipeInstance,
  model,
  onCreated = async () => {},
  onPostCommitFailure = () => {},
  wakeRelease = wakeMediaReleaseDrainer,
} = {}) {
  if (typeof resolveAuthority !== "function") throw new TypeError("Reliable send requires chat authority");
  if (typeof getActiveRecipeInstance !== "function") throw new TypeError("Reliable send requires recipe identity");
  if (!model || typeof model.commitTextMessage !== "function") throw new TypeError("Reliable send requires a commit model");

  return {
    async send({ actorUserId, pathVerseId, request } = {}) {
      let actorId;
      let routeVerseId;
      let parsed;
      try {
        actorId = normalizeChatNumericId(actorUserId);
        routeVerseId = normalizeChatNumericId(pathVerseId);
        parsed = channelHubSendIdempotencyRequestSchema.parse(request);
      } catch (error) {
        if (error instanceof ChannelHubChatAuthorityError) throw error;
        throw new ReliableSendError(
          CHANNEL_HUB_RELIABLE_SEND_ERROR_CODE.INVALID,
          400,
          "Invalid send action",
        );
      }

      if (parsed.target.verseId !== routeVerseId) {
        throw new ReliableSendError("CHAT_TARGET_UNAVAILABLE", 404, "Chat target unavailable");
      }

      // The existing shared resolver remains the first target-aware boundary.
      // No database/storage/audit mutation occurs before it returns exact rows.
      const authority = await resolveAuthority({
        requestVerseId: routeVerseId,
        actorUserId: actorId,
        roomId: parsed.target.roomId,
        channelId: parsed.target.channelId,
        action: "write",
        requireChannel: true,
        replyToMessageId: parsed.replyToMessageId,
      });

      const instance = await getActiveRecipeInstance(routeVerseId);
      if (!instance || instance.status !== "active" || instance.recipe_key !== "channel_hub") {
        throw new ReliableSendError("CHAT_TARGET_UNAVAILABLE", 404, "Chat target unavailable");
      }
      if (
        authority.channel?.recipe_instance_id != null
        && String(authority.channel.recipe_instance_id) !== String(instance.id)
      ) {
        throw new ReliableSendError("CHAT_TARGET_UNAVAILABLE", 404, "Chat target unavailable");
      }

      const normalizedBody = parsed.body.trim();
      if (!normalizedBody && parsed.attachments.length === 0) {
        throw new ReliableSendError(
          CHANNEL_HUB_RELIABLE_SEND_ERROR_CODE.INVALID,
          400,
          "Invalid send action",
        );
      }

      const semanticIntent = {
        version: parsed.version,
        actorUserId: actorId,
        target: parsed.target,
        senderSubaccountId: Number(authority.senderSubaccount.id),
        body: normalizedBody,
        replyToMessageId: parsed.replyToMessageId,
        attachments: parsed.attachments.map((attachment) => ({
          clientAttachmentId: attachment.clientAttachmentId,
        })),
      };
      const requestFingerprint = computeReliableSendFingerprint(semanticIntent);
      // The fingerprint is the plaintext intent; what is stored may be an
      // envelope bound to a message id, so the id is chosen here and handed to
      // the function. On a replay the receipt names the ORIGINAL message, and
      // that returned id — never this one — is what everything downstream uses.
      const messageId = crypto.randomUUID();
      const columns = messageColumns({ table: "verse_chat_messages", id: messageId, text: normalizedBody });

      let committed;
      try {
        committed = await model.commitTextMessage({
          actorUserId: actorId,
          verseId: routeVerseId,
          roomId: parsed.target.roomId,
          channelId: parsed.target.channelId,
          senderSubaccountId: semanticIntent.senderSubaccountId,
          actionKey: parsed.actionKey,
          requestFingerprint,
          messageId,
          content: columns.content ?? "",
          contentEnc: columns.content_enc ?? null,
          replyToMessageId: parsed.replyToMessageId,
          // The single id keeps the model's call contract; the list (W-2) wins
          // when present.
          attachmentStageId: semanticIntent.attachments[0]?.clientAttachmentId || null,
          attachmentStageIds: semanticIntent.attachments.map((attachment) => attachment.clientAttachmentId),
        });
      } catch (error) {
        throw mapCommitError(error);
      }

      if (
        Number(committed.roomId) !== parsed.target.roomId
        || Number(committed.channelId) !== parsed.target.channelId
      ) {
        throw new ReliableSendError(
          CHANNEL_HUB_RELIABLE_SEND_ERROR_CODE.TEMPORARY_FAILURE,
          503,
          "Message service temporarily unavailable",
        );
      }

      const receiptInput = {
        version: parsed.version,
        actionKey: parsed.actionKey,
        status: committed.replayed
          ? CHANNEL_HUB_SEND_RECEIPT_STATUS.DUPLICATE
          : CHANNEL_HUB_SEND_RECEIPT_STATUS.CREATED,
        messageId: committed.messageId,
        createdAt: committed.createdAt,
        replayed: committed.replayed,
        retryable: false,
        target: {
          verseId: routeVerseId,
          roomId: committed.roomId,
          channelId: committed.channelId,
        },
      };
      const committedAttachments = Array.isArray(committed.attachments)
        ? committed.attachments
        : (committed.attachment ? [committed.attachment] : []);
      if (committedAttachments.length) receiptInput.attachments = committedAttachments;
      const receipt = channelHubReliableSendReceiptSchema.parse(receiptInput);

      // Provider-only Hub media can release inside the commit transaction.
      // Both a fresh receipt and a recovered receipt nudge the same durable
      // outbox. Ordinary held media has no release row to drain. Recipient
      // effects stay exclusively with that outbox, never the send handler.
      if (committedAttachments.length) {
        try { wakeRelease(); } catch {
          try { onPostCommitFailure(); } catch { /* committed receipt survives */ }
        }
      }

      if (!committed.replayed) {
        // Track A / A2c — this lane commits its own message and does NOT go
        // through the canonical writer's content seam, so without this hook a
        // Verse sending through the reliable lane would look silent. A
        // replayed send records nothing (the table is write-once anyway).
        if (!committedAttachments.length) void noteMessagePublication({
          verseId: routeVerseId,
          messageId: receipt.messageId,
          userId: actorId,
          recipeInstanceId: instance?.id || null,
          publishedAt: committed.createdAt ? new Date(committed.createdAt).toISOString() : null,
        });

        // A message with an attachment uses admission (contract §3.3):
        // the database's AFTER INSERT trigger on channel_hub_message_attachments
        // (media_safety_hub_attachment_hold_v1, migration 04) holds the message
        // and writes its admission in the commit's transaction. A verified
        // provider-only send can release after its final binding; the byte
        // route returns nothing while an admission is held. No doorbell here;
        // the release outbox rings it once (verseArch/services/mediaReleaseEffects.js).
        const admissionHeld = committedAttachments.length > 0;
        // Realtime doorbell, after the commit and outside the onCreated
        // try/catch that follows: this cannot throw by construction, and a
        // replayed (idempotent duplicate) send must not re-notify.
        if (!admissionHeld) {
          emitVerseChatChanged({
            verseId: routeVerseId,
            roomId: receipt.target.roomId,
            channelId: receipt.target.channelId,
          });
        }
        try {
          await onCreated({
            messageId: receipt.messageId,
            actorUserId: actorId,
            senderSubaccountId: semanticIntent.senderSubaccountId,
            verseId: routeVerseId,
            verseType: String(authority.verse.template_key || ""),
            roomId: receipt.target.roomId,
            channelId: receipt.target.channelId,
            channelKey: `${routeVerseId}:${String(authority.room.name || "").trim().toLowerCase()}:${String(authority.channel.slug || authority.channel.id).trim().toLowerCase()}`,
            content: normalizedBody,
            replyToMessageId: parsed.replyToMessageId,
            createdAt: receipt.createdAt,
            // The attachment reaches moderation (it used to pass no media, so
            // Channel Hub attachments were never queued for screening).
            // VERSE-B6S2 W-2: every attachment, in message order.
            attachments: committedAttachments.map((attachment) => ({
              url: `/verses/${routeVerseId}/channel-hub/messages/${receipt.messageId}/attachments/${attachment.id}/content`,
              type: attachment.mediaClass || null,
              mime: attachment.mimeType || null,
              attachmentId: attachment.id,
              stageId: attachment.stageId,
            })),
            admissionHeld,
          });
        } catch {
          try {
            onPostCommitFailure();
          } catch {
            // A diagnostic hook must never turn a committed message into a
            // false failure visible to the client.
          }
        }
      }

      return receipt;
    },
  };
}
