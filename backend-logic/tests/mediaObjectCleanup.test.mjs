import { beforeEach, expect, test, vi } from 'vitest';
vi.mock('../shared/db.js', () => ({ supabase: {} }));
vi.mock('../shared/logger.js', () => ({ logger: { warn() {}, error() {}, info() {} } }));
const { runMediaObjectCleanup, removeFencedMediaObject } = await import('../mediaArch/mediaInvalidation.js');
let calls, checkpoint, storageError, stale, retained;
const claim = { object_id: 'fixture', bucket: 'rora-media', object_key: 'fixture-key', claim_token: 'lease' };
const db = { rpc: async (name, args) => {
  calls.push({ name, args });
  if (name === 'claim_media_object_cleanup_v1') return { data: [claim] };
  if (name === 'media_object_cleanup_checkpoint_v1') return { data: checkpoint };
  if (name === 'begin_media_storage_removal_v1') return { data: retained ? 'retained_current_reference' : 'removing' };
  if (name === 'finish_media_object_cleanup_v1' && stale) return { error: { code: 'media_claim_expired' } };
  return { data: null };
} };
const storage = { from: () => ({ remove: async () => {
  calls.push({ name: 'storage_remove' }); return { error: storageError ? { code: 'unavailable' } : null };
} }) };
const remove = (object) => removeFencedMediaObject(object, { db, storage });
const invalidate = async () => { calls.push({ name: 'dispatch' }); return { state: 'retry_required' }; };
beforeEach(() => { calls = []; checkpoint = false; storageError = false; stale = false; retained = false; });
test('fence precedes Storage; accepted deletion and failed purge leave a retryable task', async () => {
  expect(await runMediaObjectCleanup({ db, remove, invalidate })).toEqual({ completed: false, code: 'media_purge_pending' });
  expect(calls.map(c => c.name)).toEqual(['claim_media_object_cleanup_v1', 'begin_media_storage_removal_v1', 'storage_remove',
    'finish_media_storage_removal_v1', 'media_object_cleanup_checkpoint_v1', 'dispatch', 'finish_media_object_cleanup_v1']);
  expect(calls.at(-1).args.p_error).toBe('media_purge_pending');
});
test('failed Storage never advances the physical-removal or purge checkpoint', async () => {
  storageError = true;
  expect((await runMediaObjectCleanup({ db, remove, invalidate })).completed).toBe(false);
  expect(calls.some(c => c.name === 'finish_media_storage_removal_v1')).toBe(false);
  expect(calls.some(c => c.name === 'media_object_cleanup_checkpoint_v1')).toBe(false);
  expect(calls.at(-1).args.p_error).toBe('media_cleanup_failed');
});
test('retry completes only with the durable purge checkpoint and current claim', async () => {
  checkpoint = true;
  expect(await runMediaObjectCleanup({ db, remove, invalidate })).toEqual({ completed: true, code: null });
  expect(calls.at(-1).args.p_token).toBe(claim.claim_token);
  stale = true;
  await expect(runMediaObjectCleanup({ db, remove, invalidate })).rejects.toMatchObject({ code: 'media_cleanup_failed' });
});
test('a legitimate retained reference never reaches physical deletion', async () => {
  retained = true;
  expect(await remove({ bucket: claim.bucket, objectKey: claim.object_key })).toEqual({ ok: true, removed: 0, disposition: 'retained_current_reference' });
  expect(calls.map(c => c.name)).toEqual(['begin_media_storage_removal_v1']);
});
