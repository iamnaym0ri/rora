// Per-route return context only; never a durable social cache. The caller's
// session predicate invalidates both browser Back and Rora's profile Back.
const snapshots = new Map();
export function readFriendsReturn(key) {
  const entry = snapshots.get(key);
  if (!entry?.current()) { snapshots.delete(key); return null; }
  return entry;
}
export function rememberFriendsReturn(key, entry) {
  if (!entry.current()) return;
  snapshots.set(key, entry);
  if (snapshots.size > 12) snapshots.delete(snapshots.keys().next().value);
}
export function forgetFriendsReturn(...keys) { keys.forEach((key) => snapshots.delete(key)); }
