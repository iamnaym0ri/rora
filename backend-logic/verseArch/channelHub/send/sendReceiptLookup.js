// PLATFORM-SWEEP release 2.2, CS6-HUB-RELEASE-RECEIPT (android #1603; contract
// docs/reports/platform-sweep-2026-10/server/contracts/cs6-hub-receipt-contract.json).
//
// A READ-ONLY lookup of the canonical receipt of ONE Channel Hub reliable send,
// by the same actionKey and target the sender used. It answers the case where a
// held send was later released (held-text release replays the original request
// through the owning router, which writes the ordinary receipt) and the client
// only knows "released, committed=true" without the message UUID.
//
// It never writes, never resends and never screens: it reads
// channel_hub_send_receipts (the same row a replay of the POST would return), then
// (review R4, migration 25) the tombstone a deleted receipt leaves, and, when there
// is neither, the caller's own held_texts record for that operation. Review R4
// round 2: absence of all three is NOT proof the action never arrived (a receipt
// deleted before migration 25 left nothing behind, and the action key is the
// client's), so it answers unknown (reason unproven_absence), never not_received:
// no exact replay is authorized by a missing record.
// "committed" (a released or committed boolean) is never authority for a send.
import { z } from "zod";
import { supabase } from "../../../shared/db.js";
import {
  CHANNEL_HUB_SEND_CONTRACT_VERSION,
  CHANNEL_HUB_SEND_RECEIPT_STATUS,
  channelHubReliableSendReceiptSchema,
} from "../contracts/sendIdempotencySchemas.js";

export const CHANNEL_HUB_RECEIPT_LOOKUP_CONTRACT = "cs6-hub-receipt-2026-11-01.3";

export const CHANNEL_HUB_RECEIPT_STATE = Object.freeze({
  // The receipt exists: `receipt` is the canonical reliable-send receipt.
  COMMITTED: "committed",
  // The operation was written (released, or the sender's own write went
  // through) but its receipt is gone: the message was deleted afterwards.
  COMMITTED_UNAVAILABLE: "committed_unavailable",
  // Held for review, or a release is running: read again later.
  HELD: "held",
  // The sender withdrew the held send: never written.
  CANCELLED: "cancelled",
  // Refused, release failed, or the hold expired: never written. Definite.
  REFUSED: "refused",
  // The release outcome could not be confirmed: never resend.
  UNKNOWN: "unknown",
  // No receipt and no held record for this action at read time.
  NOT_RECEIVED: "not_received",
});

export const CHANNEL_HUB_RECEIPT_ERROR_CODE = Object.freeze({
  INVALID: "CHANNEL_HUB_RECEIPT_INVALID",
  TARGET_MISMATCH: "CHANNEL_HUB_RECEIPT_TARGET_MISMATCH",
  SCOPE_MISMATCH: "CHANNEL_HUB_RECEIPT_SCOPE_MISMATCH",
  UNAVAILABLE: "CHAT_TARGET_UNAVAILABLE",
  TEMPORARY_FAILURE: "CHANNEL_HUB_RECEIPT_TEMPORARY_FAILURE",
});

// The same UUID rule the send request schema applies to actionKey.
const actionKeySchema = z.string().uuid();
const HELD_STATE_TO_RECEIPT = Object.freeze({
  held: CHANNEL_HUB_RECEIPT_STATE.HELD,
  releasing: CHANNEL_HUB_RECEIPT_STATE.HELD,
  released: CHANNEL_HUB_RECEIPT_STATE.COMMITTED_UNAVAILABLE,
  withdrawn: CHANNEL_HUB_RECEIPT_STATE.CANCELLED,
  refused: CHANNEL_HUB_RECEIPT_STATE.REFUSED,
  release_failed: CHANNEL_HUB_RECEIPT_STATE.REFUSED,
  expired: CHANNEL_HUB_RECEIPT_STATE.REFUSED,
  unresolved: CHANNEL_HUB_RECEIPT_STATE.UNKNOWN,
});

export class ChannelHubReceiptLookupError extends Error {
  constructor(code, httpStatus, publicMessage) {
    super(publicMessage);
    this.name = "ChannelHubReceiptLookupError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.publicMessage = publicMessage;
  }
}

function positiveId(value) {
  const text = String(value ?? "").trim();
  if (!/^[1-9]\d{0,17}$/.test(text)) return null;
  const number = Number(text);
  return Number.isSafeInteger(number) ? number : null;
}

function invalid() {
  return new ChannelHubReceiptLookupError(CHANNEL_HUB_RECEIPT_ERROR_CODE.INVALID, 400, "Invalid receipt lookup");
}

