// PLATFORM-SWEEP release 2.2, CS6-ROOM-RETRY (contract cs6-room-retry; migration 22): the opt-in reliable
// native room send. POST /verses/chat/send with an Idempotency-Key gets the receipt pattern Main messages,
// posts and comments use (roraArch/reliability/operationIdentity.js), on its own receipt table, because room
// message ids are uuid. The database writes the receipt in the message's own transaction and enforces one
// replacement per failed original (migration 22's triggers); this module only fingerprints, reads, maps and
// cancels. Without the header nothing here runs and the send is exactly today's.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { supabase } from "../../shared/db.js";
import { verifierDigest, parseVerifier, constantTimeEqual } from "../../shared/protectedData.js";

export const ROOM_OPERATION_KIND = "verse_chat_message";
export const ROOM_OPERATION_CONTRACT = "cs6-room-retry-2026-11-01.4";
export const ROOM_OPERATION_RETENTION_MS = 30 * 24 * 3600_000;
// The held-text namespace of a keyed room send (heldTextService.heldOperation's route branch).
export const ROOM_OPERATION_HELD_SCOPE = "route:verse_chat POST /chat/send";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail = (status, code, extra = {}) => Object.assign(new Error(code), { status, code, ...extra });

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((k) => [k, canonical(value[k])]));
  return value;
}

