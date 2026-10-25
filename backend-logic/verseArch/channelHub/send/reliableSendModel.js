import { supabase } from "../../../shared/db.js";
export { RELIABLE_SEND_DB_CODE } from "./reliableSendDbCodes.js";

function firstRow(data) {
  if (Array.isArray(data)) return data[0] || null;
  return data || null;
}

function attachmentOf(row) {
  return row?.attachment_id ? {
    id: row.attachment_id,
    stageId: row.attachment_stage_id,
    ordinal: Number(row.attachment_ordinal),
    name: row.attachment_display_name,
    mediaClass: row.attachment_media_class,
    mimeType: row.attachment_mime_type,
    sizeBytes: Number(row.attachment_size_bytes),
  } : null;
}

// PostgREST "function not found" and Postgres "undefined function".
const MISSING_FUNCTION_CODES = new Set(["PGRST202", "42883"]);

export function makeReliableSendModel(client = supabase) {
  // The slot of the caller's own stage, for choosing the function only (the
  // function itself re-checks everything). null when it isn't the caller's or
  // doesn't exist: v1 then refuses it exactly as before.
  async function stageSlot({ stageId, actorUserId, verseId }) {
    const { data, error } = await client
      .from("channel_hub_attachment_stages")
      .select("ordinal")
      .eq("id", stageId)
      .eq("actor_user_id", actorUserId)
      .eq("verse_id", verseId)
      .maybeSingle();
    if (error) throw error;
    return data ? Number(data.ordinal) : null;
  }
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
      // VERSE-B6S2 W-2: the ordered stage list. No stage, or one stage in slot
      // 0, keeps the unchanged 12-argument function, so an old database serves
      // every send it served before. 2–5 stages, or one stage in a slot above 0
      // (left after removing or replacing a file; iMac SR-C00-01), need
      // apply_channel_hub_message_send_v2: v1 only accepts slot 0. The slot is
      // the stage's own, so a replay takes the same function as the first send.
      attachmentStageIds = null,
      messageId = null,
    }) {
      const stageIds = Array.isArray(attachmentStageIds)
        ? attachmentStageIds
        : (attachmentStageId ? [attachmentStageId] : []);
      if (stageIds.length > 1 || (stageIds.length === 1 && await stageSlot({ stageId: stageIds[0], actorUserId, verseId }) > 0)) {
        const { data, error } = await client.rpc("apply_channel_hub_message_send_v2", {
          p_actor_user_id: actorUserId,
          p_verse_id: verseId,
          p_room_id: roomId,
          p_channel_id: channelId,
          p_sender_subaccount_id: senderSubaccountId,
          p_action_id: actionKey,
          p_request_fingerprint: requestFingerprint,
          p_content: content,
          p_reply_to_message_id: replyToMessageId,
          p_attachment_stage_ids: stageIds,
          p_message_id: messageId,
          p_content_enc: contentEnc,
        });
        if (error) {
          if (MISSING_FUNCTION_CODES.has(String(error.code || ""))) {
            const unavailable = new Error("Multi-attachment send is not installed");
            unavailable.code = "reliable_send_multi_unavailable";
            throw unavailable;
          }
          throw error;
        }
        const rows = Array.isArray(data) ? data : (data ? [data] : []);
        const row = rows[0];
        if (!row) {
          const missing = new Error("Reliable send returned no receipt");
          missing.code = "reliable_send_receipt_missing";
          throw missing;
        }
        const attachments = rows.map(attachmentOf).filter(Boolean).sort((a, b) => a.ordinal - b.ordinal);
        return {
          messageId: row.message_id,
          createdAt: row.message_created_at,
          replayed: row.replayed === true,
          roomId: Number(row.receipt_room_id),
          channelId: Number(row.receipt_channel_id),
          attachment: attachments[0] || null,
          attachments,
        };
      }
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
        p_attachment_stage_id: stageIds[0] || null,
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
      const attachment = attachmentOf(row);
      return {
        messageId: row.message_id,
        createdAt: row.message_created_at,
        replayed: row.replayed === true,
        roomId: Number(row.receipt_room_id),
        channelId: Number(row.receipt_channel_id),
        attachment,
        attachments: attachment ? [attachment] : [],
      };
    },
  };
}

export const reliableSendModel = makeReliableSendModel();
