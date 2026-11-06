import { mediaRpc, requireMediaPurgeCheckpoint, removeFencedMediaObject } from '../../mediaArch/mediaInvalidation.js';
import { supabase } from '../../shared/db.js';
import { recordStep } from '../models/accountDeletionModel.js';
import { resolveEmail } from '../contracts/protectedFields.js';

// The staff-record erasure disposition matches notes and audit rows by address as
// well as id, handle and name. A sealed account has no readable address, so the
// worker opens it here and passes it into the claim-fenced database calls; it is
// never stored or logged. An address that cannot be opened stops the run rather
// than silently narrowing the disposition.
export async function openCleanupSubjectAddress(userId, db = supabase) {
  const { data, error } = await db.from('rora').select('id,email,email_enc').eq('id', userId).maybeSingle();
  if (error) throw Object.assign(new Error('The account could not be read for cleanup'), { code: 'subject_account_unavailable' });
  if (!data) return null; // Already erased by an earlier attempt of this claim.
  try { return resolveEmail({ table: 'rora', row: data }); }
  catch { throw Object.assign(new Error('The account address could not be opened'), { code: 'subject_address_unavailable' }); }
}

export async function runCleanupPrerequisites(claim) {
  const userId = Number(claim.cleanup_user_id);
  // CHILD-SAFETY-L1 legal hold (18 U.S.C. 2258A(h) as amended by the REPORT
  // Act: one year). While known-content match evidence about this account is
  // under hold, the purge does not start: the request stays pending and is
  // retried after the hold ends. The evidence row has no foreign key to the
  // account, so it would survive a purge anyway; this keeps the account's own
  // records too. An unreadable hold is treated as a hold (fail closed).
  const { data: holdUntil, error: holdError } = await supabase.rpc('account_child_safety_hold_v1', { p_user_id: userId });
  if (holdError || holdUntil) {
    const code = holdError ? 'legal_hold_unverified' : 'child_safety_legal_hold';
    await recordStep(claim.id, claim.claim_token, 'retained_copies', code);
    throw Object.assign(new Error('Account records are under a legal hold'), { code });
  }
  // Owner 6 Nov 2026: copy/staff verification follows erasure. The database
  // automatically disposes of identifying staff records under the existing
  // purpose-specific retention and legal holds, in the purge transaction.
  let subjectEmail;
  try { subjectEmail = await openCleanupSubjectAddress(userId); }
  catch (error) { await recordStep(claim.id, claim.claim_token, 'retained_copies', error.code); throw error; }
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
  // Transactional SQL clears source jobs, search history and profiles next.
  // External copies are inventoried after completion, never a pre-purge gate.
  await recordStep(claim.id, claim.claim_token, 'derived_data');
  await recordStep(claim.id, claim.claim_token, 'retained_copies');
  return { subjectEmail };
}
