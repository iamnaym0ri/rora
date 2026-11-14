const verseId = value => /^[1-9]\d{0,9}$/.test(String(value)) ? String(value) : null;
const count = value => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const countFields = ['likeCount', 'commentCount', 'shareCount', 'memberCount'];
const foreground = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';

// One viewer-scoped source for profile publications and all Verse-card layouts.
// These are Verse IDs, never the canonical Main post IDs used by /content/counts.
export class VerseEngagementStore {
  constructor(client) {
    this.client = client; this.rows = new Map(); this.listeners = new Map();
    this.queue = new Map(); this.uncertain = new Set(); this.closed = false;
    this.versions = new Map(); this.lifetimes = new Map(); this.controllers = new Set(); this.quietAt = new Map();
    this.likeOps = new Map();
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
            // A like the person is still making keeps showing over a read (unless the read is its own check).
            const op = this.likeOps.get(id);
            if (op && !op.checking && previous?.item) {
              stats.viewerLiked = previous.item.stats?.viewerLiked;
              if (count(previous.item.stats?.likeCount)) stats.likeCount = previous.item.stats.likeCount;
            }
            this.publish(id, { item: item ? { ...item, stats } : null, error: item ? '' : 'This Verse is no longer available.', busy: false, pop: previous?.pop || 0 });
            results.set(id, Boolean(item));
          }
        } catch (error) {
          for (const id of batch) {
            if (!current(id)) continue;
            const previous = this.snapshot(id);
            const denied = [401, 403, 404].includes(error?.response?.status);
            this.publish(id, { ...previous, item: denied ? null : previous?.item || null, busy: false,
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
  // Release 2.2.18 (owner item 21): a Verse like answers at once, as the Aesthetic heart does
  // (verses/postCountsStore.js toggleLike). A tap moves the wanted state and the card shows it straight away, heart
  // and count; the button is never disabled. One request is in flight at a time and another follows only if the
  // person changed their mind meanwhile. A failure returns the card to the server's last answer. A request whose
  // answer was lost is checked by a read the next time, never sent again blind. `want: true` (a double tap) only
  // ever likes. Every like (even of a Verse already liked) bumps `pop`, which the heart animates on.
  like(id, { want } = {}) {
    id = verseId(id);
    const state = this.snapshot(id);
    if (this.closed || !id || !state?.item?.viewer?.canLike) return Promise.resolve();
    let op = this.likeOps.get(id);
    // A like started by a view that has since gone is not this view's to change: its answer is not applied here
    // and a read follows it (runLike). A tap meanwhile waits for it rather than sending a second toggle.
    if (op && op.lifetime !== this.lifetimes.get(id)) return op.done.then(() => undefined, () => undefined);
    const shown = op ? op.desired : state.item.stats?.viewerLiked === true;
    const desired = typeof want === 'boolean' ? want : !shown;
    if (!op) {
      const confirmed = { liked: state.item.stats?.viewerLiked === true, count: state.item.stats?.likeCount };
      if (desired === confirmed.liked && !this.uncertain.has(id)) {
        if (desired) this.publish(id, { ...state, pop: (state.pop || 0) + 1 });
        return Promise.resolve('unchanged');
      }
      op = { desired, confirmed, original: confirmed, lifetime: this.lifetimes.get(id) };
      this.likeOps.set(id, op);
      this.showLike(id, op, desired);
      op.done = this.runLike(id, op);
    } else {
      op.desired = desired;
      this.showLike(id, op, desired);
    }
    return op.done;
  }
  showLike(id, op, pop = false) {
    const state = this.snapshot(id);
    if (!state?.item) return;
    const { liked, count: base } = op.confirmed;
    const stats = { ...state.item.stats, viewerLiked: op.desired };
    if (count(base)) stats.likeCount = Math.max(0, base + (op.desired === liked ? 0 : op.desired ? 1 : -1));
    this.publish(id, { ...state, item: { ...state.item, stats }, busy: false, pop: (state.pop || 0) + (pop ? 1 : 0) });
  }
  async runLike(id, op) {
    const owned = () => !this.closed && op.lifetime === this.lifetimes.get(id);
    let posts = 0, rounds = 0;
    const settle = () => { if (this.likeOps.get(id) === op) this.likeOps.delete(id); };
    // The view that tapped has gone: never apply its answer, put back what it showed before the tap, and let a
    // view mounted since read the truth.
    const departed = () => {
      settle();
      if (this.closed) return undefined;
      op.desired = op.original.liked; op.confirmed = op.original;
      this.showLike(id, op);
      if (this.listeners.get(id)?.size) this.refresh(id, { quiet: true });
      return undefined;
    };
    try {
      if (this.uncertain.has(id)) {
        op.checking = true;
        const checked = await this.read([id]);
        op.checking = false;
        if (!owned()) return departed();
        if (!checked.get(id)) throw Error('Could not check this like. Try again to check.');
        this.uncertain.delete(id);
        const fresh = this.snapshot(id)?.item?.stats || {};
        op.confirmed = { liked: fresh.viewerLiked === true, count: fresh.likeCount };
        this.showLike(id, op);
      }
      while (op.desired !== op.confirmed.liked && rounds < 3) {
        rounds++;
        // Retire any read already in flight: it started before this answer.
        this.advance(id);
        this.uncertain.add(id);
        const response = await this.client.post(`/rora/main/verses/${id}/like`);
        this.uncertain.delete(id);
        posts++;
        if (!owned()) return departed();
        this.advance(id);
        const base = op.confirmed;
        const liked = typeof response?.data?.liked === 'boolean' ? response.data.liked : !base.liked;
        const next = count(response?.data?.likeCount) ? response.data.likeCount
          : count(base.count) ? Math.max(0, base.count + (liked === base.liked ? 0 : liked ? 1 : -1)) : base.count;
        op.confirmed = { liked, count: next };
        this.showLike(id, op);
      }
    } catch (error) {
      op.checking = false;
      if ([400, 401, 403, 404, 409, 422, 429].includes(error?.response?.status)) this.uncertain.delete(id);
      if (!owned()) return departed();
      settle();
      op.desired = op.confirmed.liked;
      this.showLike(id, op);
      throw Error('Could not confirm this like. Tap again to check.', { cause: error });
    }
    if (!owned()) return departed();
    settle();
    if (op.desired !== op.confirmed.liked) { op.desired = op.confirmed.liked; this.showLike(id, op); }
    if (posts) await this.read([id], { quiet: true });
    return owned() ? (posts ? 'updated' : 'checked') : undefined;
  }
  dispose() {
    this.closed = true; this.queue.clear(); this.quietAt.clear(); this.likeOps.clear(); this.controllers.forEach(controller => controller.abort());
    this.controllers.clear(); this.rows.clear();
    this.listeners.forEach(rows => rows.forEach((_, fn) => fn())); this.listeners.clear();
  }
}
