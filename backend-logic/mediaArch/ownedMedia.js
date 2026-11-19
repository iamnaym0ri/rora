import express from 'express';
import { supabase } from '../shared/db.js';
import { streamStorageObject, sendMediaFailure, StorageStreamError } from './storageObjectStream.js';
import { MEDIA_ERROR, CORP, CACHE_POLICY, privateCorpPolicy, publicCacheControl, SHARED_MEDIA_STREAM_LIMIT_MS } from './mediaContract.js';
import { validateSessionUser } from '../roraArch/contracts/sessionGuard.js';
import { AGE_STATUS_COLUMNS } from '../roraArch/contracts/ageRepresentation.js';
import { viewerEligibility } from '../roraArch/contracts/contentEligibility.js';
import { restrictionForObject } from './mediaRestrictions.js';
import { admitListingVisualObject } from './verseListingVisuals.js';

// Whether this account may receive bytes belonging to a restricted post.
//
// FAIL CLOSED on every uncertainty — no row, a failed read, an unparseable
// birthday. This is the byte path; the cost of the wrong answer is the file.
export async function viewerMayHaveRestrictedMedia(userId, restriction) {
  if (restriction === 'prohibited') return false;
  try {
    const { data, error } = await supabase.from('rora').select(AGE_STATUS_COLUMNS).eq('id', userId).maybeSingle();
    if (error || !data) return false;
    return viewerEligibility(data).mayViewMature === true;
  } catch { return false; }
}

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
  if (publicObject) {
    // A post's classification follows its bytes. An object published in a
    // mature post leaves the anonymous, publicly cacheable path entirely —
    // otherwise filtering the post out of a feed would achieve nothing, because
    // the URL still resolves for anyone who has it and the answer is cacheable.
    const restriction = await restrictionForObject({ bucket: publicObject.bucket, objectKey: publicObject.object_key });
    if (!restriction) return { object: publicObject, viewerId: null, publicDelivery: true };
  }
  if (!req.session?.user?.id) return null;
  const auth = await validateSessionUser(req, res, { useCache: false, allowOnLookupFailure: false });
  if (!auth.ok) return null;
  // 2.2.19k S4: a listed Verse's current picture reaches every signed-in viewer who can see the listing (owner, 19 Nov:
  // "show them"), even where the Verse's own audience would refuse the object.
  const object = await authorizeOwnedMedia({ ...reference, viewerId: req.user.id })
    || await admitListingVisualObject({ bucket: reference.bucket, objectKey: reference.objectKey, viewerId: req.user.id });
  if (!object) return null;
  const restriction = await restrictionForObject({ bucket: object.bucket, objectKey: object.object_key });
  if (restriction && !(await viewerMayHaveRestrictedMedia(req.user.id, restriction))) return null;
  // `publicDelivery: false` is what makes `deliveryCacheControl` answer
  // PRIVATE. A decision that depends on who is asking must never be stored in
  // a shared cache, so a restricted object is private even when its audience
  // is public.
  return { object, viewerId: req.user.id, publicDelivery: false };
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
        if (!delivery.object) return false;
        // Re-checked with authority, not only alongside it: a moderator
        // classifying the post while this request is in flight must stop the
        // bytes, exactly as losing audience access already does.
        const restriction = await restrictionForObject({ bucket: delivery.object.bucket, objectKey: delivery.object.object_key });
        if (!restriction) return true;
        return viewerId != null && await viewerMayHaveRestrictedMedia(viewerId, restriction);
      } });
  } catch (error) { return sendMediaFailure(res, error); }
}
router.get('/owned/:id', serve);
router.head('/owned/:id', serve);
export default router;
