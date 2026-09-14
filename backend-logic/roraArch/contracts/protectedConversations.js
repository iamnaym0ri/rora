// PROTECTED CONVERSATIONS — the codec for message bodies and their copies.
//
// One place decides how a private message is stored: which purpose, which
// context, which column carries the envelope, and what a reader gets back.
// Models seal on write and open on read; nothing else touches the envelope.
//
//   dm_messages.content             purpose `dm_message`         context `dm_messages:<id>:content`
//   verse_chat_messages.content     purpose `verse_chat_message` context `verse_chat_messages:<id>:content`
//   main_messages.body              purpose `main_message`       context `main_messages:<id>:body`
//   dm_threads.last_message_text    purpose `dm_thread_preview`  context `dm_threads:<id>:last_message_text`
//   verse_activity_events.payload.messagePreview (sealed copy at payload.messagePreviewEnc)
//                                   purpose `activity_preview`   context `verse_activity_events:<recipient>:<object_type>:<object_id>:messagePreview`
//
// The sealed copy of a message lives beside the plaintext column
// (`content_enc`, `body_enc`, `last_message_text_enc`, `payload.messagePreviewEnc`).
// Every envelope is bound to its row — a ciphertext moved to
// another row does not open. A message id is therefore chosen BEFORE the
// insert (uuid tables: here; `main_messages`: `allocate_main_message_id_v1`).
//
// Two constant markers stay readable in every mode: `[attachment]` and
// `[media]` name a message with no text; they are not content.
//
// ROLLOUT MODE — `RORA_PROTECTED_CONVERSATIONS`:
//   off     (default until keys and the migration are live) read/write plaintext only
//   dual    write plaintext AND sealed; read sealed when present   ← transitional
//   sealed  write sealed, plaintext column left empty; read sealed, plaintext only for unconverted rows
// Reading is the same in every mode: an envelope that fails to open is an
// error, never a fallback to the plaintext beside it or to another row.

import { decryptField, encryptField, isEnvelope, parseEnvelope, ProtectedDataError } from "../../shared/protectedData.js";
import { logger } from "../../shared/logger.js";

export const PROTECTED_CONVERSATIONS_MODES = Object.freeze(["off", "dual", "sealed"]);

export function protectedConversationsMode(env = process.env) {
  const raw = String(env.RORA_PROTECTED_CONVERSATIONS || "off").trim().toLowerCase();
  if (!PROTECTED_CONVERSATIONS_MODES.includes(raw)) {
    throw Object.assign(new Error(`RORA_PROTECTED_CONVERSATIONS must be one of ${PROTECTED_CONVERSATIONS_MODES.join("|")}`), { code: "protected_conversations_mode_invalid" });
  }
  return raw;
}

/** The message tables: plaintext column, sealed column, purpose, and what an empty plaintext looks like. */
export const CONVERSATION_TABLES = Object.freeze({
  dm_messages: Object.freeze({ plain: "content", sealed: "content_enc", purpose: "dm_message", field: "content", empty: null, maxChars: 5000 }),
  verse_chat_messages: Object.freeze({ plain: "content", sealed: "content_enc", purpose: "verse_chat_message", field: "content", empty: "", maxChars: 2000 }),
  main_messages: Object.freeze({ plain: "body", sealed: "body_enc", purpose: "main_message", field: "body", empty: "", maxChars: 4000 }),
  dm_threads: Object.freeze({ plain: "last_message_text", sealed: "last_message_text_enc", purpose: "dm_thread_preview", field: "last_message_text", empty: null, maxChars: 280 }),
});

/** Messages with no text carry one of these instead of content. Never sealed. */
export const CONTENT_MARKERS = Object.freeze(["[attachment]", "[media]"]);

export function isContentMarker(text) {
  return CONTENT_MARKERS.includes(String(text ?? "").trim());
}

