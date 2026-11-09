import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { sourceFunction } from './cpSourceHarness.mjs';
import * as packet from '../../src/main/contracts/contentPacket.js';
import { postMediaView } from '../../src/main/contracts/postAdmission.js';
import { createAuthoredPosts } from '../../src/verses/authoredPosts.js';
import { createSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { canonicalAestheticPostId } from '../../src/verses/aestheticPhone/curatedPosts.js';
import { isLocalPostId } from '../../src/verses/postIdentity.js';

// Published server-handler fixture, not a deployed contract or a live account.
const bytes = readFileSync(new URL('../../../backend-logic/tests/fixtures/heldPostReads-2026-11-02.json', import.meta.url));
const samples = JSON.parse(bytes);
const focusFile = 'verses/aestheticPhone/AestheticPhonePostFocus.jsx';
const common = { ...packet, canonicalAestheticPostId, isLocalPostId, SEED_ASSET_CONTENT_ORIGIN: 'editorial_seed', asText: value => String(value || '').trim() };
const helpers = Object.fromEntries(['isSeedAssetLikePost', 'extractSeedAssetId', 'extractMedia', 'extractHashtags']
  .map(name => [name, sourceFunction(focusFile, name, common)]));
const normalizeFocus = sourceFunction(focusFile, 'normalizePost', { ...common, ...helpers });

test('consumes the exact published cs6-send .7 fixture', () => {
  // The reviewed correction f3a1ada4 stays pinned through server-only .10 changes.
  assert.equal(createHash('sha256').update(bytes).digest('hex'), 'f3a1ada44cd125674e8d9b92a7a27245667f52c9f50ab7fbd4c7ef51e7e56f15');
});

test('Post Focus 200 retains held author media with normal display; nonauthor response has no post', () => {
  const normalized = normalizeFocus(samples.authorPostFocusHeld.post);
  assert.equal(normalized.id, '5003');
  assert.equal(normalized.media[0].url, 'verse-posts/7/5003.png');
  assert.equal(postMediaView(normalized).unavailable, false);
  assert.equal(postMediaView(normalized).removed, false);
  assert.deepEqual(normalized.moderation, samples.authorPostFocusHeld.post._moderation);
  assert.equal(samples.otherViewerPostFocusHeld.statusCode, 404);
  assert.equal(samples.otherViewerPostFocusHeld.post, undefined);
});

test('all server-projected author holds stay ordinary; removed profile row revokes cached bytes', () => {
  const boundary = createSessionBoundary(); boundary.reset(7);
  const scope = { account: 7, verseId: 1, persona: 701 }, revoked = [];
  const cache = createAuthoredPosts({ boundary, url: { createObjectURL: () => 'blob:owned', revokeObjectURL: value => revoked.push(value) } });
  cache.remember(scope, { id: 5004, caption: '[sweep-test] original', media: [{ file: new File(['shape'], 'shape.png') }] });
  const canonical = samples.authorOwnPersonaList.posts;
  const result = cache.merge(scope, canonical);
  const removed = result.find(post => post.id === 5004);
  assert.equal(removed, canonical.find(post => post.id === 5004));
  assert.equal(removed.mediaUrl, null); assert.deepEqual(removed.media, []);
  assert.equal(postMediaView(removed).removed, true);
  assert.deepEqual(revoked, ['blob:owned']); assert.deepEqual(cache.read(scope), []);
  for (const id of [5003, 5005, 5006]) {
    const post = result.find(row => row.id === id);
    assert.equal(postMediaView(post).unavailable, false);
    assert.ok(post.media[0].url);
  }
  assert.deepEqual(samples.otherViewerPersonaList.posts.map(post => post.id), [5007, 5001]);
  assert.deepEqual(cache.merge({ ...scope, account: 8 }, samples.otherViewerPersonaList.posts), samples.otherViewerPersonaList.posts);
});

for (const file of ['blocks/features/grunge/AestheticProfile.jsx', 'blocks/features/grunge/AestheticProfileExpandedBlock.jsx']) {
  test(`${file}: pagination advances by received rows even when deduplicating`, async () => {
    let rows = [samples.authorOwnPersonaList.posts[0]], more;
    const postsOffsetRef = { current: 1 }, loadingMorePostsRef = { current: false }, requests = [];
    const callback = sourceFunction(file, 'loadMorePosts', {
      targetSubAccId: 701, profileSubAccId: 701, privateLocked: false, postsHasMore: true,
      verseType: 'aesthetics', verseId: 1, POSTS_PAGE_SIZE: 8, postsOffsetRef, loadingMorePostsRef,
      axios: { get: async (_, config) => { requests.push(config.params.offset); return { data: samples.authorOwnPersonaList }; } },
      setFetchedPosts: fn => { rows = fn(rows); }, setPostsHasMore: value => { more = value; },
    });
    await callback();
    assert.deepEqual(requests, [1]); assert.equal(rows.length, 8);
    assert.equal(postsOffsetRef.current, 9); assert.equal(more, true);
    assert.equal(loadingMorePostsRef.current, false);
  });
}
