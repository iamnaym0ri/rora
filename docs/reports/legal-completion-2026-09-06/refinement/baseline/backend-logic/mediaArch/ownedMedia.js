import express from 'express';
import { supabase } from '../shared/db.js';
import { streamStorageObject, sendMediaFailure, StorageStreamError } from './storageObjectStream.js';
import { MEDIA_ERROR, CORP } from './mediaContract.js';
import { validateSessionUser } from '../roraArch/contracts/sessionGuard.js';

export async function authorizeOwnedMedia({ id, bucket, objectKey, viewerId = null }) {
  if (!id) {
    const { data, error } = await supabase.from('owned_media_objects').select('id')
      .eq('bucket', bucket).eq('object_key', objectKey).maybeSingle();
    if (error) throw error;
    id = data?.id;
  }
  if (!id && bucket && objectKey) {
    const { data, error } = await supabase.rpc('authorize_public_resource_media', { p_bucket: bucket, p_key: objectKey });
    if (error) throw error;
    return data === true ? { bucket, object_key: objectKey } : null;
  }
  if (!id) return null; // Unclassified historical objects stay inaccessible.
  const { data, error } = await supabase.rpc('authorize_owned_media', { p_id: id, p_viewer: viewerId });
  if (error) throw error;
  return data?.[0] || null;
}

const router = express.Router();
async function serve(req, res) {
  try {
    if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) throw new StorageStreamError(MEDIA_ERROR.NOT_FOUND);
    let viewerId = null;
    if (req.session?.user?.id) {
      const auth = await validateSessionUser(req, res, { useCache: false, allowOnLookupFailure: false });
      if (!auth.ok) throw new StorageStreamError(MEDIA_ERROR.NOT_FOUND);
      viewerId = req.user.id;
    }
    const object = await authorizeOwnedMedia({ id: req.params.id, viewerId });
    if (!object) throw new StorageStreamError(MEDIA_ERROR.NOT_FOUND);
    return await streamStorageObject({ req, res, bucket: object.bucket, objectKey: object.object_key,
      cacheControl: 'private, no-store', corp: CORP.PUBLIC });
  } catch (error) { return sendMediaFailure(res, error); }
}
router.get('/owned/:id', serve);
router.head('/owned/:id', serve);
export default router;
