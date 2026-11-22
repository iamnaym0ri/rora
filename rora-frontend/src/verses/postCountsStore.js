import { COUNT_ACTIONS, hasPostCounts, validatedPostCounts, validPostCount } from '../main/feed/postCounts.js';
import { mainPostCountId } from '../main/profileLibrary/profilePostCounts.js';
import { COVERED_COUNTS_POLL_MS } from './verseStatsCoverage.js';

// This store accepts canonical post IDs only. Seed assets, Verse IDs and native
// work coordinates must never be passed to the Main post-count endpoint.
export function versePostCountId(item) {
  if (!item || item.entityKind === 'seed_asset' || item.seedAssetId) return null;
  return mainPostCountId(item.id);
}

// 2.2.17 item 3 (owner): one engagement state per post, shared by every surface
// that shows it (feed tile, post focus, profile viewer), so closing and
// reopening a post can never show "liked but 0".
//
// Each field keeps the value it was last told and a stamp: a serial taken when
// the request that produced it STARTED. A later stamp replaces an earlier one,
// so a fresh read replaces a stale feed value, and a read that started before
// a write finished can never overwrite that write. A value seeded from props
// (stamp 0) only fills an empty field and is dropped when nobody shows the post.
// Optimistic changes are layered on top (pending deltas and the like toggle's
// desired state) and disappear on failure, which is the rollback.
export const COUNT_FIELDS = Object.freeze(['likeCount', 'commentCount', 'shareCount', 'saveCount']);
export const FLAG_FIELDS = Object.freeze(['likedByMe', 'savedByMe']);
const FIELDS = new Set([...COUNT_FIELDS, ...FLAG_FIELDS]);
const READ_FIELDS = Object.keys(COUNT_ACTIONS); // what the counts endpoint owns
const BASELINE = 0;
const IDLE_ROWS = 400;
const validFlag = value => typeof value === 'boolean';
const validField = (field, value) => FLAG_FIELDS.includes(field) ? validFlag(value) : validPostCount(value);

export class PostCountsStore {
  // `covered()`: whether live stats (verse.stats) cover what is shown now (verses/verseStatsCoverage.js).
  constructor(get, current = () => true, covered = () => false) {
    this.get = get; this.current = current; this.covered = covered; this.rows = new Map(); this.listeners = new Map();
    this.pending = new Map(); this.likes = new Map(); this.serial = 0; this.lastRead = -Infinity; this.closed = false;
  }
  live() { return !this.closed && this.current(); }
  // A serial for a request that is about to start; pass it to observe().
  stamp() { return ++this.serial; }
  snapshot(id) { return this.rows.get(id)?.view; }

  row(id) {
    let row = this.rows.get(id);
    if (!row) { row = { fields: {}, view: undefined, confirmed: {} }; this.rows.set(id, row); }
    return row;
  }
  pendingFor(id, field) { return [...(this.pending.get(id) || [])].filter(token => token.field === field); }
  likeBusy(id) { return this.likes.has(id); }
  // Fields an optimistic write owns right now: no read may touch them.
  owned(id, field) {
    return this.pendingFor(id, field).length > 0 || ((field === 'likeCount' || field === 'likedByMe') && this.likeBusy(id));
  }

  render(id) {
    const row = this.rows.get(id);
    if (!row) return;
    const view = {};
    const like = this.likes.get(id);
    const confirmedLiked = row.fields.likedByMe?.value;
    for (const field of COUNT_FIELDS) {
      let value = row.fields[field]?.value;
      if (!validPostCount(value)) continue;
      for (const token of this.pendingFor(id, field)) value += token.delta;
      if (field === 'likeCount' && like?.desired !== undefined && like.desired !== (confirmedLiked === true)) value += like.desired ? 1 : -1;
      view[field] = Math.max(0, value);
    }
    const liked = like?.desired ?? confirmedLiked;
    if (validFlag(liked)) view.likedByMe = liked;
    const saved = row.fields.savedByMe?.value;
    if (validFlag(saved)) view.savedByMe = saved;
    const previous = row.view;
    // Keep the same object while nothing changed (useSyncExternalStore).
    if (previous && Object.keys(previous).length === Object.keys(view).length
      && Object.keys(view).every(key => previous[key] === view[key])) return;
    row.view = view;
  }
  notify(id) {
    if (!this.live()) return;
    this.render(id);
    for (const listener of this.listeners.get(id)?.keys() || []) listener();
  }
  set(id, field, value, stamp) {
    if (!validField(field, value)) return false;
    const row = this.row(id), current = row.fields[field];
    if (current && current.stamp >= stamp) return false;
    row.fields[field] = { value, stamp };
    return true;
  }

  // Server values read at `stamp` (from stamp()). Older or optimistic-owned
  // fields are left alone; returns true when anything visible may have changed.
  observe(id, fields, stamp) {
    id = mainPostCountId(id);
    if (!this.live() || !id || !fields || !(stamp > BASELINE)) return false;
    let changed = false;
    for (const [field, value] of Object.entries(fields)) {
      if (!FIELDS.has(field) || this.owned(id, field)) continue;
      changed = this.set(id, field, value, stamp) || changed;
    }
    if (changed) this.notify(id);
    else if (!this.listeners.has(id)) this.prune();
    return changed;
  }

