import {prepareUploadBytes} from './uploadBytes.js';
// Technical inventory only. Copyright clearance never follows from an upload.
import crypto from 'node:crypto';
import path from 'node:path';
import { supabaseAdmin } from './supabaseAdmin.js';

export async function stageMediaUpload({ file, bucket, folder, ownerId, authority = 'owned', audience = 'owner', requestKey }, client = supabaseAdmin) {
  if (!Buffer.isBuffer(file?.buffer) || !Number.isSafeInteger(Number(ownerId)) || Number(ownerId) <= 0) {
    throw Object.assign(new Error('An authenticated uploader and file are required.'), { code: 'media_owner_required' });
  }
  await prepareUploadBytes(file);
  const digest = crypto.createHash('sha256').update(file.buffer).digest('hex');
  // The caller supplies folder/actor/authority, never fields from multipart JSON.
  // An opaque client retry key confers no audience or copyright authority.
  const attempt = requestKey || file.roraUploadAttempt || crypto.randomUUID();
  const key = crypto.createHash('sha256').update(JSON.stringify([Number(ownerId), authority, folder, attempt])).digest('hex');
  const ext = path.extname(file.originalname || '').toLowerCase();
  const suffix = /^\.[a-z0-9]{1,8}$/.test(ext) ? ext : '';
  let stage;
  try {
    const { data: origin, error: originError } = await client.storage.getBucket(bucket);
    if (originError || origin?.public !== false) throw new Error('private_origin_required');
    const { data, error } = await client.rpc('reserve_media_upload_v1', {
      p_request_key: key, p_owner: Number(ownerId), p_bucket: bucket,
      p_key: `${folder}/${crypto.randomUUID()}${suffix}`, p_authority: authority,
      p_audience: audience, p_sha256: digest, p_size: file.buffer.length,
      p_mime: file.mimetype || 'application/octet-stream', p_intent: folder,
    });
    if (error || !data) throw error || new Error('missing_stage');
    stage = Array.isArray(data) ? data[0] : data;
    if (!stage) throw new Error('missing_stage');
    if (stage.status === 'reserved') {
      const { error: uploadError } = await client.storage.from(bucket).upload(stage.object_key, file.buffer, {
        contentType: file.mimetype, upsert: false,
      });
      if (uploadError) {
        // A previous upload may have succeeded before its response was lost.
        // Verify those exact bytes; never overwrite a conflicting object.
        const { data: prior, error: readError } = await client.storage.from(bucket).download(stage.object_key);
        if (readError || !prior || crypto.createHash('sha256').update(Buffer.from(await prior.arrayBuffer())).digest('hex') !== digest) throw uploadError;
      }
      const { error: readyError } = await client.rpc('finish_media_upload_v1', { p_id: stage.id, p_sha256: digest });
      if (readyError) throw readyError;
    }
    return { bucket, objectKey: stage.object_key, mediaId: stage.object_id, stageId: stage.id };
  } catch (cause) {
    // Reserved/stored bytes have a durable expiry. Publication cannot proceed
    // after this failure; retry the same request key or let fenced cleanup run.
    const conflict = String(cause?.message || '').includes('media_upload_key_conflict');
    throw Object.assign(new Error(conflict ? 'This upload key was already used. Start a new upload.' : 'Could not complete the upload. Please retry.'), {
      code: conflict ? 'media_upload_key_conflict' : 'media_upload_incomplete', status: conflict ? 409 : 503, cause,
    });
  }
}

export async function cleanupStagedMediaUploads({ limit = 10, db = supabaseAdmin, remove } = {}) {
  const { data, error } = await db.rpc('claim_expired_media_uploads_v1', { p_limit: Math.min(20, Math.max(1, limit)) });
  if (error) throw Object.assign(new Error('Upload cleanup unavailable'), { code: 'media_upload_cleanup_pending' });
  const removeObject = remove || (await import('../mediaArch/mediaInvalidation.js')).removeFencedMediaObject;
  let completed = 0;
  for (const stage of data || []) {
    try {
      const result = await removeObject({ bucket: stage.bucket, objectKey: stage.object_key }, { db, storage: db.storage });
      if (!result.ok) continue;
      const { error: finishError } = await db.rpc('complete_expired_media_upload_v1', { p_id: stage.id });
      if (!finishError) completed++;
    } catch { /* The durable stage remains due after its bounded retry lease. */ }
  }
  return { claimed: data?.length || 0, completed };
}
