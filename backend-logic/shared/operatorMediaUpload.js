import {prepareUploadBytes,inspectUploadBytes} from './uploadBytes.js';
// Compatibility for the existing operator source-import tool. Technical
// registration here never grants delivery or supplies a copyright finding.
// Independent assets still require their separate reviewed delivery record.
import crypto from 'node:crypto';
import path from 'node:path';
import { roraApiUrl } from '../mediaArch/mediaReference.js';
import { supabaseAdmin } from './supabaseAdmin.js';
import { admitKnownContent } from '../mediaArch/knownContent/admissionStage.js';
import { admissionClassFor, normalizeMime } from './mediaClasses.js';

export async function uploadOperatorMedia({ file, bucket, folder, ownerId = null }, client = supabaseAdmin) {
  // CHILD-SAFETY-L1 (iMac review PS-SAFE-API-709): operator imports pass the
  // same known-content check as member uploads, on the ORIGINAL bytes after the
  // non-transforming checks and before the safe decoder or the bucket.
  inspectUploadBytes(file);
  const mime = normalizeMime(file.mimetype);
  await admitKnownContent({
    bytes: file.buffer, mime, mediaClass: admissionClassFor({ mime, buffer: file.buffer }), uploaderUserId: ownerId,
    context: { folder, surface: 'operator_import', originalName: file.originalname || null },
  });
  await prepareUploadBytes(file);
  const { data: origin, error: originError } = await client.storage.getBucket(bucket);
  if (originError || origin?.public !== false) throw Object.assign(new Error('Private media origin is required'), { code: 'media_origin_not_private' });
  const mediaId = crypto.randomUUID();
  const ext = path.extname(file.originalname || '').toLowerCase();
  const objectKey = `${folder}/${crypto.randomUUID()}${/^\.[a-z0-9]{1,8}$/.test(ext) ? ext : ''}`;
  // Retain a cleanup identity even if Storage fails. No user stage, annual
  // expiry, review approval, or assertion of a licence is manufactured here.
  const { error: registrationError } = await client.from('owned_media_objects').insert({
    id: mediaId, bucket, object_key: objectKey, owner_user_id: ownerId,
    audience: 'independent', provenance: 'operator-source-import',
  });
  if (registrationError) throw registrationError;
  const { error } = await client.storage.from(bucket).upload(objectKey, file.buffer, { contentType: file.mimetype, upsert: false });
  if (error) throw error;
  return { mediaId, bucket, objectKey, publicUrl: roraApiUrl(`/media/owned/${mediaId}`) || `/media/owned/${mediaId}` };
}
