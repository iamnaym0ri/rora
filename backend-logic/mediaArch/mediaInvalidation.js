import { supabase } from '../shared/db.js';
import { logger } from '../shared/logger.js';
import { purgeMediaReferences, PURGE_OUTCOME } from './cdnPurge.js';

export async function mediaRpc(name, args = {}, db = supabase) {
  const { data, error } = await db.rpc(name, args);
  if (error) throw Object.assign(new Error('Media cleanup is pending'), { code: 'media_cleanup_failed' });
  return data;
}
// Database statement triggers enqueue on every authority change, including
// manual moderation. This dispatcher can fail without undoing suppression.
export async function runMediaInvalidation({ db = supabase, purge = purgeMediaReferences } = {}) {
  const rows = await mediaRpc('claim_media_invalidation_v1', {}, db);
  const claim = rows?.[0];
  if (!claim) return { state: 'idle' };
  let result;
  try { result = await purge([], { entireNamespace: true, context: 'mediaInvalidation' }); }
  catch { result = { outcome: PURGE_OUTCOME.FAILED }; }
  const state = await mediaRpc('finish_media_invalidation_v1', {
    p_token: claim.claim_token,
    p_error: result.outcome === PURGE_OUTCOME.ACCEPTED ? null : result.outcome,
  }, db);
  return { state, outcome: result.outcome };
}
export async function dispatchMediaInvalidation() {
  try { return await runMediaInvalidation(); }
  catch {
    logger.error({ code: 'media_invalidation_pending' }, 'Durable media purge needs retry');
    return { state: 'retry_required' };
  }
}
export async function requireMediaPurgeCheckpoint(kind, id, db = supabase) {
  if (!await mediaRpc('media_removal_checkpoint_v1', { p_kind: kind, p_id: String(id) }, db)) {
    await runMediaInvalidation({ db });
    throw Object.assign(new Error('Media purge is pending'), { code: 'media_purge_pending' });
  }
}
// The database commits a fence before network I/O. Every supported reference
// writer uses that same fence, so a new attachment cannot race deletion.
export async function removeFencedMediaObject({ bucket, objectKey, kind = null, id = null, token = null },
  { db = supabase, storage = null } = {}) {
  const disposition = await mediaRpc('begin_media_storage_removal_v1', {
    p_bucket: bucket, p_key: objectKey, p_kind: kind, p_id: id === null ? null : String(id), p_token: token,
  }, db);
  if (disposition === 'retained_current_reference') return { ok: true, removed: 0, disposition };
  // Reuse the backend client's existing bounded fetch (10s default, 30s cap).
  const client = storage || db.storage;
  const { error } = await client.from(bucket).remove([objectKey]);
  if (error) throw Object.assign(new Error('Media storage removal failed'), { code: 'media_cleanup_failed' });
  // This RPC also checks the indexed Storage metadata. An accepted request
  // alone cannot record the original as removed.
  await mediaRpc('finish_media_storage_removal_v1', { p_bucket: bucket, p_key: objectKey }, db);
  return { ok: true, removed: 1, disposition: 'removed' };
}

export async function runMediaObjectCleanup({ db = supabase, remove = removeFencedMediaObject, invalidate = runMediaInvalidation } = {}) {
  const [claim] = await mediaRpc('claim_media_object_cleanup_v1', {}, db) || [];
  if (!claim) return { completed: false, skipped: true };
  let code = null;
  try {
    const result = await remove({ bucket: claim.bucket, objectKey: claim.object_key }, { db });
    if (!result?.ok || result.disposition === 'retained_current_reference') throw new Error('Cleanup fence changed');
    const ready = await mediaRpc('media_object_cleanup_checkpoint_v1', { p_id: claim.object_id, p_token: claim.claim_token }, db);
    if (!ready) {
      await invalidate({ db });
      throw Object.assign(new Error('Media delivery revocation is pending'), { code: 'media_purge_pending' });
    }
  } catch (error) { code = error?.code === 'media_purge_pending' ? error.code : 'media_cleanup_failed'; }
  await mediaRpc('finish_media_object_cleanup_v1', { p_id: claim.object_id, p_token: claim.claim_token, p_error: code }, db);
  if (code) logger.warn({ code }, 'Object cleanup remains queued for retry');
  return { completed: !code, code };
}
// All source pointers remain in the closed thread / soft-deleted resource until
// its bytes and purge checkpoint succeed. Claims coordinate all worker runtimes.
export async function runMediaRemovalTask({ kind = null, id = null, db = supabase, handlers = null } = {}) {
  const [claim] = await mediaRpc('claim_media_removal_v1', { p_kind: kind, p_id: id === null ? null : String(id) }, db) || [];
  if (!claim) return { completed: false, skipped: true };
  let errorCode = null;
  let failure = {};
  try {
    const run = handlers?.[claim.kind] || (claim.kind === 'main_thread'
      ? (await import('../roraArch/services/messagingService.js')).completeThreadMediaRemoval
      : (await import('../verseArch/resources/verseResourceService.js')).completeResourceMediaRemoval);
    await run(claim.entity_id, db);
  } catch (error) {
    errorCode = error?.code === 'media_purge_pending' ? error.code : 'media_cleanup_failed';
    // PS-FUNC-API-070: which step failed, as fixed codes only (resourceCleanupPatch.js); never a message or value.
    failure = {
      ...(typeof error?.step === 'string' && /^[a-z_]{1,64}$/.test(error.step) ? { step: error.step } : {}),
      ...(typeof error?.pgCode === 'string' && /^[0-9A-Z]{5}$/.test(error.pgCode) ? { pgCode: error.pgCode } : {}),
    };
  }
  await mediaRpc('finish_media_removal_v1', {
    p_kind: claim.kind, p_id: claim.entity_id, p_token: claim.claim_token, p_error: errorCode,
  }, db);
  if (errorCode) logger.warn({ kind: claim.kind, code: errorCode, ...failure }, 'Media cleanup will retry');
  return { completed: !errorCode, code: errorCode, ...failure };
}
export async function runMediaCleanupSweep({ limit = 10 } = {}) {
  const { cleanupStagedMediaUploads } = await import('../shared/stagedMediaUpload.js');
  await cleanupStagedMediaUploads({ limit });
  await mediaRpc('prune_media_support_records_v1');
  const invalidation = await dispatchMediaInvalidation();
  await mediaRpc('prune_completed_media_removal_v1');
  const generation = await mediaRpc('media_delivery_generation_v1');
  const progress = await mediaRpc('media_delivery_progress_v1', { p_generation: generation });
  const result = { completed: 0, pending: 0, invalidationPending: progress?.complete !== true,
    invalidationState: progress?.state || invalidation.state };
  const boundedLimit = Math.min(20, Math.max(1, Number(limit) || 10));
  for (let i = 0; i < boundedLimit; i++) {
    const next = await runMediaRemovalTask();
    if (next.skipped) break;
    if (next.completed) result.completed++; else result.pending++;
  }
  for (let i = 0; i < boundedLimit; i++) {
    const next = await runMediaObjectCleanup();
    if (next.skipped) break;
    if (next.completed) result.completed++; else result.pending++;
  }
  return result;
}
