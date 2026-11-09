import test from 'node:test';
import { isLocalPostId } from '../src/verses/postIdentity.js';
import assert from 'node:assert/strict';
import { PostCountsStore, versePostCountId, acknowledgedVerseLikeCount } from '../src/verses/postCountsStore.js';
import { sourceFunction } from './contracts/cpSourceHarness.mjs';
const counts = (postId = '71', likeCount = 12, commentCount = 8) => ({ postId, likeCount, commentCount, shareCount: 4, measuredAt: '2026-11-04T04:00:00Z' });
const answer = (...items) => ({ data: { items } });
const deferred = () => { let resolve; return { promise: new Promise(r => { resolve = r; }), resolve: value => resolve(value) }; };
const attach = (s, id = '71', field = 'likeCount', value = 3, visible = () => true) => s.subscribe(id, field, value, () => {}, visible);

for (const value of [0, 12, null, '0', -1, Number.MAX_SAFE_INTEGER + 1]) test(`ACK exact numeric total ${value}`, () => {
  const s = new PostCountsStore(); attach(s); const token = s.begin('71', 'likeCount');
  s.finish(token, { counts: value === null ? null : counts('71', value), payload: { like_count: 999 } });
  assert.equal(s.snapshot('71').likeCount, typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 3);
});
test('wrong post, malformed timestamp, unavailable and omitted count never mean zero', () => {
  for (const data of [{ counts: counts('72') }, { counts: { ...counts(), measuredAt: 'no' } }, { counts: null, countsUnavailable: true }, { payload: { like_count: null } }]) {
    const s = new PostCountsStore(); attach(s); s.finish(s.begin('71', 'likeCount'), data); assert.equal(s.snapshot('71').likeCount, 3);
  }
});
test('old legacy ACK accepts zero and root-only comment deltas; null canonical refuses a guessed delta', () => {
  const s = new PostCountsStore(); attach(s); attach(s, '71', 'commentCount', 5);
  s.finish(s.begin('71', 'likeCount'), { payload: { like_count: 0 } }); assert.equal(s.snapshot('71').likeCount, 0);
  s.finish(s.begin('71', 'commentCount', 1), { comment: { id: 1 } }); assert.equal(s.snapshot('71').commentCount, 6);
  s.finish(s.begin('71', 'commentCount', 0), { comment: { id: 2 } }); assert.equal(s.snapshot('71').commentCount, 6);
  s.finish(s.begin('71', 'commentCount', -1), { counts: null }); assert.equal(s.snapshot('71').commentCount, 6);
});
test('quiet visible batching caps at 50 and coalesces duplicate readers', async () => {
  const batches = [], s = new PostCountsStore(async (_, config) => { batches.push(config.params.postIds.split(',')); return answer(); });
  for (let n = 1; n <= 111; n++) attach(s, String(n));
  attach(s); attach(s, '999', 'likeCount', 3, () => false);
  await Promise.all([s.read(10000), s.read(10000)]); await s.read(10001);
  assert.deepEqual(batches.map(x => x.length), [50, 50, 11]); assert.equal(batches.flat().includes('999'), false);
});
test('a held legacy receipt does not invent a published root total', () => {
  const s = new PostCountsStore(); attach(s, '71', 'commentCount', 5);
  s.finish(s.begin('71', 'commentCount', 1), { held: true });
  assert.equal(s.snapshot('71').commentCount, 5);
});
test('quiet failure/null retain totals without touching flags or emitting writes', async () => {
  let fail = true; const s = new PostCountsStore(async () => { if (fail) throw Error('offline'); return answer({ postId: '71', counts: null }); });
  attach(s); await s.read(10000); fail = false; await s.read(20000); assert.deepEqual(s.snapshot('71'), { likeCount: 3 });
});
test('older read cannot replace a like ACK; unrelated comment field still updates', async () => {
  const d = deferred(), s = new PostCountsStore(() => d.promise); attach(s); attach(s, '71', 'commentCount', 5);
  const read = s.read(10000); s.finish(s.begin('71', 'likeCount'), { counts: counts('71', 20) });
  d.resolve(answer({ postId: '71', counts: counts('71', 1, 10) })); await read;
  assert.equal(s.snapshot('71').likeCount, 20); assert.equal(s.snapshot('71').commentCount, 10);
});
test('read begun during write cannot replace its unavailable ACK', async () => {
  const d = deferred(), s = new PostCountsStore(() => d.promise); attach(s); const token = s.begin('71', 'likeCount');
  const read = s.read(10000); s.finish(token, { counts: null }); d.resolve(answer({ postId: '71', counts: counts('71', 99) })); await read;
  assert.equal(s.snapshot('71').likeCount, 3);
});
test('old mutation receipt cannot replace a newer receipt', () => {
  const s = new PostCountsStore(); attach(s); const old = s.begin('71', 'likeCount'), fresh = s.begin('71', 'likeCount');
  s.finish(fresh, { counts: counts('71', 15) }); s.finish(old, { counts: counts('71', 1) }); assert.equal(s.snapshot('71').likeCount, 15);
});
test('unmount/remount invalidates old read and old write', async () => {
  const d = deferred(), s = new PostCountsStore(() => d.promise); const off = attach(s); const token = s.begin('71', 'likeCount'); const read = s.read(10000);
  off(); attach(s); s.finish(token, { counts: counts('71', 42) }); d.resolve(answer({ postId: '71', counts: counts('71', 88) })); await read;
  assert.equal(s.snapshot('71').likeCount, 3);
});
test('account retirement aborts and ignores late read and write', async () => {
  const d = deferred(); let signal; const s = new PostCountsStore((_, config) => { signal = config.signal; return d.promise; });
  attach(s); const read = s.read(10000), token = s.begin('71', 'likeCount'); s.dispose(); assert.equal(signal.aborted, true);
  s.finish(token, { counts: counts() }); d.resolve(answer({ postId: '71', counts: counts() })); await read; assert.equal(s.snapshot('71'), undefined);
});
test('offscreen response, injected ID and duplicate batch do not update', async () => {
  let visible = true; const d = deferred(), s = new PostCountsStore(() => d.promise); attach(s, '71', 'likeCount', 3, () => visible);
  const read = s.read(10000); visible = false; d.resolve(answer({ postId: '71', counts: counts() })); await read; assert.equal(s.snapshot('71').likeCount, 3);
  visible = true; s.get = async () => answer({ postId: '72', counts: counts('72') }); await s.read(20000); assert.equal(s.snapshot('72'), undefined);
  s.get = async () => answer({ postId: '71', counts: counts() }, { postId: '71', counts: counts() }); await s.read(30000); assert.equal(s.snapshot('71').likeCount, 3);
});
test('seeds, noncanonical IDs and identity-only coordinates never become post IDs', () => {
  for (const row of [{ id: 71, entityKind: 'seed_asset' }, { id: 71, seedAssetId: 'x' }, { id: 'work:71' }, { verseId: 71 }, { workId: 71 }, { id: -1 }, { id: '01' }]) assert.equal(versePostCountId(row), null);
  assert.equal(versePostCountId({ id: 71 }), '71');
});

