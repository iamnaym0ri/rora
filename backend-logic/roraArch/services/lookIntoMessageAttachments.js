// Batch 4: native Verse DM file stages only. A stage is not a message receipt;
// the legacy non-idempotent send route must never receive these descriptors.
import { createHash } from 'node:crypto';
import { supabaseAdmin } from '../../shared/supabaseAdmin.js';
import { stageMessageAttachmentUpload } from '../../shared/stagedMediaUpload.js';
import { assertMediaAdmissionReady } from '../../shared/mediaAdmission.js';
import { mediaEntry, normalizeMime, storedMimeMatches } from '../../shared/mediaClasses.js';
import { MESSAGE_ATTACHMENT_MAX_BYTES } from '../../shared/uploadByteLimits.js';
import { mediaError, sendMediaError, toTypedMediaError } from '../../shared/mediaErrors.js';
import { logger } from '../../shared/logger.js';
import { MESSAGE_ATTACHMENT_SLOT, messageAttachmentSourceSchema } from '../schemas/messageAttachmentSchema.js';
import { authorizeLookIntoMessageTarget, lookIntoAccessError } from './lookIntoMessageAccess.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const BUCKET = process.env.SUPABASE_MEDIA_BUCKET || 'rora-media';
const COLUMNS = 'id,request_key,object_id,bucket,object_key,owner_user_id,authority,intended_audience,intended_use,sha256,size_bytes,mime_type,status,expires_at';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const intentPrefix = source => `look-into-attachment-v1:${sha(JSON.stringify([source.name, source.type, source.size, source.sha256]))}:`;

function sourceIdentity(value) {
  let source = value;
  if (typeof source === 'string' && source.length <= 4096) {
    try { source = JSON.parse(source); } catch { throw lookIntoAccessError(400, 'invalid_attachment_source'); }
  }
  const parsed = messageAttachmentSourceSchema.safeParse(source);
  if (!parsed.success) throw lookIntoAccessError(400, 'invalid_attachment_source');
  return parsed.data;
}

async function authorize(req) {
  const { verseKey, threadId, uploadId, slot } = req.params;
  const rawVerse = req.query?.verseId;
  const verseId = rawVerse == null ? null : Number(rawVerse);
  if (!/^[a-z][a-z0-9_]{0,49}$/.test(String(verseKey)) || !UUID.test(String(threadId)) || !UUID.test(String(uploadId))
    || !MESSAGE_ATTACHMENT_SLOT.test(String(slot)) || (rawVerse != null && (typeof rawVerse !== 'string'
      || !/^[1-9][0-9]*$/.test(rawVerse) || !Number.isSafeInteger(verseId)))) {
    throw lookIntoAccessError(400, 'invalid_attachment_identity');
  }
  const target = await authorizeLookIntoMessageTarget({ userId: req.user?.id, verseKey, verseId, threadId: threadId.toLowerCase() });
  return lookIntoStageBinding(target, uploadId.toLowerCase(), Number(slot));
}

export function lookIntoStageBinding(target, id, slot) {
  const folder = `verse-dm/${target.verseKey}/${target.verseId ?? 'predefined'}/${target.threadId}/${target.subaccountId}/${target.userId}/staged-v1/${id}`;
  const attempt = `slot:${slot}`;
  return { ...target, uploadId: id, slot: Number(slot), folder, attempt,
    key: sha(JSON.stringify([target.userId, 'owned', folder, attempt])) };
}

function respondFailure(res, error) {
  if (res.headersSent || res.destroyed) return;
  if (sendMediaError(res, toTypedMediaError(error))) return;
  if (error?.lookIntoAccess) return res.status(error.status).json({ code: error.code, error: error.message });
  logger.warn({ context: 'lookIntoMessageAttachments', code: error?.code }, 'Native attachment request unavailable');
  return sendMediaError(res, mediaError('media_upload_transient'));
}

export async function readLookIntoStage(target) {
  const { data, error } = await supabaseAdmin.from('media_upload_stages').select(COLUMNS)
    .eq('owner_user_id', target.userId).eq('request_key', target.key).maybeSingle();
  if (error) throw mediaError('media_upload_transient');
  return data;
}

export function inspectLookIntoStage(row, target, source) {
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

export async function authorizeLookIntoMessageUpload(req, res, next) {
  try { await authorize(req); return next(); } catch (error) { return respondFailure(res, error); }
}

export async function stageLookIntoMessageAttachment(req, res) {
  try {
    const target = await authorize(req), source = sourceIdentity(req.body?.source), file = req.file;
    if (!Buffer.isBuffer(file?.buffer) || file.buffer.length !== source.size || sha(file.buffer) !== source.sha256
      || normalizeMime(file.mimetype) !== source.type) throw mediaError('invalid_media_bytes');
    await assertMediaAdmissionReady({ surface: 'look_into' });
    file.originalname = source.name;
    await stageMessageAttachmentUpload({ file, surface: 'chat', bucket: BUCKET, ownerId: target.userId,
      folder: target.folder, requestKey: target.attempt, intendedUse: ({ mediaClass }) => `${intentPrefix(source)}${mediaClass}` });
    const row = await readLookIntoStage(target), state = inspectLookIntoStage(row, target, source);
    if (state !== 'stored') throw mediaError('media_upload_transient', { reason: 'attachment_status_required' });
    return res.status(201).json({ state, attachment: { slot: target.slot, source }, expiresAt: row.expires_at });
  } catch (error) { return respondFailure(res, error); }
}

// POST keeps the original filename in a private JSON body. This handler does
// SELECTs only: it cannot finish an upload, publish media or submit a message.
export async function getLookIntoMessageAttachmentStatus(req, res) {
  res.set('Cache-Control', 'no-store');
  try {
    const target = await authorize(req), source = sourceIdentity(req.body?.source);
    const row = await readLookIntoStage(target), state = inspectLookIntoStage(row, target, source);
    return res.json({ state, ...(state === 'stored' ? { attachment: { slot: target.slot, source }, expiresAt: row.expires_at } : {}),
      ...(state === 'published' ? { reconciliationRequired: true } : {}) });
  } catch (error) { return respondFailure(res, error); }
}
