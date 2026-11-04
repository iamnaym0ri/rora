import { supabase } from "../../../shared/db.js";
import { openMessageRow } from "../../../roraArch/contracts/protectedConversations.js";

function firstRow(data) {
  return Array.isArray(data) ? data[0] || null : data || null;
}

function stageRow(row) {
  if (!row) return null;
  return {
    stageId: row.stage_id || row.id,
    actorUserId: Number(row.actor_user_id),
    verseId: Number(row.verse_id),
    roomId: Number(row.room_id),
    channelId: Number(row.channel_id),
    actionKey: row.action_id,
    ordinal: Number(row.ordinal),
    bucket: row.storage_bucket,
    objectKey: row.storage_object_key,
    displayName: row.display_name,
    mediaClass: row.media_class,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    sha256: row.sha256,
    status: row.stage_status || row.status,
    expiresAt: row.expires_at,
    committedMessageId: row.committed_message_id || null,
    replayed: row.replayed === true,
  };
}

const ACCESS_TARGET_V2_MISSING = new Set(["PGRST202", "42883"]);

async function rpc(client, name, args) {
  const { data, error } = await client.rpc(name, args);
  if (error) throw error;
  return data;
}

export function makeAttachmentModel(client = supabase) {
  return Object.freeze({
    async allocateStage(args) {
      return stageRow(firstRow(await rpc(client, "allocate_channel_hub_attachment_stage", {
        p_stage_id: args.stageId,
        p_actor_user_id: args.actorUserId,
        p_verse_id: args.verseId,
        p_room_id: args.roomId,
        p_channel_id: args.channelId,
        p_sender_subaccount_id: args.senderSubaccountId,
        p_action_id: args.actionKey,
        p_ordinal: args.ordinal,
        p_storage_bucket: args.bucket,
        p_storage_object_key: args.objectKey,
        p_display_name: args.displayName,
        p_media_class: args.mediaClass,
        p_mime_type: args.mimeType,
        p_size_bytes: args.sizeBytes,
        p_sha256: args.sha256,
      })));
    },

    async readProviderStage(args) {
      return stageRow(firstRow(await rpc(client, "read_hub_provider_gif_stage_v1", {
        p_actor_user_id: args.actorUserId, p_verse_id: args.verseId, p_room_id: args.roomId,
        p_channel_id: args.channelId, p_sender_subaccount_id: args.senderSubaccountId,
        p_action_id: args.actionKey, p_ordinal: args.ordinal, p_request_hash: args.requestHash,
      })));
    },

    async allocateProviderStage(args) {
      return stageRow(firstRow(await rpc(client, "allocate_hub_provider_gif_stage_v1", {
        p_stage_id: args.stageId,
        p_actor_user_id: args.actorUserId,
        p_verse_id: args.verseId,
        p_room_id: args.roomId,
        p_channel_id: args.channelId,
        p_sender_subaccount_id: args.senderSubaccountId,
        p_action_id: args.actionKey,
        p_ordinal: args.ordinal,
        p_storage_bucket: args.bucket,
        p_storage_object_key: args.objectKey,
        p_display_name: args.displayName,
        p_media_class: args.mediaClass,
        p_mime_type: args.mimeType,
        p_size_bytes: args.sizeBytes,
        p_sha256: args.sha256,
        p_proof: args.proof,
      })));
    },

    async markUploaded({ stageId, actorUserId, actionKey }) {
      return stageRow(firstRow(await rpc(client, "mark_channel_hub_attachment_uploaded", {
        p_stage_id: stageId,
        p_actor_user_id: actorUserId,
        p_action_id: actionKey,
      })));
    },

    async markVerified({ stageId, actorUserId, actionKey, sha256, sizeBytes, mimeType }) {
      return stageRow(firstRow(await rpc(client, "mark_channel_hub_attachment_verified", {
        p_stage_id: stageId,
        p_actor_user_id: actorUserId,
        p_action_id: actionKey,
        p_sha256: sha256,
        p_size_bytes: sizeBytes,
        p_mime_type: mimeType,
      })));
    },

    async recordFailure({ stageId, actorUserId, actionKey, category, terminal }) {
      return stageRow(firstRow(await rpc(client, "record_channel_hub_attachment_failure", {
        p_stage_id: stageId,
        p_actor_user_id: actorUserId,
        p_action_id: actionKey,
        p_failure_category: category,
        p_terminal: terminal === true,
      })));
    },

    async listMessageAttachments(messageIds) {
      if (!Array.isArray(messageIds) || messageIds.length === 0) return [];
      const data = await rpc(client, "list_channel_hub_message_attachments", { p_message_ids: messageIds });
      return (data || []).map((row) => ({
        messageId: row.message_id,
        attachmentId: row.attachment_id,
        ordinal: Number(row.ordinal),
        displayName: row.display_name,
        mediaClass: row.media_class,
        mimeType: row.mime_type,
        sizeBytes: Number(row.size_bytes),
      }));
    },

    // PS-SWEEP 19 (CS-6 G1): v2 also answers the message's sender while its only hiding reason is the open
    // media check (owner_held); everyone else gets exactly v1's answer. Without migration 19 (v2 absent) the
    // v1 answer stands, so the sender's held attachment stays unavailable, as before.
    async getAccessTarget({ messageId, attachmentId, viewerUserId = null }) {
      let data;
      try {
        data = await rpc(client, "get_channel_hub_attachment_access_target_v2", {
          p_message_id: messageId,
          p_attachment_id: attachmentId,
          p_viewer: viewerUserId == null ? null : Number(viewerUserId),
        });
      } catch (error) {
        if (!ACCESS_TARGET_V2_MISSING.has(String(error?.code || "").toUpperCase())) throw error;
        data = await rpc(client, "get_channel_hub_attachment_access_target", {
          p_message_id: messageId,
          p_attachment_id: attachmentId,
        });
      }
      const row = firstRow(data);
      if (!row) return null;
      return {
        ownerHeld: row.owner_held === true,
        messageId: row.message_id,
        attachmentId: row.attachment_id,
        verseId: Number(row.verse_id),
        roomId: Number(row.room_id),
        channelId: Number(row.channel_id),
        bucket: row.storage_bucket,
        objectKey: row.storage_object_key,
        message: {
          id: row.message_id,
          user_id: row.actor_user_id == null ? null : Number(row.actor_user_id),
          sender_subaccount_id: Number(row.sender_subaccount_id),
          content: openMessageRow({ table: "verse_chat_messages", row: { id: row.message_id, content: row.content, content_enc: row.content_enc } }).content,
          room_id: Number(row.room_id),
          channel_id: Number(row.channel_id),
          created_at: row.message_created_at,
        },
      };
    },

    // Presentation metadata for a committed attachment: how the bytes should be
    // labelled, not whether they may be read. The service calls this ONLY after
    // getAccessTarget plus chat authority plus the moderation filter have all
    // passed, so it is deliberately a plain row read with no authority join of
    // its own — adding one here would create a second, quieter place where
    // "who may see this" is decided.
    //
    // It exists because the object's real MIME type no longer survives in
    // Storage: the S3 import rewrote every object in this bucket as
    // application/octet-stream, and this row is where the truth is.
    async getAttachmentPresentation({ messageId, attachmentId }) {
      const { data, error } = await client
        .from("channel_hub_message_attachments")
        .select("mime_type, display_name, media_class, size_bytes")
        .eq("id", attachmentId)
        .eq("message_id", messageId)
        .maybeSingle();
      if (error || !data) return null;
      return {
        mimeType: data.mime_type || null,
        displayName: data.display_name || null,
        mediaClass: data.media_class || null,
        sizeBytes: data.size_bytes == null ? null : Number(data.size_bytes),
      };
    },

    async claimCleanupBatch({ limit = 100, leaseSeconds = 120 } = {}) {
      const data = await rpc(client, "claim_channel_hub_attachment_cleanup", {
        p_limit: Math.min(100, Math.max(1, Number(limit) || 100)),
        p_lease_seconds: Math.min(600, Math.max(30, Number(leaseSeconds) || 120)),
      });
      return (data || []).map((row) => ({
        stageId: row.stage_id,
        leaseToken: row.lease_token,
        bucket: row.storage_bucket,
        objectKey: row.storage_object_key,
      }));
    },

    async authorizeCleanup({ stageId, leaseToken }) {
      return firstRow(await rpc(client, "authorize_channel_hub_attachment_cleanup", {
        p_stage_id: stageId,
        p_lease_token: leaseToken,
      }));
    },

    async completeCleanup({ stageId, leaseToken }) {
      return firstRow(await rpc(client, "complete_channel_hub_attachment_cleanup", {
        p_stage_id: stageId,
        p_lease_token: leaseToken,
      }));
    },

    async retryCleanup({ stageId, leaseToken, category }) {
      return firstRow(await rpc(client, "retry_channel_hub_attachment_cleanup", {
        p_stage_id: stageId,
        p_lease_token: leaseToken,
        p_failure_category: category,
      }));
    },
  });
}

export const attachmentModel = makeAttachmentModel();
