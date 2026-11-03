import {prepareUploadBytes,prepareMessageAttachmentBytes,inspectUploadBytes,inspectMessageAttachmentBytes} from './uploadBytes.js';
// Technical inventory only. Copyright clearance never follows from an upload.
import crypto from 'node:crypto';
import path from 'node:path';
import { supabaseAdmin } from './supabaseAdmin.js';
import { admissionClassFor, extensionForMime, mediaEntry, normalizeMime } from './mediaClasses.js';
import { mediaError, storageDiagnostics, storageRefusal, typedUploadRefusal } from './mediaErrors.js';
import { admitKnownContent, recordDerivedKnownContentClearance } from '../mediaArch/knownContent/admissionStage.js';
import { enqueueMediaPrescreen } from '../mediaArch/prescreen/enqueuePrescreen.js';
import { storeScanParts, SCAN_PART_CLASSES } from '../mediaArch/knownContent/parts/scanPartStore.js';
import { verifiedProviderGifSource } from './externalMediaImport.js';
import { recordProviderGifClearance } from '../mediaArch/knownContent/providerGifClearance.js';

const sha256 = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
// PostgREST builders are thenables without `.catch`; a thrown transport error
// becomes an `{error}` answer like any other failure.
async function settle(request) {
  try { return await request; } catch (cause) { return { error: cause }; }
}

// Every failure leaves this function TYPED (shared/mediaErrors.js, contract §4.1):
//   400 unsupported_media_type / file_too_large (source:"storage") — storage
//       refused the type or size; permanent for these bytes;
//   400 invalid_media_bytes — the bytes are not what they claim (a byte
//       inspector refusal also carries reason "content_inspection"; VERSE-B6,
//       approved Main change "owner Q10 21 Oct");
//   409 media_upload_key_conflict — this request key already names other bytes;
//   410 media_upload_expired — the reserved stage expired or was cleaned;
//   503 media_upload_transient — registry, bucket or network failure; retrying
//       the same request key is safe (the stage and the object are reused).
// Nothing here commits a message: these all happen before any insert.
function transient(cause, extra = {}) {
  return mediaError('media_upload_transient', { cause, ...extra });
}

function registryError(error) {
  const text = String(error?.message || '');
  if (text.includes('media_upload_key_conflict')) return mediaError('media_upload_key_conflict', { cause: error });
  if (text.includes('media_upload_expired')) return mediaError('media_upload_expired', { cause: error });
  return transient(error);
}

/**
 * The media_upload_stages request key for one upload attempt. The ONE
 * derivation: the stage path uses it, and a read-only upload status
 * (PS-FUNC-IOS-717) uses it to find the same stage without listing anything.
 */
export function uploadRegistryKey({ ownerId, authority, folder, requestKey }) {
  return sha256(JSON.stringify([Number(ownerId), authority, folder, requestKey]));
}

export async function stageMediaUpload(args, client = supabaseAdmin) {
  return stageUpload(args, client, prepareUploadBytes, inspectUploadBytes);
}

// Internal message-upload foundation, not a new HTTP route or storage grant.
// The future authenticated route must choose the surface and destination; none
// of these fields may be copied from untrusted multipart metadata.
export async function stageMessageAttachmentUpload({ surface, ...args }, client = supabaseAdmin) {
  const staged = await stageUpload(args, client, file => prepareMessageAttachmentBytes(file, { surface }), file => inspectMessageAttachmentBytes(file, { surface }));
  // CS6-PRESEND-1 part B (cs6-presend; migration 23): the Main DM and Look Into stages are stored before Send, and L1
  // already cleared them (stageUpload throws otherwise): queue the L2 prescreen of the stored bytes for their owner.
  // Never fails the upload.
  await enqueueMediaPrescreen({ ownerId: args.ownerId, sha256: staged.sha256, bucket: staged.bucket, objectKey: staged.objectKey,
    mime: staged.mime, mediaClass: staged.mediaClass, surface: 'message_stage', stageExpiresAt: staged.expiresAt }, { db: client });
  return staged;
}

