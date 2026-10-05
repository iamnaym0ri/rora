// Older subaccount settings can contain DM summaries written before peer read
// positions were removed. These are display caches, never read authorities.
// Drop every cached position (including the cache owner's) because the same
// subaccount row can be returned to another user. Canonical thread reads keep
// the requester's own mark and continue to calculate unread from dm_members.
const object = (value) => value != null && typeof value === "object" && !Array.isArray(value);

function withoutReadPosition(member) {
  if (!object(member)) return member;
  const { lastReadAt: _camel, last_read_at: _snake, ...rest } = member;
  return rest;
}

function withoutThreadReadPositions(thread) {
  if (!object(thread)) return thread;
  const next = { ...thread };
  if (Object.hasOwn(next, "other")) next.other = withoutReadPosition(next.other);
  for (const key of ["members", "others"]) {
    if (Object.hasOwn(next, key)) next[key] = Array.isArray(next[key])
      ? next[key].map(withoutReadPosition) : [];
  }
  return next;
}

export function withoutCachedDmReadPositions(subaccount) {
  if (!object(subaccount)) return subaccount;
  const original = subaccount.acc_settings;
  let settings = original;
  if (typeof original === "string") {
    try { settings = JSON.parse(original); } catch { return subaccount; }
  }
  if (!object(settings) || !Object.hasOwn(settings, "dm_threads")) return subaccount;
  const next = { ...settings, dm_threads: Array.isArray(settings.dm_threads)
    ? settings.dm_threads.map(withoutThreadReadPositions) : [] };
  return { ...subaccount, acc_settings: typeof original === "string" ? JSON.stringify(next) : next };
}