function temporary(cause) {
  const error = new ChannelHubReceiptLookupError(CHANNEL_HUB_RECEIPT_ERROR_CODE.TEMPORARY_FAILURE, 503, "Receipt lookup temporarily unavailable");
  error.cause = cause;
  return error;
}

function iso(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function answer(actionKey, state, extra = {}) {
  return {
    contract: CHANNEL_HUB_RECEIPT_LOOKUP_CONTRACT,
    version: CHANNEL_HUB_SEND_CONTRACT_VERSION,
    actionKey,
    state,
    // The only state in which the client may send anything: an EXACT replay of
    // the same actionKey and payload (the POST is idempotent by actionKey and
    // fingerprint). A client that already holds a known-hold or committed record
    // for this action must treat not_received as unknown.
    exactReplayAllowed: state === CHANNEL_HUB_RECEIPT_STATE.NOT_RECEIVED,
    ...extra,
  };
}

// PLATFORM-SWEEP release 2.2.1 (live smoke S4, 1 Nov): the lookup resolves the READ authority, and the chat authority
// resolves `senderSubaccount` only for write, presence and access_request (channelHubChatAuthority.js), so on a read
// it is null and every receipt and tombstone answered 409 SCOPE_MISMATCH. The caller's persona is the validated
// active membership's subaccount: the same id the write path binds as the sender. No persona: refused (fail closed).
function callerPersona(authority) {
  const id = authority?.senderSubaccount?.id ?? authority?.membership?.subaccount_id;
  return id == null || id === "" ? null : Number(id);
}

export function createChannelHubReceiptLookup({ resolveAuthority, getActiveRecipeInstance, db = () => supabase } = {}) {
  if (typeof resolveAuthority !== "function") throw new TypeError("Receipt lookup requires chat authority");
  if (typeof getActiveRecipeInstance !== "function") throw new TypeError("Receipt lookup requires recipe identity");

  return async function lookup({ actorUserId, pathVerseId, actionKey, roomId, channelId } = {}) {
    const actorId = positiveId(actorUserId);
    const verseId = positiveId(pathVerseId);
    const room = positiveId(roomId);
    const channel = positiveId(channelId);
    const key = String(actionKey ?? "").trim();
    if (!actorId || !verseId || !room || !channel || !actionKeySchema.safeParse(key).success) throw invalid();
    const action = key.toLowerCase();

    // The same target-aware read boundary as the room read (no write action).
    const authority = await resolveAuthority({
      requestVerseId: verseId,
      actorUserId: actorId,
      roomId: room,
      channelId: channel,
      action: "read",
      requireChannel: true,
    });
    const instance = await getActiveRecipeInstance(verseId);
    if (!instance || instance.status !== "active" || instance.recipe_key !== "channel_hub") {
      throw new ChannelHubReceiptLookupError(CHANNEL_HUB_RECEIPT_ERROR_CODE.UNAVAILABLE, 404, "Chat target unavailable");
    }

    const client = db();
    const readReceipt = async () => {
      try {
        const { data, error } = await client.from("channel_hub_send_receipts")
          .select("action_id, room_id, channel_id, sender_subaccount_id, message_id, created_at")
          .eq("actor_user_id", actorId).eq("verse_id", verseId).eq("action_id", action)
          .maybeSingle();
        if (error) throw error;
        return data || null;
      } catch (error) {
        throw temporary(error);
      }
    };
    const committedAnswer = async (receiptRow) => {
      if (Number(receiptRow.room_id) !== room || Number(receiptRow.channel_id) !== channel) {
        throw new ChannelHubReceiptLookupError(CHANNEL_HUB_RECEIPT_ERROR_CODE.TARGET_MISMATCH, 409, "This send belongs to a different room or channel");
      }
      const persona = callerPersona(authority);
      if (persona == null || Number(receiptRow.sender_subaccount_id) !== Number(persona)) {
        throw new ChannelHubReceiptLookupError(CHANNEL_HUB_RECEIPT_ERROR_CODE.SCOPE_MISMATCH, 409, "This send belongs to a different Verse persona");
      }
      let attachmentRows;
      try {
        const { data, error } = await client.from("channel_hub_message_attachments")
          .select("id, stage_id, ordinal, display_name, media_class, mime_type, size_bytes")
          .eq("message_id", receiptRow.message_id);
        if (error) throw error;
        attachmentRows = Array.isArray(data) ? data : [];
      } catch (error) {
        throw temporary(error);
      }
      const attachments = attachmentRows
        .map((row) => ({
          id: row.id,
          stageId: row.stage_id,
          ordinal: Number(row.ordinal),
          name: row.display_name,
          mediaClass: row.media_class,
          mimeType: row.mime_type,
          sizeBytes: Number(row.size_bytes),
        }))
        .sort((a, b) => a.ordinal - b.ordinal);
      const receipt = channelHubReliableSendReceiptSchema.parse({
        version: CHANNEL_HUB_SEND_CONTRACT_VERSION,
        actionKey: action,
        status: CHANNEL_HUB_SEND_RECEIPT_STATUS.DUPLICATE,
        messageId: receiptRow.message_id,
        createdAt: iso(receiptRow.created_at),
        replayed: true,
        retryable: false,
        target: { verseId, roomId: room, channelId: channel },
        ...(attachments.length ? { attachments } : {}),
      });
      return answer(action, CHANNEL_HUB_RECEIPT_STATE.COMMITTED, { receipt });
    };

    const first = await readReceipt();
    if (first) return committedAnswer(first);

    // Review R4 (PS-FUNC-API-726; migration 25): a receipt deleted with its message leaves a tombstone, so a
    // committed-then-deleted send is committed_unavailable, never "not received, send again". An unreadable (or
    // missing) tombstone table is a temporary failure: absence is never inferred from a failed read.
    let tombstone;
    try {
      const { data, error } = await client.from("channel_hub_send_receipt_tombstones")
        .select("room_id, channel_id, sender_subaccount_id, deleted_at")
        .eq("actor_user_id", actorId).eq("verse_id", verseId).eq("action_id", action)
        .maybeSingle();
      if (error) throw error;
      tombstone = data || null;
    } catch (error) {
      throw temporary(error);
    }
    if (tombstone) {
      if (Number(tombstone.room_id) !== room || Number(tombstone.channel_id) !== channel) {
        throw new ChannelHubReceiptLookupError(CHANNEL_HUB_RECEIPT_ERROR_CODE.TARGET_MISMATCH, 409, "This send belongs to a different room or channel");
      }
      const persona = callerPersona(authority);
      if (persona == null || Number(tombstone.sender_subaccount_id) !== Number(persona)) {
        throw new ChannelHubReceiptLookupError(CHANNEL_HUB_RECEIPT_ERROR_CODE.SCOPE_MISMATCH, 409, "This send belongs to a different Verse persona");
      }
      return answer(action, CHANNEL_HUB_RECEIPT_STATE.COMMITTED_UNAVAILABLE, { reason: "message_deleted" });
    }

    let heldRow;
    try {
      const { data, error } = await client.from("held_texts")
        .select("id, state, target_context, release_in_doubt_at, decision_detail")
        .eq("user_id", actorId).eq("operation_scope", `channel_hub:${verseId}`).eq("operation_key", action)
        .maybeSingle();
      if (error) throw error;
      heldRow = data || null;
    } catch (error) {
      throw temporary(error);
    }
    // Review R4 round 2 (PS-FUNC-API-726): no receipt, tombstone or held record is not proof of absence across the
    // rollout (a receipt deleted before migration 25 left no tombstone). Unknown; never "safe to resend".
    if (!heldRow) return answer(action, CHANNEL_HUB_RECEIPT_STATE.UNKNOWN, { reason: "unproven_absence" });

    const context = heldRow.target_context && typeof heldRow.target_context === "object" ? heldRow.target_context : {};
    if ((context.roomId != null && Number(context.roomId) !== room) || (context.channelId != null && Number(context.channelId) !== channel)) {
      throw new ChannelHubReceiptLookupError(CHANNEL_HUB_RECEIPT_ERROR_CODE.TARGET_MISMATCH, 409, "This send belongs to a different room or channel");
    }
    // A release that committed between the two reads: its receipt now exists.
    if (heldRow.state === "released") {
      const again = await readReceipt();
      if (again) return committedAnswer(again);
    }
    const state = HELD_STATE_TO_RECEIPT[heldRow.state] || CHANNEL_HUB_RECEIPT_STATE.UNKNOWN;
    return answer(action, state, {
      heldId: heldRow.id,
      ...(state === CHANNEL_HUB_RECEIPT_STATE.HELD ? { deliveryUnconfirmed: Boolean(heldRow.release_in_doubt_at) } : {}),
      ...(state === CHANNEL_HUB_RECEIPT_STATE.COMMITTED_UNAVAILABLE && heldRow.decision_detail === "operation_committed"
        ? { reason: "operation_committed" } : {}),
    });
  };
}
