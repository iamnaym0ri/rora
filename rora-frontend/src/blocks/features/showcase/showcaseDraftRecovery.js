import { unusableFileError } from '../../../platform/mediaRefusal.js';

// An old draft records a selected filename but not whether upload began. Treat
// it as unresolved; a new upload key must never erase that uncertainty.
export function showcaseImageUnresolved(value) {
  if (['bound', 'in_flight'].includes(value?.uploadState)) return true;
  if (value?.uploadState === 'cleanup_pending' && !value?.stagedMedia?.resourceId) return true;
  return !value?.stagedMedia?.resourceId && Boolean(value?.uploadAttempt
    || (value?.missingFile && value?.uploadState !== 'selected'));
}

// A remounted editor must not retire an upload while the previous editor still
// has a request running in this document. A reload uses the server status.
const active = new WeakMap();
function activeKeys(store) {
  if (!active.has(store)) active.set(store, new Set());
  return active.get(store);
}
const activityKey = (account, key) => JSON.stringify([account, key]);
async function imageRequest(args, run) {
  const keys = activeKeys(args.store), key = activityKey(args.account, args.key);
  if (keys.has(key)) throw new Error('The image request is still running. Keep this draft and check again.');
  keys.add(key);
  try { return await run(); } finally { keys.delete(key); }
}

export function showcaseDraftStorageType(value) {
  return value?.attempt || value?.discardAttempt || value?.stagedMedia?.resourceId
    || showcaseImageUnresolved(value) ? 'mutation' : 'draft';
}

function requireLive(live) {
  if (!live()) throw new Error('The editor changed. Your saved request is kept.');
}

async function preserve(store, account, key, value, live) {
  requireLive(live);
  if (!store.put(account, key, value, showcaseDraftStorageType(value)) || !await store.flush()) {
    throw new Error('This device could not preserve the request. Keep this editor open.');
  }
  requireLive(live);
}

export function stageShowcaseDraftImage(args) {
  return imageRequest(args, () => stageImage(args));
}

async function stageImage({ store, account, key, file, uploadId, stageMedia, live, maySend = live }) {
  requireLive(maySend);
  const current = store.get(account, key);
  if (!current || current.uploadId !== uploadId || current.attempt || current.discardAttempt
    || ['retired', 'refused'].includes(current.uploadState) || current.fileRefusal || current.stagedMedia || showcaseImageUnresolved(current)) {
    throw new Error('The image upload is unconfirmed. Your original request is kept; nothing was resent.');
  }
  const uploadAttempt = { idempotencyKey: uploadId,
    file: { name: file.name, size: file.size, type: file.type, lastModified: file.lastModified } };
  // Persist before POST. Only the exact CS-1 refusal of this new upload may
  // retire it; arbitrary HTTP statuses never release an uncertain coordinate.
  await preserve(store, account, key, { ...current, uploadAttempt, uploadState: 'pending' }, live);
  requireLive(maySend);
  let media;
  try { media = await stageMedia(file, uploadId); }
  catch (error) {
    if (!unusableFileError(error)) throw error;
    requireLive(live);
    const latest = store.get(account, key);
    if (latest?.uploadId !== uploadId || latest?.uploadAttempt?.idempotencyKey !== uploadId
      || latest.attempt || latest.discardAttempt || latest.stagedMedia) throw new Error('The saved image request changed. Reopen the editor to check it.', { cause: error });
    // Retain all prose and the refused coordinate, but neither bytes nor a
    // reselection instruction. A new explicit pick gets a new upload id.
    await preserve(store, account, key, { ...latest, uploadAttempt: null, uploadState: 'refused',
      fileRefusal: error.response.data.code, stagedMedia: null, missingFile: '' }, live);
    throw error;
  }
  requireLive(live);
  if (!media?.resourceId) throw new Error('The image upload could not be confirmed. Your request is kept.');
  const latest = store.get(account, key);
  if (latest?.uploadId !== uploadId || latest?.uploadAttempt?.idempotencyKey !== uploadId
    || latest.attempt || latest.discardAttempt) throw new Error('The saved image request changed. Reopen the editor to check it.');
  // A late response preserves text edited after the original editor unmounted.
  await preserve(store, account, key, { ...latest, uploadAttempt: null, uploadState: 'staged',
    stagedMedia: { resourceId: media.resourceId } }, live);
  return { resourceId: media.resourceId };
}

