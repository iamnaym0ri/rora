// An old draft records a selected filename but not whether upload began. Treat
// it as unresolved; a new upload key must never erase that uncertainty.
export function showcaseImageUnresolved(value) {
  return !value?.stagedMedia?.resourceId && Boolean(value?.uploadAttempt
    || (value?.missingFile && value?.uploadState !== 'selected'));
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

export async function stageShowcaseDraftImage({ store, account, key, file, uploadId, stageMedia, live, maySend = live }) {
  requireLive(maySend);
  const current = store.get(account, key);
  if (!current || current.uploadId !== uploadId || current.attempt || current.discardAttempt
    || current.stagedMedia || showcaseImageUnresolved(current)) {
    throw new Error('The image upload is unconfirmed. Your original request is kept; nothing was resent.');
  }
  const uploadAttempt = { idempotencyKey: uploadId,
    file: { name: file.name, size: file.size, type: file.type, lastModified: file.lastModified } };
  // Persist before POST. Even a refused response may conceal an earlier
  // committed upload; no HTTP-status guess releases this coordinate.
  await preserve(store, account, key, { ...current, uploadAttempt, uploadState: 'pending' }, live);
  requireLive(maySend);
  const media = await stageMedia(file, uploadId);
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
export async function discardShowcaseDraft({ store, account, key, live, maySend = live, discardMedia,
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
  if (current?.stagedMedia?.resourceId && !current.discardAttempt) {
    const resourceId = current.stagedMedia.resourceId;
    const discardAttempt = { resourceId, intent, state: 'pending', replacementUploadId };
    await preserve(store, account, key, { ...current, discardAttempt }, live);
    requireLive(maySend);
    const receipt = await discardMedia(resourceId);
    requireLive(live);
    if (receipt?.discarded !== true) throw new Error('Image removal could not be confirmed. Your draft and receipt are kept.');
    current = store.get(account, key);
    if (current?.discardAttempt?.resourceId !== resourceId || current.attempt) {
      throw new Error('The draft changed. Its removal receipt needs to be checked.');
    }
    current = { ...current, discardAttempt: { ...discardAttempt, state: 'acknowledged', cleanupStatus: receipt.cleanupStatus } };
    await preserve(store, account, key, current, live);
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
