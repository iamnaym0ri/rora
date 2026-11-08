// Acknowledged publications are distinct from pending sends. Keep only their
// original private draft and exact receipt coordinates, never rendered media.
export const publishedPostKey = (scope, id) => `published-post:${scope}:${id}`;
export async function retainPublishedPost(store, account, record, live = () => true) {
  if (!live() || !record.id || !record.postId || !record.scope) throw Error('The post receipt could not be saved. Your draft is kept.');
  const key = publishedPostKey(record.scope, record.id), existing = store.get(account, key);
  if (existing && String(existing.postId) !== String(record.postId)) throw Error('The post receipt could not be confirmed.');
  // An acknowledged, readable publication is a backup, not an unresolved send.
  // Use the existing bounded draft retention. An observed problem is promoted
  // to a non-expiring action by the lifetime reader and can never be evicted.
  const value = existing || { ...record, state: 'posted' };
  if (!store.put(account, key, value, value.state === 'posted' ? 'draft' : 'action') || !await store.flush() || !live()) {
    throw Error('The post receipt could not be saved. Your draft is kept.');
  }
  return key;
}
