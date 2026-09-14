import { mediaRpc, requireMediaPurgeCheckpoint, removeFencedMediaObject } from '../../mediaArch/mediaInvalidation.js';
import { supabase } from '../../shared/db.js';
import { recordStep } from '../models/accountDeletionModel.js';
import { resolveEmail } from '../contracts/protectedFields.js';

// The staff-record erasure review matches notes and audit rows by address as
// well as id, handle and name. A sealed account has no readable address, so the
// worker opens it here and passes it into the claim-fenced database calls; it is
// never stored or logged. An address that cannot be opened stops the run rather
// than silently narrowing the review.
export async function openCleanupSubjectAddress(userId, db = supabase) {
  const { data, error } = await db.from('rora').select('id,email,email_enc').eq('id', userId).maybeSingle();
  if (error) throw Object.assign(new Error('The account could not be read for cleanup'), { code: 'subject_account_unavailable' });
  if (!data) return null; // Already erased by an earlier attempt of this claim.
  try { return resolveEmail({ table: 'rora', row: data }); }
  catch { throw Object.assign(new Error('The account address could not be opened'), { code: 'subject_address_unavailable' }); }
}

export async function runCleanupPrerequisites(claim) {
  const userId = Number(claim.cleanup_user_id);
  const { data: review, error: reviewError } = await supabase.from('account_copy_reviews').select('*')
    .eq('request_id', claim.id).maybeSingle();
  // Includes historical Storage/local objects, provider/cached derivative and
  // migration copies, narrow evidence holds and backup restoration controls.
  // A missing review is a named operator action, never inferred as no copies.
  if (reviewError || !review?.inventory_complete || !review?.copy_actions_complete
      || !Number.isFinite(Date.parse(review.next_review_at)) || Date.parse(review.next_review_at) <= Date.now()) {
    await recordStep(claim.id, claim.claim_token, 'retained_copies', 'copy_review_required');
    throw Object.assign(new Error('Copy inventory/action review is required'), { code: 'copy_review_required' });
  }
  let subjectEmail;
  try { subjectEmail = await openCleanupSubjectAddress(userId); }
  catch (error) { await recordStep(claim.id, claim.claim_token, 'retained_copies', error.code); throw error; }
  const adminReview = await supabase.rpc('assert_admin_erasure_ready_v1', { p_request: claim.id, p_token: claim.claim_token, p_subject_email: subjectEmail });
  if (adminReview.error) {
    await recordStep(claim.id, claim.claim_token, 'retained_copies', 'admin_records_review_required');
    throw Object.assign(new Error('Staff records require erasure or a reviewed retention exception'), { code: 'admin_records_review_required' });
  }
  await mediaRpc('request_media_removal_v1', { p_kind: 'account', p_id: String(claim.id) });
  let ownedCursor = null;
  while (true) {
  let query = supabase.from('owned_media_objects').select('id,bucket,object_key')
    .eq('owner_user_id', userId).order('id').limit(100);
  if (ownedCursor) query = query.gt('id', ownedCursor);
  const { data: media, error } = await query;
  if (error) throw error;
  if (!media?.length) break;
  for (const object of media || []) {
    const removal = await removeFencedMediaObject({ bucket: object.bucket, objectKey: object.object_key,
      kind: 'account', id: claim.id, token: claim.claim_token });
    ownedCursor = object.id;
    if (removal.disposition === 'retained_current_reference') continue;
    const recorded = await supabase.rpc('record_removed_media_v1', { p_request: claim.id, p_token: claim.claim_token, p_bucket: object.bucket, p_key: object.object_key });
    if (recorded.error) throw recorded.error;
    const { error: updateError } = await supabase.from('owned_media_objects').update({ deleted_at: new Date().toISOString() })
      .eq('id', object.id).eq('owner_user_id', userId);
    if (updateError) throw updateError;
  }
  }
  // Resource Core and staged Channel Hub attachments predate the upload registry. Remove its concrete
  // bytes before SQL discards their identifying pointers. Cursor iteration is
  // bounded; a retry deliberately repeats idempotent removals.
  let cursor = null;
  while (true) {
    const { data: resources, error: resourceError } = await supabase.rpc('list_account_legacy_media_v1', {
      p_request: claim.id, p_token: claim.claim_token, p_after: cursor,
    });
    if (resourceError) throw resourceError;
    if (!resources?.length) break;
    for (const resource of resources) {
      if (resource.storage_bucket && resource.storage_object_key) {
        const removal = await removeFencedMediaObject({ bucket: resource.storage_bucket, objectKey: resource.storage_object_key,
          kind: 'account', id: claim.id, token: claim.claim_token });
        if (removal.disposition === 'retained_current_reference') { cursor = resource.id; continue; }
        const recorded = await supabase.rpc('record_removed_media_v1', { p_request: claim.id, p_token: claim.claim_token, p_bucket: resource.storage_bucket, p_key: resource.storage_object_key });
        if (recorded.error) throw recorded.error;
      }
      cursor = resource.id;
    }
  }
  try {
    await requireMediaPurgeCheckpoint('account', claim.id);
    await mediaRpc('finish_media_removal_v1', { p_kind: 'account', p_id: String(claim.id), p_token: claim.claim_token, p_error: null });
  } catch (error) {
    await recordStep(claim.id, claim.claim_token, 'media', 'media_purge_pending');
    throw error;
  }
  await recordStep(claim.id, claim.claim_token, 'media');
  // External derived copies were reviewed above; transactional SQL clears the
  // corresponding source jobs, search history and personal profiles next.
  await recordStep(claim.id, claim.claim_token, 'derived_data');
  await recordStep(claim.id, claim.claim_token, 'retained_copies');
  return { subjectEmail };
}
