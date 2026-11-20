// Release 2.2.19n (owner, 20 Nov: N2, N3): one post, one set of numbers on every surface; a view counts at once.
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPostStatsPatch, applyPostStatsPatchToPacket, publishPostStats, subscribePostStats } from '../main/feed/postStatsLink.js';

test('a published patch reaches every listener with its account, post and source', () => {
  const seen = [];
  const stop = subscribePostStats((event) => seen.push(event));
  publishPostStats('28', '5242', { shareCount: 6 }, { source: 'share-sheet' });
  publishPostStats('28', 'not-a-post', { shareCount: 1 });
  stop();
  publishPostStats('28', '5242', { shareCount: 7 });
  assert.deepEqual(seen, [{ key: '28:5242', postId: '5242', patch: { shareCount: 6 }, source: 'share-sheet' }]);
});

test('views and shares only grow from a guess; the server\'s exact answer may take back an early +1', () => {
  const stats = { viewCount: 10, shareCount: 3, reactionCount: 5, reacted: false, commentCount: 2, saveCount: 1, saved: false };
  assert.deepEqual(applyPostStatsPatch(stats, { viewCount: 9, shareCount: 4 }), { ...stats, viewCount: 10, shareCount: 4 });
  assert.equal(applyPostStatsPatch(stats, { viewCount: 9, exact: true }).viewCount, 9);
  assert.deepEqual(applyPostStatsPatch(stats, { reacted: true, reactionCount: 6, commentCount: 3, saved: true, saveCount: 2 }),
    { ...stats, reacted: true, reactionCount: 6, commentCount: 3, saved: true, saveCount: 2 });
  assert.equal(applyPostStatsPatch(stats, null), stats);
});

test('the feed writes a patch into its packet: stats, the like action\'s state and the saved flag', () => {
  const packet = { packetId: 'p1', meta: { isSaved: false }, verse: { recipeKey: 'showcase_wall' },
    payload: { stats: { likeCount: 2, viewCount: 8, shareCount: 1 }, actions: [{ key: 'like', active: false, endpoint: '/rora/main/feed/posts/5360/like' }, { key: 'save' }] } };
  const next = applyPostStatsPatchToPacket(packet, { reacted: true, reactionCount: 3, viewCount: 9, shareCount: 2, saved: true, commentCount: 4 });
  assert.deepEqual(next.payload.stats, { likeCount: 3, starCount: 3, viewCount: 9, shareCount: 2, commentCount: 4 });
  assert.equal(next.payload.actions[0].active, true);
  assert.deepEqual(next.payload.actions[1], { key: 'save' });
  assert.equal(next.meta.isSaved, true);
  assert.equal(applyPostStatsPatchToPacket(packet, { viewCount: 7 }).payload.stats.viewCount, 8, 'never lowered by a guess');
});

test('a view is sent once per account and post, shows +1 at once for a first view, and settles on the answer', async () => {
  const { recordPostView, resetPostViewsForTests } = await import('../main/feed/postViews.js');
  resetPostViewsForTests();
  const events = [];
  const stop = subscribePostStats((event) => events.push(event.patch));
  const posts = [];
  const post = async (url) => { posts.push(url); return { data: { viewed: true, viewCount: 31 } }; };
  await recordPostView({ accountId: '28', postId: '5242', viewCount: 30, viewerViewed: false, post });
  await recordPostView({ accountId: '28', postId: '5242', viewCount: 31, viewerViewed: true, post });
  await recordPostView({ accountId: '30', postId: '5242', viewCount: 31, viewerViewed: true, post: async (url) => { posts.push(url); return { data: { viewed: false, viewCount: 31 } }; } });
  stop();
  assert.deepEqual(posts, ['/verses/posts/5242/view', '/verses/posts/5242/view']);
  assert.deepEqual(events, [{ viewCount: 31 }, { viewCount: 31, exact: true }, { viewCount: 31, exact: true }],
    'account 28: +1 at once then the answer; account 30 (seen before): no guess, only the answer');
});

test('a failed view call is quiet, takes back its early +1, and can be tried again by the next interaction', async () => {
  const { recordPostView, resetPostViewsForTests } = await import('../main/feed/postViews.js');
  resetPostViewsForTests();
  const events = [];
  const stop = subscribePostStats((event) => events.push(event.patch));
  let calls = 0;
  const failing = async () => { calls += 1; throw new Error('offline'); };
  assert.equal(await recordPostView({ accountId: '28', postId: '77', viewCount: 4, viewerViewed: false, post: failing }), null);
  await recordPostView({ accountId: '28', postId: '77', post: failing });
  assert.equal(calls, 2);
  assert.equal(recordPostView({ accountId: null, postId: '77', post: failing }), null);
  // A missing count in the answer is no answer, never zero.
  await recordPostView({ accountId: '28', postId: '78', post: async () => ({ data: { viewed: true, viewCount: null } }) });
  stop();
  assert.deepEqual(events, [{ viewCount: 5 }, { viewCount: 4, exact: true }]);
});
