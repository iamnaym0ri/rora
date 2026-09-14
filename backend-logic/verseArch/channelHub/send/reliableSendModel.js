import { supabase } from "../../../shared/db.js";
export { RELIABLE_SEND_DB_CODE } from "./reliableSendDbCodes.js";

function firstRow(data) {
  if (Array.isArray(data)) return data[0] || null;
  return data || null;
}

export function makeReliableSendModel(client = supabase) {
  return {
    async commitTextMessage({
      actorUserId,
      verseId,
      roomId,
      channelId,
      senderSubaccountId,
      actionKey,
      requestFingerprint,
      content,
      contentEnc = null,
      replyToMessageId,
      attachmentStageId = null,
      messageId = null,
    }) {
      const { data, error } = await client.rpc("apply_channel_hub_message_send", {
        p_actor_user_id: actorUserId,
        p_verse_id: verseId,
        p_room_id: roomId,
        p_channel_id: channelId,
        p_sender_subaccount_id: senderSubaccountId,
        p_action_id: actionKey,
        p_request_fingerprint: requestFingerprint,
        p_content: content,
        p_reply_to_message_id: replyToMessageId,
        p_attachment_stage_id: attachmentStageId,
        p_message_id: messageId,
        p_content_enc: contentEnc,
      });
      if (error) throw error;
      const row = firstRow(data);
      if (!row) {
        const missing = new Error("Reliable send returned no receipt");
        missing.code = "reliable_send_receipt_missing";
        throw missing;
      }
      const attachment = row.attachment_id ? {
        id: row.attachment_id,
        stageId: row.attachment_stage_id,
        ordinal: Number(row.attachment_ordinal),
        name: row.attachment_display_name,
        mediaClass: row.attachment_media_class,
        mimeType: row.attachment_mime_type,
        sizeBytes: Number(row.attachment_size_bytes),
      } : null;
      return {
        messageId: row.message_id,
        createdAt: row.message_created_at,
        replayed: row.replayed === true,
        roomId: Number(row.receipt_room_id),
        channelId: Number(row.receipt_channel_id),
        attachment,
      };
    },
  };
}

export const reliableSendModel = makeReliableSendModel();