async function stageUpload({ file, bucket, folder, ownerId, authority = 'owned', audience = 'owner', requestKey, intendedUse, forwardCopy = null }, client, prepare, inspect) {
  if (!Buffer.isBuffer(file?.buffer) || !Number.isSafeInteger(Number(ownerId)) || Number(ownerId) <= 0) {
    throw Object.assign(new Error('An authenticated uploader and file are required.'), { code: 'media_owner_required' });
  }
  // The shared media-class table is the only list of stageable types.
  if (!mediaEntry(file.mimetype)) throw mediaError('unsupported_media_type');
  // CHILD-SAFETY-L1 (pipeline L1 / D2-L5; iMac review PS-SAFE-API-709): the
  // size, type and signature checks run on the bytes AS UPLOADED, then the
  // known-content check runs on those same original bytes, and only cleared
  // bytes reach the safe decoder (which re-encodes images) and, after it, the
  // bucket. A matched or unscanned upload never reaches a transformer, storage,
  // the nudity worker, a thumbnail, the gateway or a cache, and match handling
  // preserves the original bytes and original name. The admission stage throws
  // the generic refusal or the hold (typed).
  const original = file.buffer;
  const originalName = file.originalname || null;
  const providerSource = verifiedProviderGifSource(file);
  try {
    inspect(file);
  } catch (error) {
    throw typedUploadRefusal(error) || error;
  }
  // CS-6 item 4 (forward reuse): only a server caller passes forwardCopy, after proving these bytes are exactly a
  // released source's stored object (messagingService.verifiedForwardSource: the stage record's owner, digest and
  // published state). Such bytes are already the safe decoder's output, so they are stored unchanged: the copy
  // keeps the source's digest, which is what lets L1 and L2 reuse the source's verdicts. Anything else, or bytes
  // that differ from the proven digest, takes the ordinary path.
  const originalDigest = sha256(original);
  const verifiedCopy = Boolean(forwardCopy) && /^[a-f0-9]{64}$/.test(String(forwardCopy.sha256 || ''))
    && forwardCopy.sha256 === originalDigest && Number.isSafeInteger(Number(forwardCopy.sourceOwnerId)) && Number(forwardCopy.sourceOwnerId) > 0;
  const known = await admitKnownContent({
    bytes: original, mime: normalizeMime(file.mimetype), mediaClass: admissionClassFor({ mime: normalizeMime(file.mimetype), buffer: original }),
    uploaderUserId: Number(ownerId),
    context: { folder, intent: typeof intendedUse === 'string' ? intendedUse : null, originalName, uploadContext: file.roraUploadContext || null },
    ...(verifiedCopy ? { reuseFrom: { ownerId: Number(forwardCopy.sourceOwnerId) } } : {}),
  });
  if (!verifiedCopy) {
    try {
      await prepare(file);
    } catch (error) {
      throw typedUploadRefusal(error) || error;
    }
  }
  const mime = normalizeMime(file.mimetype);
  const digest = sha256(file.buffer);
  const mediaClass = admissionClassFor({ mime, buffer: file.buffer });
  // Only server callers supply this optional immutable descriptor. Keep the
  // retry key independent of it so changed metadata conflicts with the first
  // reservation instead of allocating a second object under the same slot.
  const intent = typeof intendedUse === 'function' ? intendedUse({ mediaClass }) : folder;
  // The caller supplies folder/actor/authority, never fields from multipart JSON.
  // An opaque client retry key confers no audience or copyright authority.
  const attempt = requestKey || file.roraUploadAttempt || crypto.randomUUID();
  const key = uploadRegistryKey({ ownerId, authority, folder, requestKey: attempt });
  const ext = path.extname(file.originalname || '').toLowerCase();
  const suffix = /^\.[a-z0-9]{1,8}$/.test(ext) ? ext : extensionForMime(mime);

  const { data: origin, error: originError } = await settle(client.storage.getBucket(bucket));
  if (originError || origin?.public !== false) {
    throw transient(originError || new Error('private_origin_required'), { reason: 'private_origin_required' });
  }

  const { data, error } = await settle(client.rpc('reserve_media_upload_v1', {
    p_request_key: key, p_owner: Number(ownerId), p_bucket: bucket,
    p_key: `${folder}/${crypto.randomUUID()}${suffix}`, p_authority: authority,
    p_audience: audience, p_sha256: digest, p_size: file.buffer.length,
    p_mime: mime || 'application/octet-stream', p_intent: intent,
  }));
  if (error) throw registryError(error);
  const stage = Array.isArray(data) ? data[0] : data;
  if (!stage) throw transient(new Error('missing_stage'));

  if (stage.status === 'reserved') {
    let uploadError = null;
    try {
      ({ error: uploadError } = await client.storage.from(bucket).upload(stage.object_key, file.buffer, {
        contentType: mime, upsert: false,
      }));
    } catch (cause) {
      uploadError = cause;
    }
    if (uploadError) {
      const refusal = storageRefusal(uploadError);
      // A permanent provider refusal: no object exists and none ever will for
      // these bytes under this bucket policy. The reserved stage expires.
      if (refusal.kind === 'unsupported_media_type' || refusal.kind === 'file_too_large') {
        throw mediaError(refusal.kind, { source: 'storage', cause: uploadError, ...storageDiagnostics(uploadError) });
      }
      // A previous upload may have succeeded before its response was lost.
      // Verify those exact bytes; never overwrite a conflicting object.
      let prior = null;
      try {
        const { data: existing, error: readError } = await client.storage.from(bucket).download(stage.object_key);
        if (!readError && existing) prior = sha256(Buffer.from(await existing.arrayBuffer()));
      } catch { /* unreadable: decided below */ }
      if (prior && prior !== digest) throw mediaError('media_upload_key_conflict', { cause: uploadError, ...storageDiagnostics(uploadError) });
      if (prior !== digest) throw transient(uploadError, storageDiagnostics(uploadError));
    }
    const { error: readyError } = await settle(client.rpc('finish_media_upload_v1', { p_id: stage.id, p_sha256: digest }));
    if (readyError) throw registryError(readyError);
  }
  // CS-6 item 4: the matchers cleared the original in this request, and Rora's decoder produced these stored bytes
  // from it: remember them under the same owner, so a forward of this object within the clearance window is not
  // checked again. Never fails the upload.
  if (known?.fresh === true && digest !== originalDigest) await recordDerivedKnownContentClearance({ ownerId: Number(ownerId), sha256: digest });
  // CS-1 chunk 2b (PS-SAFE-API-906): the part images L1 cleared become transient scan inputs for the nudity
  // check (L2). Never fails the upload: without a registered set the file waits for a person, as before.
  if (SCAN_PART_CLASSES.has(String(mediaClass)) && known?.scanParts?.length) {
    const stored = await storeScanParts({ client, ownerId, bucket, parentKey: stage.object_key, parentSha256: digest, parentClass: mediaClass, parts: known.scanParts });
    // CS-1 chunk 2c: a PDF or audio file without registered parts waits for a person, but a video is screened on
    // its frames either way, so its covers would go unchecked by L2. Hold it instead (retryable, nothing published).
    if (mediaClass === 'video' && !stored?.registered) throw transient(new Error('scan_parts_unavailable'), { reason: 'scan_parts_unavailable' });
  }
  const staged = {
    bucket, objectKey: stage.object_key, mediaId: stage.object_id, stageId: stage.id,
    sha256: digest, mime, bytes: file.buffer.length, mediaClass,
    ...(stage.expires_at ? { expiresAt: stage.expires_at } : {}),
  };
  // Persist only after L1, decoding and durable storage all succeeded. If the
  // recorder/schema is unavailable, return no successful stage; same-key retry
  // reuses its bytes. All ordinary uploads retain their existing path.
  await recordProviderGifClearance({ source: providerSource, known, staged, ownerId }, { db: client });
  return staged;
}

export async function cleanupStagedMediaUploads({ limit = 10, db = supabaseAdmin, remove } = {}) {
  // Migration 31 metadata expires independently of the stored media. A missing
  // migration during rollout cannot stop the existing stage cleanup worker.
  try { await db.rpc('prune_provider_gif_clearances_v1'); } catch { /* next cleanup retries; media cleanup still runs */ }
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