  // Seeds empty fields from props and listens. `visible` gates count reads.
  watch(id, listener, visible = () => false, baselines = {}) {
    id = mainPostCountId(id);
    if (!id) return () => {};
    let seeded = false;
    if (this.live()) for (const [field, value] of Object.entries(baselines || {})) {
      if (FIELDS.has(field) && !this.rows.get(id)?.fields[field]) seeded = this.set(id, field, value, BASELINE) || seeded;
    }
    if (seeded || !this.rows.get(id)?.view) this.render(id);
    if (!this.listeners.has(id)) this.listeners.set(id, new Map());
    this.listeners.get(id).set(listener, visible);
    return () => {
      const listeners = this.listeners.get(id); listeners?.delete(listener);
      if (listeners?.size) return;
      this.listeners.delete(id);
      // Values nobody stamped were only placeholders for this visit.
      const row = this.rows.get(id);
      if (row) for (const field of Object.keys(row.fields)) if (row.fields[field].stamp === BASELINE) delete row.fields[field];
      if (row && !Object.keys(row.fields).length && !this.pending.has(id) && !this.likeBusy(id)) this.rows.delete(id);
      else if (row) this.render(id);
      this.prune();
    };
  }
  subscribe(id, field, baseline, listener, visible) {
    if (!mainPostCountId(id) || !FIELDS.has(field)) return () => {};
    return this.watch(id, listener, visible, { [field]: baseline });
  }
  prune() {
    if (this.rows.size <= IDLE_ROWS) return;
    for (const id of this.rows.keys()) {
      if (this.rows.size <= IDLE_ROWS * 0.8) break;
      if (!this.listeners.has(id) && !this.pending.has(id) && !this.likeBusy(id)) this.rows.delete(id);
    }
  }

  // Optimistic count change: shown at once, removed again unless settled.
  begin(id, field, delta = 0) {
    id = mainPostCountId(id);
    if (!this.live() || !id || !FIELDS.has(field)) return null;
    const token = { store: this, id, field, delta: Number(delta) || 0, serial: this.stamp() };
    this.row(id);
    if (!this.pending.has(id)) this.pending.set(id, new Set());
    this.pending.get(id).add(token);
    if (token.delta) this.notify(id);
    return token;
  }
  // `value`: the server's total, if it sent one. Otherwise `applied` says the
  // write took effect (the delta becomes part of the confirmed value) or not
  // (held, refused, failed: the delta simply disappears).
  settle(token, { value, applied = false } = {}) {
    if (!token || token.store !== this || !this.pending.get(token.id)?.delete(token)) return;
    const { id, field } = token;
    if (!this.pending.get(id).size) this.pending.delete(id);
    if (!this.live()) return;
    const row = this.row(id);
    const stamp = this.stamp();
    // A response that started before a newer, already-settled write is stale.
    if (validField(field, value)) {
      if ((row.confirmed[field] || 0) < token.serial) {
        row.confirmed[field] = token.serial;
        row.fields[field] = { value, stamp };
      }
    } else if (applied && token.delta && validPostCount(row.fields[field]?.value)) {
      row.fields[field] = { value: Math.max(0, row.fields[field].value + token.delta), stamp };
    }
    this.notify(id);
    if (!this.listeners.has(id) && !this.pending.has(id) && !this.likeBusy(id)) this.prune();
  }
  // The legacy mutation endpoints: same response contracts as before.
  finish(token, data) {
    if (!token) return;
    const { id, field } = token;
    let value = hasPostCounts(data) ? validatedPostCounts(data.counts, id)?.[field]
      : field === 'likeCount' ? data?.payload?.like_count ?? data?.like_count ?? data?.likeCount : undefined;
    if (!validPostCount(value)) value = undefined;
    // Never turn an unavailable total into a zero; a held comment adds nothing.
    const applied = value === undefined && data !== undefined && data?.held !== true && !hasPostCounts(data) && field === 'commentCount';
    this.settle(token, { value, applied });
  }

