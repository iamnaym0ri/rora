// A terminal scanner failure is already committed. A retry has a NEW send
// identity. Its deterministic local scope keeps double taps/reloads on that
// one replacement, and a durable receipt fences cleanup from another send.
export const scanRetrySubmission = id => `scan_retry_${id}`;
export function scanRetrySource(scope) {
  return /:scan_retry_([1-9][0-9]*)$/.exec(String(scope || ''))?.[1] || null;
}
export const scanRetryKey = (threadId, id) => `media-retry:${threadId}:${id}`;
export async function rememberScanRetry({ store, account, threadId, sourceId, replacementId, owned }) {
  const id = /^[1-9][0-9]*$/;
  const held = /^held:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!owned() || !id.test(String(threadId)) || !id.test(String(sourceId))
    || !(id.test(String(replacementId)) || held.test(String(replacementId)))
    || String(sourceId) === String(replacementId)) return false;
  const key = scanRetryKey(threadId, sourceId);
  const prior = store.get(account, key);
  if (prior && String(prior.replacementId) !== String(replacementId)) return false;
  return store.put(account, key, { threadId, sourceId, replacementId }, 'mutation')
    && await store.flush() && owned();
}
