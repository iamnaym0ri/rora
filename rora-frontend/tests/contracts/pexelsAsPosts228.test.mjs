import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sourceFunction } from './cpSourceHarness.mjs';
import { canonicalAestheticPostId, curatedPostCredit, resolveAestheticFeedItems } from '../../src/verses/aestheticPhone/curatedPosts.js';
import * as packet from '../../src/main/contracts/contentPacket.js';
import { isLocalPostId } from '../../src/verses/postIdentity.js';
import { acknowledgedVerseLikeCount } from '../../src/verses/postCountsStore.js';
const fixtures = JSON.parse(readFileSync(new URL('../../../docs/reports/platform-sweep-2026-10/server/contracts/pexels-as-posts-2026-11-09.fixtures.json', import.meta.url)));
const feed = 'verses/aestheticPhone/AestheticPhoneFeed.jsx', focus = 'verses/aestheticPhone/AestheticPhonePostFocus.jsx';
const common = { ...packet, canonicalAestheticPostId, isLocalPostId, asText: v => String(v || '').trim(), SEED_ASSET_CONTENT_ORIGIN: 'editorial_seed' };
const normalizeFeed = sourceFunction(feed, 'normalizeItem', { ...common,
  isSeedAsset: sourceFunction(feed, 'isSeedAsset', common),
  pickMediaUrl: row => row.media?.[0]?.url, pickAuthorSubaccountId: packet.getPacketSubaccountId });
const normalizeFocus = sourceFunction(focus, 'normalizePost', { ...common,
  isSeedAssetLikePost: sourceFunction(focus, 'isSeedAssetLikePost', common),
  extractHashtags: () => [], extractMedia: row => row.media, extractSeedAssetId: () => null });

for (const [name, normalize] of [['feed', normalizeFeed], ['focus', normalizeFocus]]) {
  test(`${name}: canonical curation retains authoritative carried likes despite obsolete seed flags`, () => {
    const row = normalize({ ...fixtures.focus.post, ...fixtures.carriedLikeFocus,
      seedAssetId: 'obsolete', contentOrigin: 'editorial_seed', postType: 'editorial_seed' });
    assert.equal(String(row.id), '9001'); assert.equal(row.seedAssetId, null);
    assert.equal(row.likedByMe, true); assert.equal(row.likeCount, 1);
    assert.equal(row.verseSubaccountId, 101);
    assert.equal(curatedPostCredit(row.raw).label, 'Curated by Rora');
  });
  // Owner 2026-11-09 (2.2.10): feed tiles carry no like control; the focus handler is the only one.
  if (name === 'focus') test(`${name}: actual handler unlikes, relikes and rolls back refusal without seed-event`, async () => {
    let row = normalize({ ...fixtures.focus.post, ...fixtures.carriedLikeFocus });
    const paths = []; let response = fixtures.unlike, refuse = false;
    const bindings = { canonicalAestheticPostId, isLocalPostId, verseType: 'aesthetics', verseId: 81,
      withVersePostCounts: (_, __, write) => write(), acknowledgedVerseLikeCount,
      axios: { post: async (url, body) => { paths.push(url); assert.deepEqual(body, { verseType: 'aesthetics', verseId: 81 }); if (refuse) throw Error('refused'); return { data: response }; } },
      toast: { error() {} }, setItems: update => { [row] = update([row]); }, setPost: update => { row = update(row); } };
    const toggle = () => sourceFunction(name === 'feed' ? feed : focus, 'toggleLike', { ...bindings, post: row })(row);
    await toggle(); assert.equal(row.likedByMe, false); assert.equal(row.likeCount, 0);
    response = fixtures.relike; await toggle(); assert.equal(row.likedByMe, true); assert.equal(row.likeCount, 1);
    refuse = true; await toggle(); assert.equal(row.likedByMe, true); assert.equal(row.likeCount, 1);
    assert.deepEqual(paths, Array(3).fill('/verses/posts/9001/like'));
  });
}

test('legacy duplicate seed resolves once, numeric rows never materialize, signal preserved', async () => {
  const calls = [], controller = new AbortController(), legacy = { id: fixtures.focus.post.curation.seedId };
  const rows = await resolveAestheticFeedItems([fixtures.feedPage[0], legacy, legacy], { get: async (url, options) => {
    calls.push(url); assert.equal(options.params.postId, legacy.id); assert.equal(options.signal, controller.signal);
    return { data: fixtures.focus };
  } }, { params: { verseType: 'aesthetics' }, signal: controller.signal });
  assert.equal(calls.length, 1); assert.equal(rows[1].id, 9001); assert.equal(rows[0], fixtures.feedPage[0]);
});
test('carried postId resolves numeric focus; unavailable/malformed resolution never enables actions', async () => {
  const rows = await resolveAestheticFeedItems([{ id: 'seed:old', postId: 9001 }], { get: async (_, options) => {
    assert.equal(options.params.postId, '9001'); return { data: fixtures.focus };
  } });
  assert.equal(rows[0].id, 9001);
  for (const client of [{ get: async () => { throw { response: fixtures.unavailableSeed }; } }, { get: async () => ({ data: { post: { id: 'seed:bad' } } }) }]) {
    await assert.rejects(resolveAestheticFeedItems([{ id: fixtures.focus.post.curation.seedId }], client));
  }
  assert.equal(normalizeFocus({ id: fixtures.focus.post.curation.seedId }), null);
});
test('credit only from versioned curation, URLs kept intact and unsafe schemes omitted', () => {
  const credit = curatedPostCredit(fixtures.focus.post), c = fixtures.focus.post.curation;
  assert.equal(credit.text, c.attributionText); assert.equal(credit.sourceUrl, c.source.pageUrl);
  assert.equal(credit.creatorUrl, c.creator.url); assert.equal(credit.licenseUrl, c.license.url);
  assert.equal(curatedPostCredit({ sourcePageUrl: c.source.pageUrl }), null);
  assert.equal(curatedPostCredit({ curation: { ...c, source: { pageUrl: 'javascript:alert(1)' } } }).sourceUrl, null);
});
test('numeric exclusion identity rejects seed, local, native and malformed coordinates', () => {
  assert.equal([9001, '5001', 'seed:x', 'local:x', 'work:9', 0, -1, '01', null].filter(canonicalAestheticPostId).join(','), '9001,5001');
});
for (const sheet of ['comments', 'save', 'actions', 'untrusted']) test(`real phone navigation carries only an allowed initial sheet: ${sheet}`, () => {
  const routeStateRef = { current: { phoneTab: 'feed', draft: 'kept' } }, routes = [];
  const navigate = sourceFunction('verseNav.jsx', 'handleIntent', {
    location: { pathname: '/verse/aesthetics/feed', search: '', hash: '' },
    isAestheticPhone: true, routeStateRef, stripEphemeral: state => ({ ...state }),
    setRouteState: state => { routeStateRef.current = state; },
    navigate: (...args) => routes.push(args), resolvedVerseId: 81, verseName: 'aesthetics',
    logBestEffortIntentError: (_label, error) => { throw error; },
  });
  navigate({ type: 'OPEN_POST_FOCUS', payload: { postId: 9001, verseType: 'aesthetics', initialSheet: sheet, post: fixtures.focus.post, feedScrollTop: 111 } });
  assert.equal(routeStateRef.current.postFocus.initialSheet, sheet === 'untrusted' ? null : sheet);
  assert.equal(routeStateRef.current.draft, 'kept'); assert.equal(routeStateRef.current.phoneFeedScrollTop, 111);
  assert.equal(routes[0][0], '/verse/aesthetics/feed/item?postId=9001');
});