import { canonicalAestheticPostId } from '../src/verses/aestheticPhone/curatedPosts.js';
// Execute the actual phone Feed callback on the exact previous source as the
// negative control, with the same assertions and isolated transport.
for (const value of [0, 17, null]) test(`actual phone Feed ACK ${value} preserves count contract`, async () => {
  let items = [{ id: 71, likedByMe: false, likeCount: 3 }], writes = 0;
  const data = { payload: { liked: true, like_count: value }, counts: value === null ? null : counts('71', value) };
  const toggle = sourceFunction('verses/aestheticPhone/AestheticPhoneFeed.jsx', 'toggleLike', {
    canonicalAestheticPostId,
    setItems: update => { items = update(items); }, axios: { post: async () => { writes++; return { data }; } },
    withVersePostCounts: (_, __, write) => write(), acknowledgedVerseLikeCount,
    verseType: 'aesthetics', verseId: 1, toast: { error: () => assert.fail('no action error') },
  });
  await toggle(items[0]); assert.equal(items[0].likeCount, value ?? 3); assert.equal(items[0].likedByMe, true); assert.equal(writes, 1);
});

for (const path of ['verses/aestheticPhone/AestheticPhonePostFocus.jsx', 'blocks/features/grunge/postFocusBlock.jsx',
  'blocks/features/grunge/aestheticProfileSharedView.jsx', 'blocks/features/grunge/AestheticProfileExpandedBlock.jsx', 'blocks/features/postBlock.jsx']) {
  for (const value of [0, 17, null]) test(`actual ${path} ACK ${value}`, async () => {
    let post = { id: 71, likedByMe: false, likeCount: 3 }, totals = { likes: 3 }, liked = false, local = 3, writes = 0;
    const data = { payload: { liked: true, like_count: value }, counts: value === null ? null : counts('71', value) };
    const update = (setter, read) => value => setter(typeof value === 'function' ? value(read()) : value);
    const toggle = sourceFunction(path, 'toggleLike', {
      isLocalPostId,
      post, item: post, displayItem: post, data: { id: 71 }, liking: false, busy: false, canInteract: true,
      isSeedAssetPost: false, likedByMe: false, liked: false, likeCount: 3, counts: totals,
      setPost: update(value => { post = value; }, () => post), setCounts: update(value => { totals = value; }, () => totals),
      setLikedByMe: value => { liked = value; }, setLiked: update(value => { liked = value; }, () => liked),
      setLikeCount: update(value => { local = value; }, () => local), setBusy() {}, setLiking() {},
      axios: { post: async () => { writes++; return { data }; } }, withVersePostCounts: (_, __, write) => write(),
      acknowledgedVerseLikeCount, verseId: 1, verseType: 'aesthetics', cfg: { endpoints: { toggleLike: '/verses/posts/:postId/like' } },
      buildUrl: () => '/verses/posts/71/like', toast: { error: () => assert.fail('no action error') },
    });
    await toggle(); const result = path.endsWith('postBlock.jsx') ? local : path.includes('Profile') ? totals.likes : post.likeCount;
    assert.equal(result, value ?? 3); assert.equal(writes, 1);
  });
}

