import axios from '../axios.jsx';
import { nativeSessionBoundary as boundary } from '../platform/sessionBoundary.js';
import { PostCountsStore, postEngagementFields, versePostCountId } from './postCountsStore.js';
import { verseStatsCovering } from './verseStatsCoverage.js';

const stores = new Map();
export function storeFor(account) {
  const generation = boundary.capture(), key = `${generation}:${account}`;
  if (!stores.has(key)) {
    // The store's posts are shown inside an open Verse (Aesthetic, the block recipes), whose shell holds its live stats
    // subscription: while that subscription stands, the count poll is a fallback (list 03 part 2).
    stores.set(key, new PostCountsStore((...args) => axios.get(...args),
      () => boundary.current(generation) && String(boundary.account()) === String(account), verseStatsCovering));
  }
  return stores.get(key);
}
boundary.onReset(() => { stores.forEach(store => store.dispose()); stores.clear(); });

// Used only at existing legacy post mutation endpoints; the request and its
// response are unchanged. A count-read failure never repeats the write.
export async function withVersePostCounts(id, field, write, delta = 0) {
  const account = boundary.account();
  const store = account == null ? null : storeFor(account);
  const token = store?.begin(id, field, delta);
  try { const response = await write(); store?.finish(token, response?.data); return response; }
  catch (error) { store?.finish(token); throw error; }
}

// 2.2.17 item 3: what a list read says about each canonical post, stamped with
// the moment that read started (store.stamp() before the request).
export function versePostStamp(account) {
  return account == null ? 0 : storeFor(account).stamp();
}
export function observeVersePosts(account, items, stamp) {
  if (account == null || !(stamp > 0)) return;
  const store = storeFor(account);
  for (const item of items || []) {
    const id = versePostCountId(item);
    if (id) store.observe(id, postEngagementFields(item?.raw ?? item), stamp);
  }
}
