import test from 'node:test';
import assert from 'node:assert/strict';
import { createPublishedPostLifetime } from './publishedPostLifetime.js';
import { retainPublishedPost, publishedPostKey } from './publishedPostRecovery.js';
import { readPublishedPost, readPublishedPostProjection } from './publishedPostReads.js';
import { createRecoveryStore } from './recoveryStore.js';
import { createSessionBoundary } from './sessionBoundary.js';
import { createPostingJobs } from './postingJobs.js';
import { createAuthoredPosts } from '../verses/authoredPosts.js';
const scope = { account: 30, verseId: 77, persona: 12 };
const id = '00000000-0000-4000-8000-000000000001';
const record = { kind: 'post', scope: 'aesthetic:1:77:new', id, postId: '501', verseId: 77, personaId: 12,
  target: { kind: 'verse_post', verseType: 'aesthetics', verseId: 77 }, items: [{ slot: 0, source: { name: 'shape.png', size: 1, type: 'image/png', lastModified: 1, sha256: 'a'.repeat(64) } }],
  draftSnapshot: JSON.stringify({ caption: 'original shapes', files: [{ name: 'shape.png' }] }) };
const tick = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
async function fixture() {
  let disk, state = 'posted', reads = 0, visible = true, flush = true;
  const boundary = createSessionBoundary(); boundary.reset(30);
  const store = createRecoveryStore({ storage: { getItem: () => disk, setItem: (_, v) => { disk = v; }, flush: async () => flush } });
  const successes = [], settled = [], timers = new Set();
  const jobs = createPostingJobs({ boundary, onPosted: () => successes.push(true) });
  let reader = async () => { reads++; return state; };
  const lifetime = createPublishedPostLifetime({ store, boundary, jobs, read: (...args) => reader(...args),
    settle: (...args) => settled.push(args), visible: () => visible,
    schedule: fn => { timers.add(fn); return fn; }, cancel: fn => timers.delete(fn) });
  await retainPublishedPost(store, 30, record);
  const key = publishedPostKey(record.scope, id);
  return { store, boundary, jobs, lifetime, key, successes, settled, timers,
    state: v => { state = v; }, reader: fn => { reader = fn; }, visible: v => { visible = v; }, flush: v => { flush = v; },
    reads: () => reads, row: () => store.get(30, key),
    watch: async (s = scope) => { const off = lifetime.watch(s); await tick(); return off; },
    refresh: async () => { await lifetime.refresh(); await tick(); } };
}
for (const outcome of ['removed', 'unavailable']) test(`acknowledged -> ${outcome}: exact record survives; dismiss is durable; retry is read only`, async () => {
  const h = await fixture(); const off = await h.watch();
  assert.equal(h.jobs.snapshot().length, 0);
  h.state(outcome); await h.refresh();
  assert.equal(h.row().state, outcome); assert.equal(h.row().draftSnapshot, record.draftSnapshot);
  assert.equal(h.jobs.snapshot().length, 1); assert.equal(h.settled[0][2].id, '501');
  await h.jobs.retry(`30:${h.key}`); assert.equal(h.jobs.snapshot().length, 1); assert.equal(h.successes.length, 0);
  h.jobs.dismiss(`30:${h.key}`); off(); await h.watch();
  assert.equal(h.jobs.snapshot().length, 0); assert.equal(h.row().dismissed, outcome);
});
test('new active Verse/persona/account, hidden page, or departed scope cannot read or accept a late result', async () => {
  for (const s of [{ ...scope, verseId: 78 }, { ...scope, persona: 13 }, { ...scope, account: 28 }]) {
    const h = await fixture(); await h.watch(s); assert.equal(h.reads(), 0);
  }
  for (const departure of ['scope', 'account', 'hidden']) {
    const h = await fixture(), pending = deferred(); h.reader(() => pending.promise);
    const off = await h.watch();
    if (departure === 'scope') off(); else if (departure === 'account') h.boundary.reset(28); else h.visible(false);
    pending.resolve('removed'); await tick(); assert.equal(h.row().state, 'posted'); assert.equal(h.jobs.snapshot().length, 0);
  }
});
test('unknown refresh keeps normal author presentation; cache loss shows unknown, never claims removal', async () => {
  const h = await fixture(); await h.watch(); h.state('unknown'); await h.refresh();
  assert.equal(h.row().state, 'posted'); assert.equal(h.jobs.snapshot().length, 0);
  await h.lifetime.cacheRetired({ coordinate: scope, post: { composerOperationId: id }, reason: 'expired' });
  assert.equal(h.row().state, 'unknown'); assert.match(h.jobs.snapshot()[0].message, /could not be loaded/);
  await h.jobs.retry(`30:${h.key}`); assert.equal(h.jobs.snapshot().length, 1);
  h.state('posted'); await h.jobs.retry(`30:${h.key}`); assert.equal(h.jobs.snapshot().length, 0); assert.equal(h.successes.length, 0);
});
test('later terminal change still appears after unknown was dismissed; old posted result never erases terminal', async () => {
  const h = await fixture(); await h.watch();
  await h.lifetime.cacheRetired({ coordinate: scope, post: { composerOperationId: id }, reason: 'evicted' });
  h.jobs.dismiss(`30:${h.key}`); h.state('removed'); await h.refresh();
  assert.equal(h.jobs.snapshot().length, 1); h.state('posted'); await h.jobs.retry(`30:${h.key}`);
  assert.equal(h.row().state, 'removed'); assert.equal(h.jobs.snapshot().length, 1);
});
test('overlapping mounts share a lease; simultaneous explicit retries share one read; no background timer after final unmount', async () => {
  const h = await fixture(), off1 = await h.watch(), off2 = await h.watch({ account: '30', verseId: '77', persona: '12' }); assert.equal(h.timers.size, 1);
  await h.lifetime.cacheRetired({ coordinate: scope, post: { composerOperationId: id }, reason: 'expired' });
  const pending = deferred(); let count = 0; h.reader(() => { count++; return pending.promise; });
  const a = h.jobs.retry(`30:${h.key}`), b = h.jobs.retry(`30:${h.key}`); assert.equal(a, b);
  await tick(); assert.equal(count, 1); pending.resolve('posted'); await a;
  off1(); assert.equal(h.timers.size, 1); off2(); assert.equal(h.timers.size, 0);
});
test('four-record rotating read budget never starves older acknowledgements', async () => {
  const h = await fixture(); for (let n = 2; n <= 10; n++) await retainPublishedPost(h.store, 30, { ...record, id: String(n), postId: String(500 + n) });
  const seen = []; h.reader(async row => { seen.push(row.id); return 'posted'; });
  await h.watch(); assert.equal(seen.length, 4); await h.refresh(); assert.equal(seen.length, 8); await h.refresh();
  assert.equal(new Set(seen).size, 10);
});
test('Restore retains original prose, refuses to overwrite newer draft and cannot resend; account changes deny restoration', async () => {
  const h = await fixture(); await h.watch(); h.state('removed'); await h.refresh();
  h.store.put(30, `draft:${record.scope}`, { caption: 'newer' });
  await assert.rejects(h.lifetime.restore(30, record.scope, id), /Another draft/);
  assert.equal(h.store.get(30, `draft:${record.scope}`).caption, 'newer');
  h.store.remove(30, `draft:${record.scope}`); await h.lifetime.restore(30, record.scope, id);
  assert.equal(h.store.get(30, `draft:${record.scope}`).caption, 'original shapes'); assert.equal(h.row().postId, '501');
  h.boundary.reset(28); await assert.rejects(h.lifetime.restore(30, record.scope, id));
});
test('failed receipt persistence cannot authorize retiring the original; canonical conflicts refuse', async () => {
  const h = await fixture(); h.flush(false); await assert.rejects(retainPublishedPost(h.store, 30, { ...record, id: 'second' }));
  h.flush(true); await assert.rejects(retainPublishedPost(h.store, 30, { ...record, postId: '999' }));
  assert.equal(h.row().postId, '501');
});
test('author cache expiry/eviction/removal raises an exact-coordinate event; canonical handoff and intentional delete do not', () => {
  const boundary = createSessionBoundary(); boundary.reset(30); let now = 0; const events = [], revoked = [];
  const cache = createAuthoredPosts({ boundary, now: () => now, limit: 1, url: { createObjectURL: () => 'blob:shapes', revokeObjectURL: x => revoked.push(x) } });
  cache.onRetired(e => events.push(e));
  const add = n => cache.remember(scope, { id: n, composerOperationId: id, media: [{ file: new Blob(['shapes']) }] });
  add('501'); now = 600001; cache.read(scope); assert.equal(events[0].reason, 'expired'); assert.deepEqual(events[0].coordinate, scope);
  add('501'); add('502'); assert.equal(events[1].reason, 'evicted');
  now += 600001; cache.merge(scope, [{ id: '502', media: [] }]); assert.equal(events.length, 2);
  add('501'); cache.forget(scope, '501'); assert.equal(events.length, 2);
  add('501'); cache.merge(scope, [{ id: '501', moderation: { viewerVisibility: 'removed_notice' } }]);
  assert.equal(events[2].reason, 'removed'); assert.equal(revoked.length, 5);
});
test('a stale list response cannot replace the terminal receipt projection', () => {
  const boundary = createSessionBoundary(); boundary.reset(30); const cache = createAuthoredPosts({ boundary });
  cache.remember(scope, { id: '501', composerOperationId: id, caption: 'shapes' });
  cache.settle(scope, id, { id: '501', moderation: { viewerVisibility: 'removed_notice' } });
  const row = cache.merge(scope, [{ id: '501', media: [{ url: '/old-media' }] }])[0];
  assert.equal(row.moderation.viewerVisibility, 'removed_notice'); assert.deepEqual(row.media, []);
});
for (const state of ['posted', 'removed', 'unavailable']) test(`real consumer parser adopts ${state} only for exact acknowledged ID`, async () => {
  const http = { post: async () => ({ data: { contract: 'composer-stage-2026-11-01.3', state: 'consumed', consumer: { state: 'post', post: { id: '501', state } } } }) };
  assert.equal(await readPublishedPost(http, record, 30, () => true), state);
  assert.equal(await readPublishedPost(http, { ...record, postId: '502' }, 30, () => true), 'unknown');
});
for (const response of [{ state: 'absent' }, { state: 'stored' }, { state: 'published', reconciliationRequired: true },
  { contract: 'foreign', state: 'consumed', consumer: { state: 'post', post: { id: '501', state: 'removed' } } }]) {
  test(`acknowledged image ${JSON.stringify(response)} never permits another create`, async () => {
    const http = { post: async path => { assert.match(path, /\/status$/); return { data: { contract: 'composer-stage-2026-11-01.3', ...response } }; } };
    assert.equal(await readPublishedPost(http, record, 30, () => true), 'unknown');
  });
}
for (const status of [401, 403, 404, 410, 503]) test(`image status ${status} stays unknown`, async () => {
  assert.equal(await readPublishedPost({ post: async () => { throw { response: { status } }; } }, record, 30, () => true), 'unknown');
});
test('Showcase uses native work identity; held/rendition failures are ordinary; 404 generic unavailable; denial unknown', async () => {
  const row = { ...record, kind: 'showcase', postId: 'native-work' };
  const http = { get: async path => { assert.equal(path, '/verses/77/showcase/works/native-work'); return { data: { work: { id: 'native-work', image: { kind: 'unavailable', reason: 'media_held' } } } }; } };
  assert.equal(await readPublishedPost(http, row, 30, () => true), 'posted');
  for (const status of [403, 404, 503]) assert.equal(await readPublishedPost({ get: async () => { throw { response: { status } }; } }, row, 30, () => true), status === 404 ? 'unavailable' : 'unknown');
});
test('exact canonical projection read validates parent, author, persona and Verse; no view event is sent', async () => {
  const good = { id: '501', user_id: 30, verse_subaccount_id: 12, verse_id: 77, caption: 'shapes' };
  for (const patch of [{}, { id: '502' }, { user_id: 28 }, { verse_subaccount_id: 13 }, { verse_id: 78 }]) {
    const http = { get: async (path, options) => {
      assert.equal(path, '/verses/feed/item'); assert.deepEqual(options.params, { verseType: 'aesthetics', verseId: 77, postId: '501', relatedLimit: 0 });
      return { data: { post: { ...good, ...patch } } };
    } };
    assert.equal(!!await readPublishedPostProjection(http, record, 30, () => true), !Object.keys(patch).length);
  }
});
test('missing local projection after reload is a visible retained error, even with a committed receipt; hydration resolves it quietly', async () => {
  let disk, projected = false;
  const boundary = createSessionBoundary(); boundary.reset(30);
  const store = createRecoveryStore({ storage: { getItem: () => disk, setItem: (_, x) => { disk = x; } } });
  const successes = [], jobs = createPostingJobs({ boundary, onPosted: () => successes.push(true) });
  await retainPublishedPost(store, 30, record);
  const life = createPublishedPostLifetime({ store, boundary, jobs, read: async () => 'posted', project: async () => projected,
    schedule: () => 1, cancel: () => {} });
  const off = life.watch(scope); await tick();
  assert.match(jobs.snapshot()[0].message, /could not be loaded/);
  projected = true; await jobs.retry(`30:${publishedPostKey(record.scope, id)}`);
  assert.equal(jobs.snapshot().length, 0); assert.equal(successes.length, 0); off();
});
test('readable acknowledgement backups use existing draft retention; observed failures stay non-expiring and pending actions are never evicted', async () => {
  let disk, now = 1;
  const store = createRecoveryStore({ now: () => now, maxRows: 3, storage: { getItem: () => disk, setItem: (_, v) => { disk = v; } } });
  store.put(30, 'pending-send', { id: 'never-evict' }, 'action');
  for (let n = 0; n < 5; n++) await retainPublishedPost(store, 30, { ...record, id: String(n) });
  assert.equal(store.get(30, 'pending-send').id, 'never-evict'); assert.equal(store.entries(30, 'published-post:').length, 2);
  const failed = { ...record, id: 'terminal', state: 'removed' }, key = publishedPostKey(failed.scope, failed.id);
  store.put(30, key, failed, 'action'); now += 8 * 86400000;
  assert.equal(store.get(30, key).draftSnapshot, record.draftSnapshot); assert.equal(store.entries(30, 'published-post:').length, 1);
});