// Only a confirmed staged resource can be retired. A lost DELETE response is
// kept as a mutation, just like a lost upload response; there is no blind retry.
export function discardShowcaseDraft(args) {
  return imageRequest(args, () => discardDraft(args));
}

async function discardDraft({ store, account, key, live, maySend = live, discardMedia,
  intent = 'discard', replacementUploadId = null }) {
  requireLive(maySend);
  let current = store.get(account, key);
  if (current?.attempt || showcaseImageUnresolved(current)) {
    throw new Error('Check the original request before discarding this draft. Nothing was discarded.');
  }
  if (current?.discardAttempt?.state === 'pending') {
    throw new Error('Image removal is unconfirmed. Your draft and receipt are kept; nothing was resent.');
  }
  if (current?.discardAttempt) intent = current.discardAttempt.intent;
  if (current?.discardAttempt?.resourceId && current.discardAttempt.state === 'acknowledged'
    && current.discardAttempt.cleanupStatus !== 'complete') {
    throw new Error('Check image cleanup before discarding this draft. Your receipt is kept.');
  }
  if (current?.stagedMedia?.resourceId && (!current.discardAttempt || current.discardAttempt.state === 'retry_ready')) {
    const resourceId = current.stagedMedia.resourceId;
    const discardAttempt = { resourceId, intent, state: 'pending',
      replacementUploadId: current.discardAttempt?.replacementUploadId || replacementUploadId };
    await preserve(store, account, key, { ...current, discardAttempt }, live);
    requireLive(maySend);
    const receipt = await discardMedia(resourceId);
    requireLive(live);
    if (receipt?.discarded !== true || !['complete', 'retry_required'].includes(receipt.cleanupStatus)) {
      throw new Error('Image removal could not be confirmed. Your draft and receipt are kept.');
    }
    current = store.get(account, key);
    if (current?.discardAttempt?.resourceId !== resourceId || current.attempt) {
      throw new Error('The draft changed. Its removal receipt needs to be checked.');
    }
    current = { ...current, discardAttempt: { ...discardAttempt,
      state: receipt.cleanupStatus === 'complete' ? 'acknowledged' : 'pending', cleanupStatus: receipt.cleanupStatus } };
    await preserve(store, account, key, current, live);
    if (receipt.cleanupStatus !== 'complete') throw new Error('Image cleanup is unfinished. Check image, then retry removal. Your draft is kept.');
  }
  requireLive(live);
  if (intent === 'replace') {
    const next = { ...current, stagedMedia: null, uploadAttempt: null, discardAttempt: null,
      uploadId: current?.discardAttempt?.replacementUploadId || replacementUploadId, uploadState: 'selected', missingFile: '' };
    await preserve(store, account, key, next, live);
    return { discarded: false, replaced: true };
  }
  if (current && !current.discardAttempt) {
    // A reopened editor must not edit the row while native storage is still
    // acknowledging local removal, even when no server resource was staged.
    current = { ...current, discardAttempt: { intent: 'discard', state: 'acknowledged' } };
    await preserve(store, account, key, current, live);
  }
  if (!await store.removeAndFlush(account, key)) throw new Error('The draft could not be removed from this device. Keep this editor open.');
  requireLive(live);
  return { discarded: true };
}

const coordinate = value => JSON.stringify([value?.uploadId, value?.uploadAttempt, value?.uploadState,
  value?.stagedMedia, value?.discardAttempt, value?.attempt]);

