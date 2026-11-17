import { moderateVerseDm } from '../../moderationArch/moderationHooks.js';
import { randomUUID } from 'node:crypto';
import { supabaseAdmin } from '../../shared/supabaseAdmin.js';
import { logger } from '../../shared/logger.js';
import { assertMediaAdmissionReady, buildMediaAdmission, admissionObjectFromUpload } from '../../shared/mediaAdmission.js';
import { stageMediaUpload } from '../../shared/stagedMediaUpload.js';
import { fetchVerifiedProviderGif } from '../../shared/externalMediaImport.js';
import { mediaError, sendMediaError, toTypedMediaError } from '../../shared/mediaErrors.js';
import { roraApiUrl } from '../../mediaArch/mediaReference.js';
import { messageColumns } from '../contracts/protectedConversations.js';
import { createLookIntoOperation, checkLookIntoOperationReceipt, stagedLookIntoMessageBodySchema } from '../reliability/lookIntoOperationIdentity.js';
import { authorizeLookIntoMessageTarget, lookIntoAccessError } from './lookIntoMessageAccess.js';
import { lookIntoStageBinding, readLookIntoStage, inspectLookIntoStage } from './lookIntoMessageAttachments.js';
import { parseAndValidateGif } from './gifProxyService.js';
import { requestMediaWorkerDispatch } from '../../shared/mediaWorkerDispatch.js';
import { noteMediaAdmissionPending, wakeMediaReleaseDrainer } from './mediaReleaseDrainer.js';

const TABLE = 'verse_dm_operation_receipts';
const RECEIPT_COLUMNS = 'user_id,operation_id,request_hash,verse_key,verse_id,thread_id,sender_subaccount_id,result_id,created_at,expired_at';
const BUCKET = process.env.SUPABASE_MEDIA_BUCKET || 'rora-media';
const fail = (status, code) => lookIntoAccessError(status, code);
const unavailable = () => fail(503, 'operation_receipt_unavailable');
const expectation = row => Object.fromEntries(['id','request_key','object_id','bucket','object_key','owner_user_id','authority','intended_audience','intended_use','sha256','size_bytes','mime_type'].map(key => [key, row[key]]));

async function receipt(operation, db) {
  const { data, error } = await db.from(TABLE).select(RECEIPT_COLUMNS)
    .eq('user_id', operation.userId).eq('operation_id', operation.id).maybeSingle();
  if (error) throw unavailable(); // missing schema is never an absent receipt
  return data;
}

