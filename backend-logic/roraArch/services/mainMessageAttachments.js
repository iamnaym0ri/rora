import { createHash } from 'node:crypto';
import { supabaseAdmin } from '../../shared/supabaseAdmin.js';
import { stageMessageAttachmentUpload } from '../../shared/stagedMediaUpload.js';
import { assertMediaAdmissionReady, admissionObjectFromUpload } from '../../shared/mediaAdmission.js';
import { mediaEntry, normalizeMime, storedMimeMatches } from '../../shared/mediaClasses.js';
import { MESSAGE_ATTACHMENT_MAX_BYTES } from '../../shared/uploadByteLimits.js';
import { mediaError, sendMediaError, toTypedMediaError } from '../../shared/mediaErrors.js';
import { roraApiUrl } from '../../mediaArch/mediaReference.js';
import { logger } from '../../shared/logger.js';
import * as messagingModel from '../models/messagingModel.js';
import { isBlocked } from '../models/blockModel.js';
import { operationReceipt, operationTombstoned, operationError } from '../reliability/operationIdentity.js';
import { MESSAGE_ATTACHMENT_SLOT, messageAttachmentSourceSchema, messageStagedAttachmentsSchema } from '../schemas/messageAttachmentSchema.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const BUCKET = process.env.SUPABASE_MEDIA_BUCKET || 'rora-media';
const COLUMNS = 'id,request_key,object_id,bucket,object_key,owner_user_id,authority,intended_audience,intended_use,sha256,size_bytes,mime_type,status,expires_at';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const failure = (status, code) => Object.assign(new Error(code), { status, code, attachmentBoundary: true });

function binding(userId, threadId, operationId, slot) {
  const actor = Number(userId), thread = String(threadId ?? '').toLowerCase(), id = String(operationId ?? '').toLowerCase();
  if (!Number.isSafeInteger(actor) || actor <= 0) throw failure(401, 'unauthenticated');
  if (!(UUID.test(thread) || /^[1-9][0-9]{0,15}$/.test(thread)) || !UUID.test(id)
    || !MESSAGE_ATTACHMENT_SLOT.test(String(slot))) throw failure(400, 'invalid_attachment_identity');
  const folder = `main/messages/${thread}/${actor}/staged-v1/${id}`;
  const attempt = `slot:${slot}`;
  return { userId: actor, threadId: thread, id, kind: 'main_message', slot: Number(slot), folder, attempt,
    key: sha(JSON.stringify([actor, 'owned', folder, attempt])) };
}

function sourceIdentity(value) {
  let source = value;
  if (typeof source === 'string' && source.length <= 4096) {
    try { source = JSON.parse(source); } catch { throw failure(400, 'invalid_attachment_source'); }
  }
  const parsed = messageAttachmentSourceSchema.safeParse(source);
  if (!parsed.success) throw failure(400, 'invalid_attachment_source');
  return parsed.data;
}

const intentPrefix = source => `main-attachment-v1:${sha(JSON.stringify([source.name, source.type, source.size, source.sha256]))}:`;

async function activeAccount(userId, db = supabaseAdmin) {
  const { data, error } = await db.rpc('account_is_hidden', { p_user_id: userId });
  if (error || data !== false) throw failure(403, 'media_owner_unavailable');
}

async function authorize(req) {
  const target = binding(req.user?.id, req.params.threadId, req.params.operationId, req.params.slot);
  await activeAccount(target.userId);
  const membership = await messagingModel.getThreadForUser(target.userId, target.threadId, { limit: 1 });
  if (!membership) throw failure(403, 'attachment_target_unavailable');
  if (membership.thread?.kind === 'dm') {
    const peer = (membership.thread.participants || []).find(person => Number(person.userId) !== target.userId);
    if (!peer?.userId) throw failure(403, 'attachment_target_unavailable');
    if (await isBlocked(target.userId, Number(peer.userId))) throw failure(403, 'blocked_user');
  }
  // A missing receipt is not permission to clear an uncertain send. Existing
  // action status/cancel remains the authority for message outcomes.
  if (await operationReceipt(target)) throw Object.assign(failure(409, 'operation_already_committed'), { committed: true });
  if (await operationTombstoned(target)) throw mediaError('operation_cancelled');
  return target;
}

function respondFailure(res, error) {
  if (res.headersSent || res.destroyed) return;
  if (sendMediaError(res, toTypedMediaError(error))) return;
  const operation = operationError(error);
  if (operation) return res.status(operation.status).json(operation.body);
  if (error?.attachmentBoundary) return res.status(error.status).json({ code: error.code, ...(error.committed ? { committed: true } : {}) });
  logger.warn({ context: 'mainMessageAttachments', code: error?.code }, 'Attachment request unavailable');
  return sendMediaError(res, mediaError('media_upload_transient'));
}

// Reject unauthorized destinations before buffering multipart bytes. The
// handler repeats authority after parsing, which may have taken minutes.
export async function authorizeMainMessageUpload(req, res, next) {
  try { await authorize(req); return next(); } catch (error) { return respondFailure(res, error); }
}

async function readStages(targets, db = supabaseAdmin) {
  const { data, error } = await db.from('media_upload_stages').select(COLUMNS)
    .eq('owner_user_id', targets[0].userId).in('request_key', targets.map(target => target.key));
  if (error || !Array.isArray(data)) throw mediaError('media_upload_transient');
  return data;
}

