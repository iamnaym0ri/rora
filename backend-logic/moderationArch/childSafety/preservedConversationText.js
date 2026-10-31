// CS-3 (PS-SAFE-API-908): the text of a preserved conversation, for the owner's restricted export. The database
// export (export_child_safety_conversation_v1: root, a live privileged session, a purpose, logged) returns each
// message's stored text column and its sealed copy with the binding context of its original row. A sealed copy
// opens only with the application's key, which the database never holds, so the owner's direct session opens it
// here. Ids and text only: no media location is in the export, and nothing here reads one.
import { openMessage, isContentMarker } from "../../roraArch/contracts/protectedConversations.js";

const FIELD = Object.freeze({ main_messages: "body", dm_messages: "content" });

/** One export row → { messageId, …, text, textSource } with the text opened when it is sealed. Throws on a bad envelope. */
export function openPreservedMessage(row, { env = process.env } = {}) {
  const table = String(row?.message_table || "");
  if (!FIELD[table]) throw Object.assign(new Error("not a preserved message row"), { code: "preserved_message_invalid" });
  const id = String(row.message_id || "");
  // The envelope must be bound to exactly this row; a row whose recorded context doesn't match is refused.
  if (row.envelope_context !== `${table}:${id}:${FIELD[table]}`) throw Object.assign(new Error("envelope context mismatch"), { code: "preserved_message_context_mismatch" });
  const stored = row.body == null ? "" : String(row.body);
  let text = stored;
  let textSource = "stored";
  if (row.body_enc) {
    text = openMessage({ table, id, sealed: row.body_enc, env });
    textSource = "sealed";
  } else if (stored === "" || isContentMarker(stored)) {
    textSource = stored === "" ? "none" : "marker";
  }
  return {
    messageTable: table, messageId: id, senderUserId: row.sender_user_id ?? null, senderSubaccountId: row.sender_subaccount_id ?? null,
    sentAt: row.sent_at, editedAt: row.edited_at ?? null, isAnchor: row.is_anchor === true, attachmentCount: Number(row.attachment_count || 0),
    text, textSource,
  };
}

/** Every row of one export; the conversation header once. */
export function openPreservedConversation(rows, options = {}) {
  const list = Array.isArray(rows) ? rows : [];
  if (!list.length) return { conversation: null, messages: [] };
  const first = list[0];
  if (list.some((row) => row.preservation_id !== first.preservation_id)) throw Object.assign(new Error("rows of more than one preservation"), { code: "preserved_rows_mixed" });
  return {
    conversation: {
      preservationId: first.preservation_id, caseReference: first.case_reference ?? null, triggerKind: first.trigger_kind,
      contentReportId: first.content_report_id ?? null, evidenceId: first.evidence_id ?? null,
      conversationKind: first.conversation_kind, conversationId: first.conversation_id, anchorMessageId: first.anchor_message_id ?? null,
      anchorAt: first.anchor_at, windowRule: first.window_rule, participants: first.participants,
      preservedAt: first.preserved_at, preserveUntil: first.preserve_until,
    },
    messages: list.map((row) => openPreservedMessage(row, options)),
  };
}
