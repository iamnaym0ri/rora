const verseId = value => /^[1-9]\d{0,9}$/.test(String(value)) ? String(value) : null;
const count = value => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const countFields = ['likeCount', 'commentCount', 'shareCount', 'memberCount'];
const foreground = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';

// One viewer-scoped source for profile publications and all Verse-card layouts.
// These are Verse IDs, never the canonical Main post IDs used by /content/counts.
export class VerseEngagementStore {
  constructor(client) {
    this.client = client; this.rows = new Map(); this.listeners = new Map();
    this.queue = new Map(); this.uncertain = new Set(); this.flights = new Set(); this.closed = false;
    this.versions = new Map(); this.lifetimes = new Map(); this.controllers = new Set(); this.quietAt = new Map();
  }
  snapshot(id) { return this.rows.get(String(id)) || null; }
  advance(id) { this.versions.set(id, (this.versions.get(id) || 0) + 1); }
  publish(id, state) {
    if (this.closed) return;
    this.rows.set(String(id), state);
    this.listeners.get(String(id))?.forEach((_, listener) => listener());
  }
  subscribe(id, listener, visible = () => true) {
    id = verseId(id);
    if (!id || this.closed) return () => {};
    if (!this.listeners.has(id)) this.listeners.set(id, new Map());
    this.listeners.get(id).set(listener, visible);
    this.refresh(id, { quiet: Boolean(this.snapshot(id)?.item) });
    return () => {
      const listeners = this.listeners.get(id);
      listeners?.delete(listener);
      if (!listeners?.size) {
        this.lifetimes.set(id, (this.lifetimes.get(id) || 0) + 1);
        this.queue.delete(id);
        // Keep uncertainty across unmount: it must still be checked, not resent.
      }
    };
  }
  visible(id) { return foreground() && [...(this.listeners.get(id)?.values() || [])].some(visible => visible()); }
  refresh(id, { quiet = false, visibleOnly = false } = {}) {
    id = verseId(id);
    if (this.closed || !id || (visibleOnly && !this.visible(id))) return;
    // Duplicate cards own separate resume/interval listeners. Coalesce them
    // across timer tasks too, without throttling an explicit mutation refresh.
    if (visibleOnly) {
      const last = this.quietAt.get(id), now = Date.now();
      if (last != null && now - last < 5000) return;
      this.quietAt.set(id, now);
    }
    // A comment/share/settings acknowledgement retires an older activity read.
    if (!quiet) this.advance(id);
    const queued = this.queue.get(id);
    this.queue.set(id, { quiet: quiet && (queued?.quiet ?? true), visibleOnly: visibleOnly && (queued?.visibleOnly ?? true) });
    if (this.scheduled) return;
    this.scheduled = true;
    queueMicrotask(() => {
      this.scheduled = false;
      const queue = new Map(this.queue); this.queue.clear();
      if (!this.closed && queue.size) void this.read([...queue.keys()], { policies: queue });
    });
  }
  refreshVisible() {
    for (const id of this.listeners.keys()) this.refresh(id, { quiet: true, visibleOnly: true });
  }
  async read(ids, options = {}) {
    const requested = [...new Set(ids.map(verseId).filter(Boolean))];
    const lifetimes = new Map(requested.map(id => [id, this.lifetimes.get(id)]));
    const results = new Map();
    const run = async () => {
      if (this.closed) return;
      const policy = id => options.policies?.get(id) || options;
      const owned = id => !this.closed && lifetimes.get(id) === this.lifetimes.get(id)
        && (!policy(id).visibleOnly || this.visible(id));
      for (let start = 0; start < requested.length; start += 50) {
        const batch = requested.slice(start, start + 50).filter(owned);
        if (!batch.length) continue;
        const versions = new Map(batch.map(id => [id, this.versions.get(id)]));
        const current = id => owned(id) && versions.get(id) === this.versions.get(id);
        const controller = new AbortController(); this.controllers.add(controller);
        try {
          const { data } = await this.client.get('/rora/main/verses/engagement', {
            params: { ids: batch.join(',') }, signal: controller.signal, timeout: 15000,
          });
          if (!Array.isArray(data?.items)) throw Error('Invalid engagement response');
          const found = new Map();
          for (const item of data.items) {
            const id = verseId(item?.verseId);
            if (!batch.includes(id) || found.has(id) || !item.stats || !item.viewer) throw Error('Invalid engagement response');
            found.set(id, item);
          }
          for (const id of batch) {
            if (!current(id)) continue;
            const previous = this.snapshot(id), item = found.get(id);
            const stats = { ...item?.stats };
            for (const field of countFields) {
              if (!count(stats[field])) {
                if (count(previous?.item?.stats?.[field])) stats[field] = previous.item.stats[field];
                else delete stats[field];
              }
            }
            this.publish(id, { item: item ? { ...item, stats } : null, error: item ? '' : 'This Verse is no longer available.', busy: previous?.busy || false });
            results.set(id, Boolean(item));
          }
        } catch (error) {
          for (const id of batch) {
            if (!current(id)) continue;
            const previous = this.snapshot(id);
            const denied = [401, 403, 404].includes(error?.response?.status);
            this.publish(id, { ...previous, item: denied ? null : previous?.item || null, busy: previous?.busy || false,
              error: denied ? 'This Verse is no longer available.' : policy(id).quiet && previous?.item ? previous.error : 'Could not load Verse activity.' });
          }
        } finally { this.controllers.delete(controller); }
      }
    };
    // Serial, bounded reads; mutation generations also invalidate reads already in flight.
    this.reading = (this.reading || Promise.resolve()).then(run);
    await this.reading;
    return results;
  }
  async like(id) {
    id = verseId(id);
    const state = this.snapshot(id);
    if (this.closed || !id || this.flights.has(id) || state?.busy || !state?.item?.viewer?.canLike) return;
    const lifetime = this.lifetimes.get(id);
    const owned = () => !this.closed && lifetime === this.lifetimes.get(id);
    this.flights.add(id);
    this.advance(id);
    this.publish(id, { ...state, busy: true });
    try {
      if (this.uncertain.has(id)) {
        const checked = await this.read([id]);
        if (!owned()) return;
        if (!checked.get(id)) throw Error('Could not check this like. Try again to check.');
        this.uncertain.delete(id);
        return 'checked';
      }
      this.uncertain.add(id);
      const response = await this.client.post(`/rora/main/verses/${id}/like`);
      this.uncertain.delete(id);
      if (!owned()) return;
      this.advance(id);
      const latest = this.snapshot(id), stats = { ...latest?.item?.stats };
      if (typeof response?.data?.liked === 'boolean') stats.viewerLiked = response.data.liked;
      if (count(response?.data?.likeCount)) stats.likeCount = response.data.likeCount;
      if (latest?.item) this.publish(id, { ...latest, item: { ...latest.item, stats } });
      await this.read([id], { quiet: true });
      return owned() ? 'updated' : undefined;
    } catch (error) {
      if ([400, 401, 403, 404, 409, 422, 429].includes(error?.response?.status)) this.uncertain.delete(id);
      if (!owned()) return;
      throw Error('Could not confirm this like. Tap again to check.', { cause: error });
    } finally {
      this.flights.delete(id);
      // Only release the flight, never apply the departed view's response.
      this.publish(id, { ...this.snapshot(id), busy: false });
      if (!owned() && !this.closed && this.listeners.get(id)?.size) this.refresh(id, { quiet: true });
    }
  }
  dispose() {
    this.closed = true; this.queue.clear(); this.quietAt.clear(); this.controllers.forEach(controller => controller.abort());
    this.controllers.clear(); this.rows.clear();
    this.listeners.forEach(rows => rows.forEach((_, fn) => fn())); this.listeners.clear();
  }
}
