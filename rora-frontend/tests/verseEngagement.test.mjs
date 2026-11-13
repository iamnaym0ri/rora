import test from 'node:test';
import assert from 'node:assert/strict';
import { VerseEngagementStore } from '../src/main/engagement/verseEngagementStore.js';
import { recordExternalVerseTap } from '../src/main/engagement/externalTap.js';
import { inboxActor, normalizeLegacyPage } from '../src/main/inbox/inboxRows.js';
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
const item = id => ({ verseId: Number(id), stats: { likeCount: 3, viewerLiked: false }, viewer: { canLike: true, commentAccess: 'read_only' } });

test('simultaneously mounted duplicate cards share batched reads, capped at 50', async () => {
  const reads = [];
  const store = new VerseEngagementStore({ get: async (_, { params }) => { reads.push(params.ids.split(',')); return { data: { items: params.ids.split(',').map(item) } }; } });
  for (let id = 1; id <= 61; id++) { store.subscribe(id, () => {}); store.subscribe(id, () => {}); }
  await tick(); await store.reading;
  assert.deepEqual(reads.map(batch => batch.length), [50, 11]);
  assert.equal(store.snapshot(61).item.viewer.commentAccess, 'read_only');
});
test('one like flight, authoritative counts, uncertain toggle is checked without resending', async () => {
  let posts = 0, fail = true, liked = false;
  const store = new VerseEngagementStore({ get: async () => ({ data: { items: [{ ...item(7), stats: { likeCount: liked ? 4 : 3, viewerLiked: liked } }] } }),
    post: async () => { posts++; liked = true; if (fail) throw Error('lost response'); } });
  await store.read(['7']);
  await assert.rejects(store.like(7), /Tap again to check/);
  fail = false;
  assert.equal(await store.like(7), 'checked');
  assert.equal(posts, 1); assert.equal(store.snapshot(7).item.stats.likeCount, 4);
});
// Release 2.2.18 (owner item 21): a second tap while the first is in flight is the person changing their mind (the
// Aesthetic heart's rule), no longer a duplicate to drop: one more request follows, never a third.
test('a second tap in flight is a change of mind (one more request); vanished/private cards discard stale permissions', async () => {
  let release, available = true, posts = 0, liked = false;
  const store = new VerseEngagementStore({ get: async () => ({ data: { items: available ? [{ ...item(8), stats: { likeCount: liked ? 4 : 3, viewerLiked: liked } }] : [] } }),
    post: async () => { posts++; if (posts === 1) await new Promise(resolve => release = resolve); liked = !liked; return { data: { liked, likeCount: liked ? 4 : 3 } }; } });
  await store.read(['8']); const first = store.like(8); const second = store.like(8);
  assert.equal(first, second); assert.equal(store.snapshot(8).item.stats.viewerLiked, false); assert.equal(store.snapshot(8).item.stats.likeCount, 3);
  available = false; release(); await first;
  assert.equal(posts, 2);
  assert.equal(store.snapshot(8).item, null); assert.match(store.snapshot(8).error, /no longer available/);
});
test('disposed account never accepts late data', async () => {
  let release;
  const store = new VerseEngagementStore({ get: async () => new Promise(resolve => release = resolve) });
  const reading = store.read(['9']); await tick(); store.dispose(); release({ data: { items: [item(9)] } }); await reading;
  assert.equal(store.snapshot(9), null);
});
test('all six external taps send exactly one counter request each; failed counts never retry', async () => {
  const calls = []; const client = { post: async (...args) => { calls.push(args); throw Error('lost response'); } };
  for (const action of ['copy','share','instagram','tiktok','x','discord']) await assert.rejects(recordExternalVerseTap(client, 88, action));
  assert.equal(calls.length, 6);
  assert.deepEqual(calls.map(call => call[1].channel), ['copy_link','share_to','instagram','tiktok','x','discord']);
  assert(calls.every(call => call[1].contentType === 'verse' && call[1].contentId === '88'));
});
test('anonymous inbox identity keeps its projected picture and name but has no profile', () => {
  const actor = inboxActor({ identityState: 'anonymous', actor_id: null, actor_username: 'night-owl', actor_display_name: 'Night Owl', actor_pfp: '/safe.png' });
  assert.equal(actor.name, 'Night Owl'); assert.equal(actor.avatar, '/safe.png'); assert.equal(actor.username, null); assert.equal(actor.userId, null); assert.equal(actor.anonymous, true);
});
test('empty legacy page preserves server continuation instead of inventing a last-row cursor', () => {
  const result = normalizeLegacyPage({ events: [], hasMore: true, nextCursor: 'opaque-scanned-cursor' });
  assert.equal(result.hasMore, true); assert.equal(result.nextCursor, 'opaque-scanned-cursor'); assert.deepEqual(result.rows, []);
});
