import { hasPostCounts, validPostCount, validatedPostCounts } from '../feed/postCounts.js';

export function mainPostCountId(value) {
  const id = typeof value === 'number' && Number.isSafeInteger(value) ? String(value) : value;
  return typeof id === 'string' && /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id)) ? id : null;
}

// Totals only. A loaded actor list is not a counter or permission projection.
// Each instance belongs to one account/profile visit; responses cannot cross it.
export function createProfilePostCounts(current = () => true) {
  const owner = {}, listeners = new Set(), versions = new Map(), pending = new Map(), actorReads = new Map(), writes = new Map();
  let state = {};
  const key = (id, field) => `${id}:${field}`;
  const version = k => versions.get(k) || 0;
  const advance = k => versions.set(k, version(k) + 1);
  const publish = next => { state = next; for (const listener of listeners) listener(); };
  const fields = ['likeCount', 'commentCount'];
  return {
    current,
    beginActors(id) {
      const read = { id, owner, revision: writes.get(id) || 0 };
      actorReads.set(id, read); return read;
    },
    latestActors(read) { return current() && read?.owner === owner && actorReads.get(read.id) === read; },
    canApplyActors(read) {
      return this.latestActors(read) && read.revision === (writes.get(read.id) || 0)
        && !fields.some(field => pending.has(key(read.id, field)));
    },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    snapshot: () => state,
    capture: () => ({ owner, versions: new Map(versions) }),
    begin(id, field, fallback) {
      id = mainPostCountId(id);
      if (!current() || !id || !fields.includes(field) || pending.has(key(id, field))) return null;
      const k = key(id, field); advance(k); writes.set(id, (writes.get(id) || 0) + 1);
      const token = { owner, id, field, fallback, version: version(k) };
      pending.set(k, token); return token;
    },
    finish(token, data) {
      if (!token || token.owner !== owner) return false;
      const { id, field } = token, k = key(id, field);
      if (pending.get(k) !== token) return false;
      pending.delete(k); advance(k); writes.set(id, (writes.get(id) || 0) + 1); // Also retire reads begun during this write.
      if (!current()) return false;
      if (data === undefined) return true; // Refusal/network error: no count guess.
      let value;
      if (hasPostCounts(data)) value = validatedPostCounts(data.counts, id)?.[field]
        ?? state[id]?.[field] ?? token.fallback;
      else if (field === 'likeCount') value = data?.payload?.like_count ?? data?.like_count ?? data?.likeCount;
      if (validPostCount(value)) publish({ ...state, [id]: { ...state[id], [field]: value } });
      return true;
    },
    apply(items, snapshot) {
      if (!current() || snapshot?.owner !== owner) return;
      const seen = new Set();
      for (const item of items) {
        if (!mainPostCountId(item?.postId) || seen.has(item.postId)) return;
        seen.add(item.postId);
      }
      const next = { ...state }; let changed = false;
      for (const item of items) {
        const id = item.postId, counts = validatedPostCounts(item.counts, id);
        if (!counts) continue;
        for (const field of fields) {
          const k = key(id, field);
          if (pending.has(k) || version(k) !== (snapshot.versions.get(k) || 0)) continue;
          advance(k); next[id] = { ...next[id], [field]: counts[field] }; changed = true;
        }
      }
      if (changed) publish(next);
    },
  };
}