function spec(table) {
  const s = CONVERSATION_TABLES[table];
  if (!s) throw Object.assign(new Error(`not a conversation table: ${table}`), { code: "protected_conversations_table_unknown" });
  return s;
}

function contextFor(table, id) {
  if (id === null || id === undefined || String(id).trim() === "") {
    throw Object.assign(new Error(`a ${table} row needs its id before its content can be sealed or opened`), { code: "protected_conversations_context_unavailable" });
  }
  return `${table}:${String(id)}:${spec(table).field}`;
}

// ─── Sealing ─────────────────────────────────────────────────────────────────

export function sealMessage({ table, id, text, env = process.env }) {
  const value = text === null || text === undefined ? "" : String(text);
  if (value === "" || isContentMarker(value)) return null;
  return encryptField({ purpose: spec(table).purpose, context: contextFor(table, id), plaintext: value, env });
}

export function openMessage({ table, id, sealed, env = process.env }) {
  if (sealed === null || sealed === undefined || sealed === "") return null;
  return decryptField({ purpose: spec(table).purpose, context: contextFor(table, id), ciphertext: sealed, env });
}

/**
 * The columns to write for a body in the current mode.
 * `off`   → { content: text }
 * `dual`  → { content: text, content_enc: <envelope> }
 * `sealed`→ { content: <empty or marker>, content_enc: <envelope> }
 * A marker (`[attachment]`) or an empty text is stored readable in every mode.
 */
export function messageColumns({ table, id, text, mode = protectedConversationsMode(), env = process.env }) {
  const s = spec(table);
  const value = text === null || text === undefined ? "" : String(text);
  const plain = value === "" ? s.empty : value;
  if (mode === "off") return { [s.plain]: plain };
  const sealed = sealMessage({ table, id, text: value, env });
  if (sealed === null) return { [s.plain]: plain, [s.sealed]: null };
  return mode === "dual" ? { [s.plain]: plain, [s.sealed]: sealed } : { [s.plain]: s.empty, [s.sealed]: sealed };
}

/** The `p_content` / `p_content_enc` pair for the owned-mutation RPCs (or `p_body` / `p_body_enc`). */
export function mutationArguments({ table, id, text, mode = protectedConversationsMode(), env = process.env }) {
  const s = spec(table);
  const cols = messageColumns({ table, id, text, mode, env });
  const plainName = `p_${s.field}`;
  return { [plainName]: cols[s.plain] ?? "", [`${plainName}_enc`]: cols[s.sealed] ?? null };
}

/** The thread preview for a message: the first 280 characters, or the media marker. */
export function previewOf({ text, hasMedia = false, limit = 280 }) {
  const value = String(text ?? "").trim();
  if (hasMedia || value === "" || isContentMarker(value)) return "[media]";
  return value.slice(0, limit);
}

// ─── Opening ─────────────────────────────────────────────────────────────────

/**
 * Open one row read from a conversation table. Returns a NEW object in which
 * the plaintext column carries the message and the sealed column is gone, so
 * nothing downstream can leak an envelope. A row without a sealed value is
 * returned as read (legacy or unconverted). Failure to open is an error.
 */
export function openMessageRow({ table, row, env = process.env }) {
  if (!row || typeof row !== "object") return row;
  const s = spec(table);
  if (!(s.sealed in row)) return row;
  const { [s.sealed]: sealed, ...rest } = row;
  if (sealed === null || sealed === undefined || sealed === "") return rest;
  rest[s.plain] = openMessage({ table, id: row.id, sealed, env });
  return rest;
}

export function openMessageRows({ table, rows, env = process.env }) {
  if (!Array.isArray(rows)) return rows;
  return rows.map((row) => openMessageRow({ table, row, env }));
}

/**
 * The privileged read: moderation, appeals and safety reviewers open a body
 * without being a participant. Same codec, plus an audit line naming the
 * subject and the reason — never the content.
 */