function inspectStage(row, target, source) {
  if (!row) return 'absent';
  const prefix = intentPrefix(source), mediaClass = row.intended_use?.slice(prefix.length);
  const entry = mediaEntry(row.mime_type);
  const allowedClass = entry && (mediaClass === entry.class || (entry.mayAnimate && mediaClass === 'animated_image'));
  if (row.request_key !== target.key || Number(row.owner_user_id) !== target.userId || row.bucket !== BUCKET
    || row.authority !== 'owned' || row.intended_audience !== 'owner' || !row.intended_use?.startsWith(prefix)
    || !row.object_key?.startsWith(`${target.folder}/`) || !UUID.test(String(row.object_id))
    || !/^[a-f0-9]{64}$/.test(row.sha256) || !storedMimeMatches(row.mime_type, source.type, mediaClass) || !allowedClass
    || !Number.isSafeInteger(Number(row.size_bytes)) || Number(row.size_bytes) <= 0 || Number(row.size_bytes) > MESSAGE_ATTACHMENT_MAX_BYTES) {
    throw mediaError('media_upload_key_conflict');
  }
  if (['cleanup', 'cleaned'].includes(row.status) || (row.status !== 'published' && !(Date.parse(row.expires_at) > Date.now()))) {
    throw mediaError('media_upload_expired');
  }
  if (!['reserved', 'stored', 'published'].includes(row.status)) throw mediaError('media_upload_transient');
  return row.status;
}

export async function stageMainMessageAttachment(req, res) {
  try {
    const target = await authorize(req), source = sourceIdentity(req.body?.source), file = req.file;
    if (!Buffer.isBuffer(file?.buffer) || file.buffer.length !== source.size || sha(file.buffer) !== source.sha256
      || normalizeMime(file.mimetype) !== source.type) throw mediaError('invalid_media_bytes');
    await assertMediaAdmissionReady({ surface: 'main_dm' });
    // Explicit UTF-8 form metadata is the display filename. Multipart's legacy
    // filename encoding is not authoritative, and no name becomes an object key.
    file.originalname = source.name;
    await stageMessageAttachmentUpload({ file, surface: 'chat', bucket: BUCKET, ownerId: target.userId,
      folder: target.folder, requestKey: target.attempt, intendedUse: ({ mediaClass }) => `${intentPrefix(source)}${mediaClass}` });
    // A lost response is recoverable by the same safe status read below.
    const [row] = await readStages([target]);
    const state = inspectStage(row, target, source);
    if (state !== 'stored') throw mediaError('media_upload_transient', { reason: 'attachment_status_required' });
    return res.status(201).json({ state, attachment: { slot: target.slot, source }, expiresAt: row.expires_at });
  } catch (error) { return respondFailure(res, error); }
}

// POST carries a private filename in JSON instead of URL/query logs. It only
// reads; it never finishes a stage, commits a message or repeats an upload.
export async function getMainMessageAttachmentStatus(req, res) {
  res.set('Cache-Control', 'no-store');
  try {
    const target = await authorize(req), source = sourceIdentity(req.body?.source);
    const [row] = await readStages([target]);
    const state = inspectStage(row, target, source);
    return res.json({ state, ...(state === 'stored' ? { attachment: { slot: target.slot, source }, expiresAt: row.expires_at } : {}),
      ...(state === 'published' ? { reconciliationRequired: true } : {}) });
  } catch (error) { return respondFailure(res, error); }
}

// Called only AFTER sendMessage has checked its canonical operation receipt,
// current thread authority and cancellation. No client URL/storage descriptor
// is accepted. Every object is checked before the one existing insert.
export async function resolveMainMessageAttachments({ userId, threadId, operation, attachments }, db = supabaseAdmin) {
  const parsed = messageStagedAttachmentsSchema.safeParse(attachments);
  if (!operation || operation.kind !== 'main_message' || operation.userId !== Number(userId) || !parsed.success) {
    throw failure(400, 'attachment_unavailable');
  }
  await activeAccount(Number(userId), db);
  const targets = parsed.data.map(item => binding(userId, threadId, operation.id, item.slot));
  const rows = await readStages(targets, db);
  const objects = [], projected = [];
  for (const [index, item] of parsed.data.entries()) {
    const target = targets[index], row = rows.find(value => value.request_key === target.key);
    const state = inspectStage(row, target, item.source);
    if (state !== 'stored') throw mediaError('media_upload_transient', { reason: 'attachment_status_required' });
    const uploaded = { bucket: row.bucket, objectKey: row.object_key, mediaId: row.object_id, sha256: row.sha256,
      mime: row.mime_type, bytes: Number(row.size_bytes), mediaClass: row.intended_use.slice(intentPrefix(item.source).length) };
    objects.push(admissionObjectFromUpload(uploaded));
    // Release 2.2.19i: an animated upload may be stored as animated WebP; `animated` keeps it known as one.
    projected.push({ name: item.source.name, type: uploaded.mime, size: uploaded.bytes,
      ...(uploaded.mediaClass === 'animated_image' ? { animated: true } : {}),
      url: roraApiUrl(`/media/owned/${uploaded.mediaId}`) || `/media/owned/${uploaded.mediaId}`,
      storageProvider: 'supabase', storageBucket: uploaded.bucket, storageObjectKey: uploaded.objectKey });
  }
  return { attachments: projected, objects };
}
