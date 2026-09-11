import { supabase } from '../../shared/db.js';
import { supabaseAdmin } from '../../shared/supabaseAdmin.js';
import { recordStep } from '../models/accountDeletionModel.js';

export async function runCleanupPrerequisites(claim) {
  const userId = Number(claim.cleanup_user_id);
  const { data: review, error: reviewError } = await supabase.from('account_copy_reviews').select('*')
    .eq('request_id', claim.id).maybeSingle();
  // Includes historical Storage/local objects, provider/cached derivative and
  // migration copies, narrow evidence holds and backup restoration controls.
  // A missing review is a named operator action, never inferred as no copies.
  if (reviewError || !review?.inventory_complete || !review?.copy_actions_complete
      || new Date(review.next_review_at).getTime() <= Date.now()) {
    await recordStep(claim.id, claim.claim_token, 'retained_copies', 'copy_review_required');
    throw Object.assign(new Error('Copy inventory/action review is required'), { code: 'copy_review_required' });
  }
  while (true) {
  const { data: media, error } = await supabase.from('owned_media_objects').select('id,bucket,object_key')
    .eq('owner_user_id', userId).is('deleted_at', null).limit(500);
  if (error) throw error;
  if (!media?.length) break;
  for (const object of media || []) {
    const { error: removeError } = await supabaseAdmin.storage.from(object.bucket).remove([object.object_key]);
    if (removeError) {
      await recordStep(claim.id, claim.claim_token, 'media', 'media_remove_failed');
      throw removeError;
    }
    const { error: updateError } = await supabase.from('owned_media_objects').update({ deleted_at: new Date().toISOString() })
      .eq('id', object.id).eq('owner_user_id', userId);
    if (updateError) throw updateError;
  }
  }
  // Resource Core predates the generic upload registry. Remove its concrete
  // bytes before SQL discards their identifying pointers. Cursor iteration is
  // bounded; a retry deliberately repeats idempotent removals.
  let cursor = null;
  while (true) {
    let query = supabase.from('verse_resources').select('id,storage_bucket,storage_object_key')
      .eq('created_by_user_id', userId).order('id').limit(500);
    if (cursor) query = query.gt('id', cursor);
    const { data: resources, error: resourceError } = await query;
    if (resourceError) throw resourceError;
    if (!resources?.length) break;
    for (const resource of resources) {
      if (resource.storage_bucket && resource.storage_object_key) {
        const { error: removeError } = await supabaseAdmin.storage.from(resource.storage_bucket).remove([resource.storage_object_key]);
        if (removeError) throw removeError;
      }
      cursor = resource.id;
    }
  }
  await recordStep(claim.id, claim.claim_token, 'media');
  // External derived copies were reviewed above; transactional SQL clears the
  // corresponding source jobs, search history and personal profiles next.
  await recordStep(claim.id, claim.claim_token, 'derived_data');
  await recordStep(claim.id, claim.claim_token, 'retained_copies');
}