export function revealForModeration({ table, row, reason, env = process.env }) {
  const opened = openMessageRow({ table, row, env });
  if (row && typeof row === "object" && spec(table).sealed in row && row[spec(table).sealed]) {
    logger.info({ table, subjectId: row.id == null ? null : String(row.id), reason: String(reason || "moderation"), context: "protectedConversations.reveal" }, "Sealed message opened for review");
  }
  return opened;
}

// ─── Thread previews ─────────────────────────────────────────────────────────

/** The `dm_threads` columns for a preview in the current mode. */
export function threadPreviewColumns({ threadId, text, mode = protectedConversationsMode(), env = process.env }) {
  return messageColumns({ table: "dm_threads", id: threadId, text, mode, env });
}

export function openThreadRow({ row, env = process.env }) {
  return openMessageRow({ table: "dm_threads", row, env });
}

export function openThreadRows({ rows, env = process.env }) {
  return openMessageRows({ table: "dm_threads", rows, env });
}

// ─── Activity previews ───────────────────────────────────────────────────────
// The payload is JSON, so the sealed copy rides beside the readable one as
// `messagePreviewEnc` — the same shape as a column pair: `dual` keeps both,
// `sealed` keeps only the envelope. An activity row's id is a sequence the
// application never sees before the insert, so the envelope is bound to the
// recipient and the object the event is about instead.

function activityContext({ recipientSubAccId, objectType, objectId }) {
  for (const [name, value] of Object.entries({ recipientSubAccId, objectType, objectId })) {
    if (value === null || value === undefined || String(value).trim() === "") {
      throw Object.assign(new Error(`an activity preview needs ${name} to be bound`), { code: "protected_conversations_context_unavailable" });
    }
  }
  return `verse_activity_events:${String(recipientSubAccId)}:${String(objectType)}:${String(objectId)}:messagePreview`;
}

export function sealActivityPreview({ recipientSubAccId, objectType, objectId, text, env = process.env }) {
  const value = String(text ?? "");
  if (value === "" || isContentMarker(value)) return null;
  return encryptField({ purpose: "activity_preview", context: activityContext({ recipientSubAccId, objectType, objectId }), plaintext: value, env });
}

/** The payload fields for a preview in the current mode: spread into `payload`. */
export function activityPreviewFields({ recipientSubAccId, objectType, objectId, text, mode = protectedConversationsMode(), env = process.env }) {
  const value = String(text ?? "");
  if (mode === "off") return { messagePreview: value };
  const sealed = sealActivityPreview({ recipientSubAccId, objectType, objectId, text: value, env });
  if (sealed === null) return { messagePreview: value };
  return mode === "dual" ? { messagePreview: value, messagePreviewEnc: sealed } : { messagePreview: null, messagePreviewEnc: sealed };
}

/** Open a `verse_activity_events` row: the readable preview is restored and the envelope removed. */
export function openActivityRow({ row, env = process.env }) {
  if (!row || typeof row !== "object") return row;
  const payload = row.payload;
  if (!payload || typeof payload !== "object" || !("messagePreviewEnc" in payload)) return row;
  const { messagePreviewEnc, ...rest } = payload;
  if (messagePreviewEnc === null || messagePreviewEnc === undefined || messagePreviewEnc === "") return { ...row, payload: rest };
  rest.messagePreview = decryptField({
    purpose: "activity_preview",
    context: activityContext({ recipientSubAccId: row.recipient_sub_acc_id, objectType: row.object_type, objectId: row.object_id }),
    ciphertext: messagePreviewEnc,
    env,
  });
  return { ...row, payload: rest };
}

export function openActivityRows({ rows, env = process.env }) {
  if (!Array.isArray(rows)) return rows;
  return rows.map((row) => openActivityRow({ row, env }));
}

// ─── Inventory ───────────────────────────────────────────────────────────────

/** Which purpose an envelope claims, for audits and backfills. */
export function envelopePurpose(value) {
  return parseEnvelope(value)?.purpose ?? null;
}

export { isEnvelope, ProtectedDataError };