// Check image never sends bytes, removes media or publishes a Work. Only an
// explicit, validated server state may unlock the next user action.
export async function reconcileShowcaseDraftImage({ store, account, key, readUpload, live, mayRead = live }) {
  requireLive(mayRead);
  const before = store.get(account, key);
  if (!before || before.attempt || !/^[A-Za-z0-9_-]{8,64}$/.test(before.uploadId || '') || typeof readUpload !== 'function') {
    throw new Error('The image status is unavailable. Your draft and original request are kept.');
  }
  if (activeKeys(store).has(activityKey(account, key))) throw new Error('The image request is still running. Keep this draft and check again.');
  const reply = await readUpload(before.uploadId);
  requireLive(live);
  const current = store.get(account, key);
  if (coordinate(current) !== coordinate(before) || activeKeys(store).has(activityKey(account, key))) {
    throw new Error('The image request changed while checking. Check it again; your draft is kept.');
  }
  const invalid = () => { throw new Error('The image status could not be confirmed. Your draft and original request are kept.'); };
  if (reply?.ok !== true || reply.uploadId !== before.uploadId) invalid();
  let next = { ...current }, notice;
  if (reply.state === 'staged') {
    if (!['pending', 'clear'].includes(reply.review) || typeof reply.media?.resourceId !== 'string'
      || !reply.media.resourceId.trim() || reply.media.renditionKey !== 'work.main') invalid();
    const known = current.discardAttempt?.resourceId || current.stagedMedia?.resourceId;
    if (known && known !== reply.media.resourceId) invalid();
    next = { ...next, uploadAttempt: null, uploadState: 'staged', stagedMedia: { resourceId: reply.media.resourceId } };
    if (current.discardAttempt) next.discardAttempt = { ...current.discardAttempt, resourceId: reply.media.resourceId, state: 'retry_ready' };
    notice = current.discardAttempt ? 'The image is still staged. Retry Discard draft to finish removal.'
      : reply.review === 'pending' ? 'Image recovered and awaiting review. Review your draft before publishing.'
        : 'Image upload recovered. Review your draft before publishing.';
  } else if (reply.state === 'absent' || (reply.state === 'discarded' && reply.cleanupStatus === 'complete')) {
    next = { ...next, uploadAttempt: null, stagedMedia: null, missingFile: '', uploadState: reply.state === 'absent' ? 'selected' : 'retired' };
    if (current.discardAttempt) next.discardAttempt = { ...current.discardAttempt, state: 'acknowledged', cleanupStatus: 'complete' };
    notice = current.discardAttempt ? 'Image removal confirmed. Discard draft to finish the saved removal.'
      : 'No uploaded image remains. You can discard this draft or choose another image.';
  } else if (reply.state === 'in_flight' || reply.state === 'bound') {
    next.uploadState = reply.state;
    notice = reply.state === 'bound' ? 'This image belongs to a saved work. Close this draft and check the gallery. Nothing was published again.'
      : 'The image upload is still processing. Keep this draft and check again.';
  } else if (reply.state === 'discarded' && reply.cleanupStatus === 'retry_required') {
    const resourceId = reply.media?.resourceId;
    const known = current.discardAttempt?.resourceId || current.stagedMedia?.resourceId;
    if (typeof resourceId !== 'string' || !resourceId.trim() || (known && known !== resourceId)) invalid();
    next.uploadState = 'cleanup_pending';
    next.discardAttempt = { intent: 'discard', ...current.discardAttempt, resourceId,
      state: 'retry_ready', cleanupStatus: 'retry_required' };
    next.stagedMedia = { resourceId };
    notice = 'Image cleanup is unfinished. Retry Discard draft to finish removal.';
  } else if (reply.state === 'expired') {
    if (!['pending', 'complete'].includes(reply.cleanupStatus) || current.stagedMedia?.resourceId || current.discardAttempt?.resourceId) invalid();
    next = { ...next, uploadAttempt: null, stagedMedia: null, missingFile: '', uploadState: 'retired' };
    notice = reply.cleanupStatus === 'pending'
      ? 'This image upload expired. Rora is removing its temporary copy. Choose the image again to start a new upload, or discard this draft.'
      : 'This image upload expired and its temporary copy was removed. Choose the image again to start a new upload, or discard this draft.';
  } else invalid();
  await preserve(store, account, key, next, live);
  return { state: reply.state, notice };
}