test('actual Reader signal reads retain other state and ignore a superseded read', async () => {
  const first = deferred(), second = deferred(); let reads = 0;
  const owner = { active: true }, signalReads = { current: new Map() };
  let works = [{ id: 'work-A', title: 'Kept', saved: true, discussion: { total: 3, preview: ['keep'] } }], active = works[0];
  const refresh = sourceFunction('blocks/features/reader/useReaderRuntime.js', 'refreshWorkSignal', {
    document: { visibilityState: 'visible' }, signalOwner: { current: owner }, recoveryOwner: () => () => true,
    accountId: 30, signalReads, fetchWork: () => ++reads === 1 ? first.promise : second.promise,
    setWorks: update => { works = update(works); }, setArchivedWorks() {}, setSavedWorks() {}, setActiveWork: update => { active = update(active); },
  });
  const old = refresh('work-A'), fresh = refresh('work-A'); second.resolve({ id: 'work-A', rawPost: { discussion: { total: 0 } } }); await fresh;
  first.resolve({ id: 'work-A', rawPost: { discussion: { total: 99 } } }); await old;
  assert.equal(works[0].discussion.total, 0); assert.deepEqual(works[0].discussion.preview, ['keep']); assert.equal(works[0].saved, true);
  assert.equal(active.discussion.total, 0);
});
test('actual Reader signal ignores departure, failed reads and null totals', async () => {
  const owner = { active: true }, signalOwner = { current: owner }; let next = null, writes = 0;
  const refresh = sourceFunction('blocks/features/reader/useReaderRuntime.js', 'refreshWorkSignal', {
    document: { visibilityState: 'visible' }, signalOwner, signalReads: { current: new Map() }, recoveryOwner: () => () => true,
    accountId: 30, fetchWork: async () => next, setWorks: () => writes++, setArchivedWorks() {}, setSavedWorks() {}, setActiveWork() {},
  });
  await refresh('work-A'); next = { id: 'work-A', rawPost: { discussion: { total: null } } }; await refresh('work-A'); owner.active = false;
  next.rawPost.discussion.total = 7; await refresh('work-A'); assert.equal(writes, 0);
});

test('actual Feed authored projection preserves updated engagement without replacing content or mixing seed IDs', () => {
  const merge = sourceFunction('verses/aestheticPhone/AestheticPhoneFeed.jsx', 'preserveFeedEngagement');
  const rows = merge([{ id: 71, entityKind: 'post', likedByMe: false, likeCount: 3, text: 'fresh content' },
    { id: 71, entityKind: 'seed_asset', likeCount: 2 }, { id: 72, entityKind: 'post', likeCount: 1 }],
  [{ id: 71, entityKind: 'post', likedByMe: true, likeCount: 15, commentCount: 5, text: 'old content' }]);
  assert.equal(rows[0].likedByMe, true); assert.equal(rows[0].likeCount, 15); assert.equal(rows[0].text, 'fresh content');
  assert.equal(rows[1].likeCount, 2); assert.equal(rows[2].likeCount, 1);
});
