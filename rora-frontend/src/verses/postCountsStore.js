import { hasPostCounts, validatedPostCounts, validPostCount } from '../main/feed/postCounts.js';
import { mainPostCountId } from '../main/profileLibrary/profilePostCounts.js';

// This store accepts canonical post IDs only. Seed assets, Verse IDs and native
// work coordinates must never be passed to the Main post-count endpoint.
export function versePostCountId(item) {
  if (!item || item.entityKind === 'seed_asset' || item.seedAssetId) return null;
  return mainPostCountId(item.id);
}

export class PostCountsStore {
  constructor(get, current = () => true) {
    this.get = get; this.current = current; this.rows = new Map(); this.listeners = new Map();
    this.epochs = new Map(); this.serial = 0; this.latest = new Map(); this.versions = new Map(); this.pending = new Map(); this.lastRead = -Infinity; this.closed = false;
  }
  live() { return !this.closed && this.current(); }
  snapshot(id) { return this.rows.get(id); }
  publish(id, fields) {
    if (!this.live()) return;
    this.rows.set(id, { ...this.rows.get(id), ...fields });
    for (const listener of this.listeners.get(id)?.keys() || []) listener();
  }
  subscribe(id, field, baseline, listener, visible) {
    if (!mainPostCountId(id) || !['likeCount', 'commentCount', 'shareCount'].includes(field)) return () => {};
    if (validPostCount(baseline) && this.rows.get(id)?.[field] == null) this.publish(id, { [field]: baseline });
    if (!this.listeners.has(id)) this.listeners.set(id, new Map());
    this.listeners.get(id).set(listener, visible);
    return () => {
      const listeners = this.listeners.get(id); listeners?.delete(listener);
      if (!listeners?.size) {
        this.listeners.delete(id); this.epochs.set(id, (this.epochs.get(id) || 0) + 1);
        // An old read may not update a fresh visit of the same post.
        for (const field of ['likeCount', 'commentCount', 'shareCount']) this.advance(id, field);
        if (!this.pending.has(id)) this.rows.delete(id);
      }
    };
  }
  advance(id, field) { const key = `${id}:${field}`; this.versions.set(key, (this.versions.get(key) || 0) + 1); }
  begin(id, field, delta = 0) {
    id = mainPostCountId(id);
    if (!this.live() || !id) return null;
    this.advance(id, field);
    const serial = ++this.serial; this.latest.set(`${id}:${field}`, serial);
    const token = { store: this, id, field, delta, serial, epoch: this.epochs.get(id) || 0, prior: this.snapshot(id)?.[field] };
    if (!this.pending.has(id)) this.pending.set(id, new Set());
    this.pending.get(id).add(token); return token;
  }
  finish(token, data) {
    if (!token || token.store !== this || !this.pending.get(token.id)?.delete(token)) return;
    const { id, field } = token;
    this.advance(id, field);
    if (!this.pending.get(id).size) this.pending.delete(id);
    if (!this.live() || token.epoch !== (this.epochs.get(id) || 0) || this.latest.get(`${id}:${field}`) !== token.serial) return;
    let value = hasPostCounts(data) ? validatedPostCounts(data.counts, id)?.[field]
      : field === 'likeCount' ? data?.payload?.like_count ?? data?.like_count ?? data?.likeCount : undefined;
    // Never turn an unavailable total into the optimistic value or a zero.
    if (!validPostCount(value)) value = data !== undefined && data?.held !== true && !hasPostCounts(data) && field === 'commentCount' && validPostCount(token.prior)
      ? Math.max(0, token.prior + token.delta) : token.prior;
    if (validPostCount(value) && this.listeners.has(id)) this.publish(id, { [field]: value });
    if (!this.listeners.has(id) && !this.pending.has(id)) this.rows.delete(id);
  }
  visibleIds() {
    return [...this.listeners].filter(([, listeners]) => [...listeners.values()].some(visible => visible())).map(([id]) => id);
  }
  async read(now = Date.now()) {
    if (!this.live() || this.running || now - this.lastRead < 5000) return;
    const ids = this.visibleIds(); if (!ids.length) return;
    this.running = true; this.lastRead = now; const controller = new AbortController(); this.controller = controller;
    const versions = new Map(this.versions);
    try {
      for (let index = 0; index < ids.length && this.live(); index += 50) {
        const visible = new Set(this.visibleIds()), batch = ids.slice(index, index + 50).filter(id => visible.has(id));
        if (!batch.length) continue;
        const response = await this.get('/rora/main/content/counts', { params: { postIds: batch.join(',') }, signal: controller.signal, timeout: 15000 });
        if (!this.live()) return;
        const items = response?.data?.items;
        if (!Array.isArray(items) || new Set(items.map(item => item?.postId)).size !== items.length) continue;
        const stillVisible = new Set(this.visibleIds());
        for (const item of items) {
          const id = item?.postId, counts = validatedPostCounts(item?.counts, id);
          if (!counts || !batch.includes(id) || !stillVisible.has(id)) continue;
          const fields = {};
          for (const field of ['likeCount', 'commentCount', 'shareCount']) {
            const key = `${id}:${field}`;
            if ([...(this.pending.get(id) || [])].some(token => token.field === field)
              || (this.versions.get(key) || 0) !== (versions.get(key) || 0)) continue;
            fields[field] = counts[field]; this.advance(id, field);
          }
          if (Object.keys(fields).length) this.publish(id, fields);
        }
      }
    } catch { /* Optional, quiet totals: retain last known values and all authority. */ }
    finally { this.running = false; }
  }
  dispose() { this.closed = true; this.controller?.abort(); this.listeners.clear(); this.rows.clear(); this.pending.clear(); }
}

export function acknowledgedVerseLikeCount(data, id, previous) {
  if (hasPostCounts(data)) return validatedPostCounts(data.counts, mainPostCountId(id))?.likeCount ?? previous;
  const value = data?.payload?.like_count ?? data?.like_count ?? data?.likeCount;
  return validPostCount(value) ? value : previous;
}