/** The keyed fingerprint of one room send: its body fields and each file's exact bytes. null without the header. */
export async function requestRoomOperation(req, userId) {
  const key = req.get?.("Idempotency-Key") || req.headers?.["idempotency-key"];
  const replaces = req.body?.replacesMessageId;
  if (!key) {
    if (replaces != null && String(replaces).trim() !== "") throw fail(400, "replacement_requires_operation");
    return null;
  }
  if (!UUID.test(String(key)) || !Number.isSafeInteger(Number(userId)) || Number(userId) <= 0) throw fail(400, "invalid_operation_identity");
  if (replaces != null && String(replaces).trim() !== "" && !UUID.test(String(replaces))) throw fail(400, "invalid_operation_identity");
  const files = [];
  for (const file of req.files || []) {
    const bytes = file.buffer || (file.path && await readFile(file.path));
    if (!bytes) throw fail(400, "attachment_unavailable");
    files.push({ name: file.originalname, type: file.mimetype, size: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") });
  }
  const id = String(key).toLowerCase();
  const secret = JSON.stringify(canonical({ kind: ROOM_OPERATION_KIND, body: req.body ?? null, files }));
  const context = `${Number(userId)}:${ROOM_OPERATION_KIND}:${id}`;
  return {
    id, userId: Number(userId), kind: ROOM_OPERATION_KIND, secret, context,
    requestHash: verifierDigest({ purpose: "client-operation", context, secret }),
    replacesMessageId: replaces ? String(replaces).toLowerCase() : null,
  };
}

/** Columns the room writers add for a keyed send (none without an operation). */
export function roomOperationColumns(operation) {
  return operation ? {
    client_operation_id: operation.id,
    client_request_hash: operation.requestHash,
    replaces_message_id: operation.replacesMessageId,
  } : {};
}

/** The caller's receipt row, or null. Throws when it cannot be read (never "absent" on an error). */
export async function readRoomReceipt({ userId, id }, { db = supabase } = {}) {
  const { data, error } = await db.from("verse_chat_operation_receipts")
    .select("operation_id, request_hash, message_id, replaces_message_id, created_at")
    .eq("user_id", Number(userId)).eq("operation_id", String(id).toLowerCase()).maybeSingle();
  if (error) throw fail(503, "operation_status_unavailable", { cause: error });
  return data || null;
}

/** The receipt checked against this request: 409 on a different request, 410 once expired. null when none. */
export async function roomOperationReceipt(operation, { db = supabase, now = Date.now() } = {}) {
  if (!operation) return null;
  const receipt = await readRoomReceipt(operation, { db });
  if (!receipt) return null;
  const kid = parseVerifier(receipt.request_hash)?.kid;
  const expected = kid ? verifierDigest({ purpose: "client-operation", context: operation.context, secret: operation.secret, kid }) : operation.requestHash;
  if (!constantTimeEqual(receipt.request_hash, expected)) throw fail(409, "idempotency_conflict");
  if (Date.parse(receipt.created_at) + ROOM_OPERATION_RETENTION_MS <= now) throw fail(410, "operation_expired");
  return receipt;
}

export async function readRoomTombstone({ userId, id }, { db = supabase } = {}) {
  const { data, error } = await db.from("verse_chat_operation_tombstones").select("cancelled_at, reason")
    .eq("user_id", Number(userId)).eq("operation_id", String(id).toLowerCase()).maybeSingle();
  if (error) throw fail(503, "operation_status_unavailable", { cause: error });
  return data || null;
}

/** cancel_verse_chat_operation_v1: { state: 'committed', messageId } or { state: 'cancelled', cancelledAt }. */
export async function cancelRoomOperation({ userId, id, reason = "client_cancelled" }, { db = supabase } = {}) {
  const { data, error } = await db.rpc("cancel_verse_chat_operation_v1", { p_user: Number(userId), p_operation: String(id).toLowerCase(), p_reason: reason });
  if (error) throw fail(503, "operation_status_unavailable", { cause: error });
  const row = Array.isArray(data) ? data[0] : data;
  if (row?.state === "committed") return { state: "committed", messageId: row.message_id };
  if (row?.state === "cancelled") return { state: "cancelled", cancelledAt: row.cancelled_at ? new Date(row.cancelled_at).toISOString() : null };
  throw fail(503, "operation_status_unavailable");
}

// migration 22's refusals (SQLSTATE RMS10/RMS11/RMS12) and the reliable layer's codes, as the client sees them.
const REFUSALS = Object.freeze({
  operation_cancelled: [409, "This send was cancelled. Nothing was sent."],
  replacement_original_unavailable: [404, "The message to replace no longer exists."],
  replacement_original_not_owned: [403, "Only the sender can retry this message."],
  replacement_target_mismatch: [409, "A retry goes to the same room and channel as the original."],
  replacement_original_not_failed: [409, "Only a message that couldn't be sent can be retried."],
  replacement_original_removed: [409, "This message was removed and can't be retried."],
  replacement_exists: [409, "This message was already retried."],
  replacement_requires_operation: [400, "A retry needs its own send identity."],
  invalid_operation_identity: [400, "This send cannot be retried."],
  attachment_unavailable: [400, "This send cannot be retried."],
  idempotency_conflict: [409, "This retry differs from the original submission. Recover the original before sending again."],
  operation_expired: [410, "This submission cannot be retried."],
  operation_committed_unavailable: [410, "This submission cannot be retried."],
});

/** The definite answer for a known refusal, or null (then it is not one of ours). */
export function roomOperationError(error) {
  const code = String(error?.code || "");
  const message = String(error?.message || "");
  const name = code === "RMS10" || code === "RMS11" || code === "RMS12" ? message : code;
  if (code === "RMS11" && message === "operation_decided") return { status: 409, body: { code: "operation_decided", message: "This send was already decided. Nothing new was sent." } };
  if (code === "RMS12" && name !== "replacement_requires_operation") return { status: 400, body: { code: "invalid_operation_identity", message: REFUSALS.invalid_operation_identity[1] } };
  const known = REFUSALS[name];
  if (!known) return null;
  return { status: known[0], body: { code: name, message: known[1], ...(name === "operation_committed_unavailable" ? { committed: true } : {}) } };
}

/** True when an insert failed because this exact operation already has its receipt (replay it). */
export function isReceiptReplayConflict(error) {
  return String(error?.code || "") === "23505" && /verse_chat_operation_receipts_pkey/.test(`${error?.message || ""} ${error?.details || ""} ${error?.constraint || ""}`);
}
/** True when the database's last-resort unique key on replaces_message_id refused a second replacement. */
export function isReplacementKeyConflict(error) {
  return String(error?.code || "") === "23505" && /verse_chat_operation_receipts_replaces_key/.test(`${error?.message || ""} ${error?.details || ""} ${error?.constraint || ""}`);
}

export function roomOperationStamp(operation, receipt, { replayed }) {
  return { kind: ROOM_OPERATION_KIND, id: operation.id, replayed: Boolean(replayed), replacesMessageId: receipt?.replaces_message_id ?? operation.replacesMessageId ?? null };
}

export function isRoomOperationId(value) { return UUID.test(String(value || "")); }
