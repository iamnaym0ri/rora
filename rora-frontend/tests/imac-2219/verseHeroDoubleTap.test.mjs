// Release 2.2.19 (owner item 13): the Verse preview hero's double tap (VerseHeroLikeArea) likes through the card's
// store and never unlikes; a single tap does nothing; it waits until the Verse can be liked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { VerseEngagementStore } from '../../src/main/engagement/verseEngagementStore.js';
import { verseHeroLikeTap } from '../../src/main/engagement/verseHeroLike.js';
import { loadDoubleTap, touch } from './doubleTapHarness.mjs';

const tick = () => new Promise(resolve => setTimeout(resolve, 0));

function verseStore({ liked }) {
  const state = { liked, posts: 0 };
  const store = new VerseEngagementStore({
    get: async () => ({ data: { items: [{ verseId: 9, stats: { likeCount: state.liked ? 5 : 4, viewerLiked: state.liked }, viewer: { canLike: true } }] } }),
    post: async () => { state.posts += 1; state.liked = !state.liked; return { data: { liked: state.liked, likeCount: state.liked ? 5 : 4 } }; },
  });
  return { store, state };
}
const modelFor = (store, id) => ({ get item() { return store.snapshot(id)?.item; }, like: options => store.like(id, options) });

function doubleTap(env, tap) {
  tap.onTouchStart(touch(150, 300)); tap.onTouchEnd(touch(150, 300));
  env.advance(120);
  tap.onTouchStart(touch(152, 301)); tap.onTouchEnd(touch(152, 301));
  env.flush();
}

test('a double tap on a Verse not yet liked likes it once, with the heart pop', async () => {
  const { store, state } = verseStore({ liked: false });
  await store.read(['9']);
  const env = loadDoubleTap(), model = modelFor(store, '9');
  const tap = env.hook(verseHeroLikeTap('9', model, () => {}));
  doubleTap(env, tap);
  await tick(); await store.reading;
  assert.equal(state.posts, 1);
  assert.equal(store.snapshot('9').item.stats.viewerLiked, true);
  assert.ok(store.snapshot('9').pop >= 1);
});

test('double taps on a liked Verse never unlike it (no request), they only pop the heart', async () => {
  const { store, state } = verseStore({ liked: true });
  await store.read(['9']);
  const env = loadDoubleTap(), model = modelFor(store, '9');
  for (let round = 0; round < 3; round += 1) {
    const tap = env.hook(verseHeroLikeTap('9', model, () => {}));
    doubleTap(env, tap);
    env.advance(800);
  }
  await tick();
  assert.equal(state.posts, 0);
  assert.equal(store.snapshot('9').item.stats.viewerLiked, true);
  assert.equal(store.snapshot('9').pop, 3);
});

test('a single tap on the hero does nothing', async () => {
  const { store, state } = verseStore({ liked: false });
  await store.read(['9']);
  const env = loadDoubleTap(), model = modelFor(store, '9');
  const tap = env.hook(verseHeroLikeTap('9', model, () => {}));
  tap.onTouchStart(touch(150, 300)); tap.onTouchEnd(touch(150, 300));
  env.flush(); await tick();
  assert.equal(state.posts, 0);
  assert.equal(store.snapshot('9').item.stats.viewerLiked, false);
});

test('until the counts are in, or where it cannot be liked, the hero ignores taps', () => {
  assert.equal(verseHeroLikeTap('9', { item: null, like() {} }).enabled, false);
  assert.equal(verseHeroLikeTap('9', { item: { viewer: { canLike: false } }, like() {} }).enabled, false);
  assert.equal(verseHeroLikeTap(null, { item: { viewer: { canLike: true } }, like() {} }).enabled, false);
  const options = verseHeroLikeTap('9', { item: { viewer: { canLike: true } }, like() {} });
  assert.equal(options.enabled, true);
  assert.equal(options.maxDelay, 240);
  assert.equal(options.onSingleTap, undefined);
});

test('the double tap asks only to like (want: true)', () => {
  const calls = [];
  const options = verseHeroLikeTap('9', { item: { viewer: { canLike: true } }, like: (wish) => { calls.push(wish); return Promise.resolve(); } });
  options.onDoubleTap(); options.onDoubleTap();
  assert.deepEqual(calls, [{ want: true }, { want: true }]);
});
