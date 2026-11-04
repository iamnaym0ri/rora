import axios from '../axios.jsx';
import { nativeSessionBoundary as boundary } from '../platform/sessionBoundary.js';
import { PostCountsStore } from './postCountsStore.js';

const stores = new Map();
export function storeFor(account) {
  const generation = boundary.capture(), key = `${generation}:${account}`;
  if (!stores.has(key)) {
    stores.set(key, new PostCountsStore((...args) => axios.get(...args),
      () => boundary.current(generation) && String(boundary.account()) === String(account)));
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