export function createStagedLookIntoMessageService({ db = supabaseAdmin, authorize = authorizeLookIntoMessageTarget,
  readStage = readLookIntoStage, ready = assertMediaAdmissionReady, fetchGif = fetchVerifiedProviderGif,
  stageGif = stageMediaUpload, dispatch = requestMediaWorkerDispatch, pending = noteMediaAdmissionPending, wake = wakeMediaReleaseDrainer, moderate = moderateVerseDm } = {}) {
  async function operationFor(req) {
    const parsed = stagedLookIntoMessageBodySchema.safeParse(req.body);
    if (!parsed.success) throw fail(400, 'invalid_staged_message');
    const userId = Number(req.user?.id), body = parsed.data;
    const target = await authorize({ userId, verseKey: body.verseKey, verseId: body.verseId, threadId: body.threadId });
    return createLookIntoOperation({ userId, operationId: req.params.operationId, target, body });
  }
  async function outcome(operation, row) {
    const result = checkLookIntoOperationReceipt(operation, row);
    if (!result) return null;
    // No content, attachment URL, provider URL or moderation decision in a
    // receipt. The normal authorized thread read supplies the current view.
    return { ...result, operationId: operation.id, refreshThread: true };
  }
  async function status(req, res) {
    res.set('Cache-Control', 'no-store');
    try {
      const operation = await operationFor(req), result = await outcome(operation, await receipt(operation, db));
      return res.json(result || { state: 'absent', operationId: operation.id, reconciliationRequired: true });
    } catch (error) { return failure(res, error, false); }
  }
  async function send(req, res) {
    res.set('Cache-Control', 'no-store');
    let dispatched = false;
    try {
      const operation = await operationFor(req);
      const previous = await outcome(operation, await receipt(operation, db));
      if (previous) return res.json({ success: true, operation: previous, replayed: true });
      const mode = await ready({ surface: 'look_into' });
      const objects = [], attachments = [], stages = [];
      const append = (row, name, mediaClass, extra = {}) => {
        const uploaded = { bucket: row.bucket, objectKey: row.object_key, mediaId: row.object_id, sha256: row.sha256,
          mime: row.mime_type, bytes: Number(row.size_bytes), mediaClass };
        objects.push(admissionObjectFromUpload(uploaded)); stages.push(expectation(row));
        attachments.push({ type: row.mime_type.startsWith('image/') ? 'image' : row.mime_type.startsWith('video/') ? 'video' : 'file',
          url: roraApiUrl(`/media/owned/${row.object_id}`) || `/media/owned/${row.object_id}`,
          name, size: uploaded.bytes, mime: row.mime_type, ...(mediaClass === 'animated_image' ? { animated: true } : {}), ...extra });
      };
      for (const item of operation.body.stagedAttachments) {
        const target = lookIntoStageBinding({ ...operation.target, userId: operation.userId }, operation.id, item.slot);
        const row = await readStage(target);
        if (inspectLookIntoStage(row, target, item.source) !== 'stored') throw mediaError('media_upload_transient', { reason: 'attachment_status_required' });
        append(row, item.source.name, row.intended_use.split(':').at(-1));
      }
      if (operation.body.gif) {
        const { gif, error } = parseAndValidateGif(operation.body.gif);
        if (error) throw fail(400, error.code);
        const target = lookIntoStageBinding({ ...operation.target, userId: operation.userId }, operation.id, 0);
        // Provider imports retain the existing independent 12 MiB limit. A
        // committed receipt has already returned above, before any fetch.
        const file = await fetchGif({ url: gif.url, provider: gif.provider, providerId: gif.providerId });
        const uploaded = await stageGif({ file, bucket: BUCKET, folder: target.folder, ownerId: operation.userId, requestKey: 'gif' });
        const { data, error: readError } = await db.from('media_upload_stages').select('*')
          .eq('owner_user_id', operation.userId).eq('object_id', uploaded.mediaId).eq('intended_use', target.folder).maybeSingle();
        if (readError || !data || data.status !== 'stored' || !(Date.parse(data.expires_at) > Date.now())) throw mediaError('media_upload_transient');
        append(data, file.originalname, uploaded.mediaClass,
          { type: 'gif', provider: gif.provider, providerId: gif.providerId, width: gif.width ?? null, height: gif.height ?? null });
      }
      // Recheck after provider work. The RPC repeats the database authorities.
      const current = await authorize({ userId: operation.userId, ...operation.target });
      if (current.subaccountId !== operation.target.subaccountId || current.verseId !== operation.target.verseId) throw fail(403, 'operation_target_unavailable');
      const id = randomUUID(), first = stages[0], primary = attachments[0];
      const message = { id, ...messageColumns({ table: 'dm_messages', id, text: operation.body.text?.trim() || null }),
        attachments, media_url: primary.url, media_type: primary.type, media_storage_provider: 'supabase',
        media_storage_bucket: first.bucket, media_storage_object_key: first.object_key,
        reply_to_message_id: operation.body.replyToMessageId || null, media_admission: buildMediaAdmission({ objects, mode }) };
      dispatched = true;
      const { data, error } = await db.rpc('commit_staged_verse_dm_v1', { p_user: operation.userId, p_operation: operation.id,
        p_hash: operation.requestHash, p_target: operation.target, p_message: message, p_stages: stages });
      if (error) throw error;
      const result = await outcome(operation, data);
      if (!result) throw unavailable();
      if (result.resultId === id) {
        void moderate({ ...message, thread_id: operation.target.threadId, sender_subaccount_id: operation.target.subaccountId,
          content: operation.body.text?.trim() || null }, operation.target.verseKey)
          .catch(() => logger.warn({ context: 'lookInto.staged.moderation' }, 'Message moderation deferred'));
      }
      // Database admission hooks enqueue moderation and hold all recipient
      // effects. These nudges carry no message and cannot change the receipt.
      for (const nudge of [dispatch, pending, wake]) {
        try { nudge(); } catch { logger.warn({ context: 'lookInto.staged.dispatch' }, 'Media delivery nudge unavailable'); }
      }
      return res.json({ success: true, operation: result, replayed: result.resultId !== id });
    } catch (error) { return failure(res, error, dispatched); }
  }
  return Object.freeze({ send, status });
}

function failure(res, error, dispatched) {
  if (res.headersSent || res.destroyed) return;
  // A database rejection is a rolled-back transaction; a transport loss is
  // uncertain. Neither permits a new operation id or legacy-route fallback.
  const known = { operation_target_unavailable: 403, blocked_user: 403, reply_target_unavailable: 403,
    media_upload_expired: 410, media_upload_key_conflict: 409, invalid_staged_message: 400, admission_not_enforced: 503 };
  if (error?.code === 'P0001' && known[error.message]) return res.status(known[error.message]).json({ code: error.message });
  if (Number.isInteger(error?.status) && ['operation_expired','idempotency_conflict','operation_receipt_unavailable','invalid_operation_identity','invalid_operation_target','invalid_staged_message'].includes(error.code)) {
    return res.status(error.status).json({ code: error.code });
  }
  if (!dispatched && error?.lookIntoAccess) return res.status(error.status).json({ code: error.code });
  if (!dispatched && sendMediaError(res, toTypedMediaError(error))) return;
  logger.warn({ context: 'lookInto.staged', code: error?.code }, 'Native staged operation unavailable');
  return sendMediaError(res, mediaError(dispatched ? 'outcome_unknown' : 'media_upload_transient'));
}
const service = createStagedLookIntoMessageService();
export const sendStagedLookIntoMessage = service.send;
export const getStagedLookIntoMessageStatus = service.status;
