// One viewer-scoped source for profile publications and all Verse-card layouts.
export class VerseEngagementStore {
  constructor(client) {
    this.client = client; this.rows = new Map(); this.listeners = new Map();
    this.queue = new Set(); this.uncertain = new Set(); this.closed = false;
  }
  snapshot(id) { return this.rows.get(String(id)) || null; }
  publish(id, state) {
    if (this.closed) return;
    this.rows.set(String(id), state);
    this.listeners.get(String(id))?.forEach(listener => listener());
  }
  subscribe(id, listener) {
    id = String(id);
    if (!this.listeners.has(id)) this.listeners.set(id, new Set());
    this.listeners.get(id).add(listener);
    this.refresh(id);
    return () => { this.listeners.get(id)?.delete(listener); };
  }
  refresh(id) {
    if (this.closed || !/^[1-9]\d*$/.test(String(id))) return;
    this.queue.add(String(id));
    if (this.scheduled) return;
    this.scheduled = true;
    queueMicrotask(() => { this.scheduled = false; const ids = [...this.queue]; this.queue.clear(); void this.read(ids); });
  }
  refreshVisible() { for (const [id, listeners] of this.listeners) if (listeners.size) this.refresh(id); }
  async read(ids) {
    // Requests are serialized so a stale pre-mutation read cannot win a newer read.
    const run = async () => {
      if (this.closed) return;
      for (let start = 0; start < ids.length; start += 50) {
        const batch = ids.slice(start, start + 50);
        try {
          const { data } = await this.client.get('/rora/main/verses/engagement', { params: { ids: batch.join(',') } });
          if (!Array.isArray(data?.items)) throw Error('Invalid engagement response');
          const found = new Map(data.items.map(item => [String(item.verseId), item]));
          for (const id of batch) this.publish(id, { item: found.get(id) || null, error: found.has(id) ? '' : 'This Verse is no longer available.', busy: this.snapshot(id)?.busy || false });
        } catch {
          for (const id of batch) this.publish(id, { item: null, busy: this.snapshot(id)?.busy || false, error: 'Could not load Verse activity.' });
        }
      }
    };
    this.reading = (this.reading || Promise.resolve()).then(run);
    await this.reading;
  }
  async like(id) {
    id = String(id);
    const state = this.snapshot(id);
    if (this.closed || state?.busy || !state?.item?.viewer?.canLike) return;
    this.publish(id, { ...state, busy: true });
    try {
      if (this.uncertain.has(id)) {
        await this.read([id]);
        if (this.snapshot(id)?.error) throw Error('Could not check this like. Try again to check.');
        this.uncertain.delete(id);
        return 'checked';
      }
      this.uncertain.add(id);
      await this.client.post(`/rora/main/verses/${id}/like`);
      this.uncertain.delete(id);
      await this.read([id]);
      return 'updated';
    } catch (error) {
      if ([400, 401, 403, 404, 409, 422, 429].includes(error?.response?.status)) this.uncertain.delete(id);
      throw Error('Could not confirm this like. Tap again to check.', { cause: error });
    } finally { this.publish(id, { ...this.snapshot(id), busy: false }); }
  }
  dispose() { this.closed = true; this.rows.clear(); this.listeners.forEach(rows => rows.forEach(fn => fn())); this.listeners.clear(); }
}
