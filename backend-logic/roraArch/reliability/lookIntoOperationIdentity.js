// Native-DM staged operation identity; the dedicated route requires the receipt RPC.
// A durable, atomic UUID receipt is a separate release dependency; this pure
// module cannot create a receipt, authorize a target, or prove a message sent.
import { z } from 'zod';
import { verifierDigest, parseVerifier, constantTimeEqual } from '../../shared/protectedData.js';
import { sendLookIntoMessageSchema } from '../schemas/sendLookIntoMessageSchema.js';
import { messageStagedAttachmentsSchema } from '../schemas/messageAttachmentSchema.js';

export const LOOK_INTO_OPERATION_KIND = 'verse_dm_message';
export const LOOK_INTO_OPERATION_RETENTION_MS = 30 * 24 * 3600_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const uuid = z.string().regex(UUID).transform(value => value.toLowerCase());
const verseId = z.union([z.number().int().positive().safe(), z.string().regex(/^[1-9][0-9]*$/)
  .transform(Number).pipe(z.number().int().positive().safe())]).optional().nullable();
export const stagedLookIntoMessageBodySchema = sendLookIntoMessageSchema.extend({
  verseKey: z.string().regex(/^[a-z][a-z0-9_]{0,49}$/),
  verseId,
  threadId: uuid,
  replyToMessageId: uuid.optional().nullable(),
  stagedAttachments: messageStagedAttachmentsSchema,
}).strict();

const fail = (status, code) => Object.assign(new Error(code), { status, code });
const positiveId = value => Number.isSafeInteger(value) && value > 0;
const canonical = value => Array.isArray(value) ? value.map(canonical)
  : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze); Object.freeze(value);
  }
  return value;
};

/** `target` must already come from current native authority, never a client DTO. */
export function createLookIntoOperation({ userId, operationId, target, body }, { env = process.env } = {}) {
  if (!positiveId(userId) || typeof operationId !== 'string' || !UUID.test(operationId)) throw fail(400, 'invalid_operation_identity');
  const parsed = stagedLookIntoMessageBodySchema.safeParse(body);
  if (!parsed.success) throw fail(400, 'invalid_staged_message');
  const request = parsed.data;
  if (!target || target.userId !== userId || !positiveId(target.subaccountId)
    || !(target.verseId === null || positiveId(target.verseId))
    || typeof target.threadId !== 'string' || !UUID.test(target.threadId)
    || target.threadId.toLowerCase() !== request.threadId || target.verseKey !== request.verseKey
    || (request.verseId != null && request.verseId !== target.verseId)
    || (request.verseKey === 'aesthetic_club' && (request.verseId == null || target.verseId === null))) {
    throw fail(400, 'invalid_operation_target');
  }
  const id = operationId.toLowerCase(), kind = LOOK_INTO_OPERATION_KIND;
  const exactTarget = Object.freeze({ verseKey: target.verseKey, verseId: target.verseId,
    threadId: target.threadId.toLowerCase(), subaccountId: target.subaccountId });
  const context = `${userId}:${kind}:${id}`;
  // Ordered attachments, original names/bytes, optional GIF, reply and exact
  // untrimmed text all bind. Plain draft text is not copied into a receipt.
  const secret = JSON.stringify(canonical({ kind, target: exactTarget, body: request }));
  const requestHash = verifierDigest({ purpose: 'client-operation', context, secret, env });
  const operation = { id, kind, userId, target: exactTarget, requestHash };
  // These remain available for old-key verification but cannot accidentally
  // enter a JSON receipt/log by serializing the operation object.
  Object.defineProperties(operation, { secret: { value: secret }, context: { value: context }, body: { value: freeze(request) } });
  return Object.freeze(operation);
}

/** Match an already-read receipt. Null is absence of evidence, never safe-send permission. */
export function checkLookIntoOperationReceipt(operation, receipt, { now = Date.now(), env = process.env } = {}) {
  if (receipt == null) return null;
  if (!operation || operation.kind !== LOOK_INTO_OPERATION_KIND || typeof operation.secret !== 'string') throw fail(400, 'invalid_operation_identity');
  if (Number(receipt.user_id) !== operation.userId || receipt.operation_id !== operation.id) throw fail(403, 'operation_target_unavailable');
  if (receipt.expired_at != null) throw fail(410, 'operation_expired');
  const verifier = parseVerifier(receipt.request_hash);
  if (!verifier || verifier.purpose !== 'client-operation' || !UUID.test(String(receipt.result_id))) throw fail(503, 'operation_receipt_unavailable');
  const expected = verifierDigest({ purpose: 'client-operation', context: operation.context, secret: operation.secret, kid: verifier.kid, env });
  if (!constantTimeEqual(receipt.request_hash, expected)
    || receipt.verse_key !== operation.target.verseKey || receipt.thread_id !== operation.target.threadId
    || Number(receipt.sender_subaccount_id) !== operation.target.subaccountId
    || (receipt.verse_id == null ? null : Number(receipt.verse_id)) !== operation.target.verseId) {
    throw fail(409, 'idempotency_conflict');
  }
  const created = Date.parse(receipt.created_at);
  if (!Number.isFinite(created) || !Number.isFinite(now) || created > now) throw fail(503, 'operation_receipt_unavailable');
  if (created + LOOK_INTO_OPERATION_RETENTION_MS <= now) throw fail(410, 'operation_expired');
  // This does not fetch the result or grant content visibility. A deleted or
  // unavailable result remains committed and must not be re-created.
  return { state: 'committed', resultId: String(receipt.result_id).toLowerCase(), createdAt: receipt.created_at };
}
