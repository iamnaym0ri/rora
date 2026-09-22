import express from 'express';
import { supabase } from '../shared/db.js';
import { streamStorageObject, sendMediaFailure, StorageStreamError } from './storageObjectStream.js';
import { MEDIA_ERROR, CORP, CACHE_POLICY, privateCorpPolicy, publicCacheControl, SHARED_MEDIA_STREAM_LIMIT_MS } from './mediaContract.js';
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
  const object = data?.[0] || null;
  if (object?.audience === 'independent') {
    const review = await supabase.rpc('media_public_cache_window_v2', { p_id: object.id });
    if (review.error) throw review.error;
    if (!review.data || !(Date.parse(review.data) > Date.now())) return null;
    return { ...object, cache_until: review.data };
  }
  return object;
}

// Test anonymous authority first. A logged-in participant's ability to view an
// image is not public authority, and a session must not personalize cached bytes.
export async function resolveMediaDelivery(req, res, reference) {
  const publicObject = await authorizeOwnedMedia({ ...reference, viewerId: null });
  if (publicObject) return { object: publicObject, viewerId: null, publicDelivery: true };
  if (!req.session?.user?.id) return null;
  const auth = await validateSessionUser(req, res, { useCache: false, allowOnLookupFailure: false });
  if (!auth.ok) return null;
  const object = await authorizeOwnedMedia({ ...reference, viewerId: req.user.id });
  return object ? { object, viewerId: req.user.id, publicDelivery: false } : null;
}

export function deliveryCacheControl(delivery, versioned) {
  if (!delivery.publicDelivery) return CACHE_POLICY.PRIVATE;
  // Independent source reviews can expire. Ordinary uploads rely on the
  // uploader/content-license model and actual audience, without manual review.
  if (delivery.object.audience === 'independent' && !delivery.object.cache_until) return CACHE_POLICY.PRIVATE;
  return publicCacheControl({ versioned, cacheUntil: delivery.object.cache_until || null });
}

const router = express.Router();
async function serve(req, res) {
  try {
    if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) throw new StorageStreamError(MEDIA_ERROR.NOT_FOUND);
    const delivery = await resolveMediaDelivery(req, res, { id: req.params.id });
    if (!delivery) throw new StorageStreamError(MEDIA_ERROR.NOT_FOUND);
    const { object, viewerId } = delivery;
    const cacheControl = () => deliveryCacheControl(delivery, Boolean(req.query?.v));
    return await streamStorageObject({ req, res, bucket: object.bucket, objectKey: object.object_key,
      cacheControl, corp: delivery.publicDelivery ? CORP.PUBLIC : privateCorpPolicy(),
      maxDurationMs: delivery.publicDelivery ? SHARED_MEDIA_STREAM_LIMIT_MS : null,
      beforeResponse: async () => {
        delivery.object = await authorizeOwnedMedia({ id: req.params.id, viewerId });
        return Boolean(delivery.object);
      } });
  } catch (error) { return sendMediaFailure(res, error); }
}
router.get('/owned/:id', serve);
router.head('/owned/:id', serve);
export default router;