  // Like is a server toggle. Taps only move the desired state; one request is
  // in flight at a time and another follows only if the server's answer
  // differs from what the person wants by then. Failure drops the desired
  // state, so the heart and count return to the last confirmed values.
  toggleLike(id, send, { want } = {}) {
    id = mainPostCountId(id);
    if (!this.live() || !id || typeof send !== 'function') return Promise.resolve({ ok: false });
    const row = this.row(id);
    let op = this.likes.get(id);
    const shown = op?.desired ?? row.fields.likedByMe?.value === true;
    const desired = typeof want === 'boolean' ? want : !shown;
    if (!op) {
      if (desired === (row.fields.likedByMe?.value === true) && validFlag(row.fields.likedByMe?.value)) return Promise.resolve({ ok: true, liked: desired });
      op = { desired }; this.likes.set(id, op);
      op.done = this.runLike(id, send, op);
    } else op.desired = desired;
    this.notify(id);
    return op.done;
  }
  async runLike(id, send, op) {
    let rounds = 0;
    try {
      for (;;) {
        const row = this.row(id);
        const confirmed = row.fields.likedByMe?.value;
        if (rounds > 0 && op.desired === (confirmed === true)) return { ok: true, liked: op.desired };
        if (rounds >= 3) return { ok: true, liked: confirmed === true };
        rounds++;
        const response = await send();
        if (!this.live()) return { ok: false };
        const data = response?.data, payload = data?.payload || data || {};
        const before = row.fields.likedByMe?.value === true;
        const liked = typeof payload.liked === 'boolean' ? payload.liked : !before;
        const count = acknowledgedVerseLikeCount(data, id, undefined);
        // Stamped on arrival: any read that started before it is older.
        const stamp = this.stamp();
        row.fields.likedByMe = { value: liked, stamp };
        if (validPostCount(count)) row.fields.likeCount = { value: count, stamp };
        else if (liked !== before && validPostCount(row.fields.likeCount?.value)) row.fields.likeCount = { value: Math.max(0, row.fields.likeCount.value + (liked ? 1 : -1)), stamp };
        this.notify(id);
      }
    } catch (error) {
      return { ok: false, error };
    } finally {
      if (this.likes.get(id) === op) this.likes.delete(id);
      this.notify(id);
    }
  }

  visibleIds() {
    return [...this.listeners].filter(([, listeners]) => [...listeners.values()].some(visible => visible?.())).map(([id]) => id);
  }
  // `reason`: 'interval' (the 30 s timer), or what asked for a read now: 'subscribe', 'resync', 'resume', 'focus',
  // 'visibilitychange'. Refinement list 03 part 2: while live stats cover what is shown, the timer is only a fallback,
  // at most every COVERED_COUNTS_POLL_MS; every other reason reads (at most every 5 s, as before).
  async read(now = Date.now(), { reason = 'interval' } = {}) {
    if (!this.live() || this.running || now - this.lastRead < 5000) return;
    if (reason === 'interval' && now - this.lastRead < COVERED_COUNTS_POLL_MS) {
      let covered = false;
      try { covered = this.covered() === true; } catch { covered = false; }
      if (covered) return;
    }
    const ids = this.visibleIds(); if (!ids.length) return;
    this.running = true; this.lastRead = now; const controller = new AbortController(); this.controller = controller;
    try {
      for (let index = 0; index < ids.length && this.live(); index += 50) {
        const visible = new Set(this.visibleIds()), batch = ids.slice(index, index + 50).filter(id => visible.has(id));
        if (!batch.length) continue;
        const stamp = this.stamp();
        const response = await this.get('/rora/main/content/counts', { params: { postIds: batch.join(',') }, signal: controller.signal, timeout: 15000 });
        if (!this.live()) return;
        const items = response?.data?.items;
        if (!Array.isArray(items) || new Set(items.map(item => item?.postId)).size !== items.length) continue;
        const stillVisible = new Set(this.visibleIds());
        for (const item of items) {
          const id = item?.postId, counts = validatedPostCounts(item?.counts, id);
          if (!counts || !batch.includes(id) || !stillVisible.has(id)) continue;
          this.observe(id, Object.fromEntries(READ_FIELDS.map(field => [field, counts[field]])), stamp);
        }
      }
    } catch { /* Optional, quiet totals: retain last known values and all authority. */ }
    finally { this.running = false; }
  }
  dispose() { this.closed = true; this.controller?.abort(); this.listeners.clear(); this.rows.clear(); this.pending.clear(); this.likes.clear(); }
}

export function acknowledgedVerseLikeCount(data, id, previous) {
  if (hasPostCounts(data)) return validatedPostCounts(data.counts, mainPostCountId(id))?.likeCount ?? previous;
  const value = data?.payload?.like_count ?? data?.like_count ?? data?.likeCount;
  return validPostCount(value) ? value : previous;
}

// The engagement a post payload actually carries (absent stays absent, so an
// unknown never becomes a confirmed zero or "not liked").
export function postEngagementFields(raw) {
  if (!raw || typeof raw !== 'object') return {};
  const pick = (...values) => values.find(value => value !== undefined && value !== null);
  const count = value => { const number = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value; return validPostCount(number) ? number : undefined; };
  const fields = {
    likeCount: count(pick(raw.likeCount, raw.like_count, raw.stats?.likeCount)),
    commentCount: count(pick(raw.commentCount, raw.comment_count, raw.stats?.commentCount)),
    saveCount: count(pick(raw.saveCount, raw.save_count)),
    likedByMe: pick(raw.likedByMe, raw.liked_by_me),
    savedByMe: pick(raw.savedByMe, raw.saved_by_me),
  };
  return Object.fromEntries(Object.entries(fields).filter(([field, value]) => validField(field, value)));
}
