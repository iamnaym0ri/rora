import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';
import { sourceFunction, stateStore } from '../../../tests/contracts/cpSourceHarness.mjs';
import { POST_COUNTS_RELEASE, acknowledgedLikeCount, hasPostCounts, validatedPostCounts, packetCountPostId, prepareCountUpdates, applyCountUpdates, countUpdateCurrent, createVisibleCountsReader, visibleCountPostIds, visibleCountPosts, liveStatsVerseIds, countReadDue, COUNTS_POLL_MS } from './postCounts.js';
import { createPacketActionVersions, preserveNewerPacketActions } from './packetReconciliation.js';
const packet = (id = '42') => ({ packetId: `packet-${id}`, content: { contentId: '999' }, meta: { likeUncertain: true }, payload: { actions: [{ key: 'like', endpoint: `/rora/main/feed/posts/${id}/like`, active: false }], stats: { likeCount: 7, commentCount: 3, shareCount: 2 } } });
const counts = (extra = {}) => ({ postId: '42', likeCount: 12, commentCount: 8, shareCount: 5, measuredAt: '2026-11-04T01:00:00Z', ...extra });
const items = value => [{ postId: '42', counts: value }];

test('combined counts route is enabled; only canonical Main post action IDs qualify', () => {
  assert.equal(POST_COUNTS_RELEASE.enabled, true);
  assert.equal(POST_COUNTS_RELEASE.contract, 'walkthrough-2026-11-04.17');
  assert.equal(packetCountPostId(packet()), '42');
  for (const endpoint of ['/verses/42/reader/works/42/like', '/rora/main/feed/posts/042/like', '/rora/main/feed/posts/42/like?x=1', 'https://example.test/rora/main/feed/posts/42/like', '/rora/main/feed/posts/9007199254740992/like']) {
    const p = packet(); p.payload.actions[0].endpoint = endpoint; assert.equal(packetCountPostId(p), null);
  }
  const p = packet(); p.payload.actions.push({ endpoint: '/rora/main/content/43/interaction' }); assert.equal(packetCountPostId(p), null);
});

test('actual default count hook reads only visible canonical posts and stops at hidden, owner and unmount boundaries', async () => {
  const calls = [], applied = [], cleanups = [], events = new Map();
  let refresh, owns = true;
  const document = { visibilityState: 'visible', addEventListener: (key, fn) => events.set(key, fn), removeEventListener: key => events.delete(key) };
  // List 04 item 3: the Verses on screen are subscribed through the live stats hub (none here: the card names none).
  const attached = [];
  const verseStatsHub = { attach: id => { attached.push(id); return () => {}; }, covering: () => false };
  const window = { addEventListener: (key, fn) => events.set(`window:${key}`, fn), removeEventListener: key => events.delete(`window:${key}`) };
  const node = { dataset: { countPostId: '42' }, getClientRects: () => [1], getBoundingClientRect: () => ({ top: 10, bottom: 20, left: 10, right: 20 }) };
  const root = { getClientRects: () => [1], closest: () => null, getBoundingClientRect: () => ({ top: 0, bottom: 100, left: 0, right: 100 }), querySelectorAll: () => [node] };
  const hook = sourceFunction('main/feed/useVisiblePostCounts.js', 'useVisiblePostCounts', {
    POST_COUNTS_RELEASE, createVisibleCountsReader, visibleCountPostIds: root => visibleCountPostIds(root, { width: 100, height: 100 }),
    visibleCountPosts: root => visibleCountPosts(root, { width: 100, height: 100 }), liveStatsVerseIds, countReadDue, COUNTS_POLL_MS,
    verseStatsHub, window, MutationObserver: undefined,
    useRef: current => ({ current }), useEffect: effect => cleanups.push(effect()),
    recoveryOwner: () => () => owns, document, isNativeTrial: () => false,
    axios: { get: async (url, config) => { calls.push({ url, config }); return { data: { items: items(counts()) } }; } },
    useBackgroundRefresh: (fn, enabled, interval) => { assert.equal(enabled, true); assert.equal(interval, 30000); refresh = fn; },
  });
  hook({ rootRef: { current: root }, accountId: 999, scopeKey: 'fixture', capture: () => 7, apply: rows => applied.push(rows) });
  await refresh();
  assert.equal(calls.length, 1); assert.equal(calls[0].url, '/rora/main/content/counts'); assert.equal(calls[0].config.params.postIds, '42');
  assert.equal(applied[0][0].counts.likeCount, 12);
  document.visibilityState = 'hidden'; events.get('visibilitychange')(); await refresh(); assert.equal(calls.length, 1);
  document.visibilityState = 'visible'; events.get('visibilitychange')(); owns = false; await refresh(); assert.equal(calls.length, 1);
  cleanups.forEach(fn => fn?.()); owns = true; await refresh(); assert.equal(calls.length, 1); assert.equal(events.size, 0);
  assert.deepEqual(attached, [], 'a card without a Verse subscribes nothing');
});
test('null, malformed and other-post counts never become zero; actual zero is valid', () => {
  for (const value of [null, undefined, counts({ likeCount: null }), counts({ likeCount: -1 }), counts({ likeCount: '0' }), counts({ likeCount: NaN }), counts({ postId: '43' }), counts({ measuredAt: 'invalid' })]) {
    assert.equal(acknowledgedLikeCount({ counts: value, likeCount: 0 }, packet(), 7), 7);
  }
  assert.equal(acknowledgedLikeCount({ counts: counts({ likeCount: 0 }) }, packet(), 7), 0);
  assert.equal(acknowledgedLikeCount({ likeCount: null }, packet(), 7), 7);
  assert.equal(acknowledgedLikeCount({ likeCount: 0 }, packet(), 7), 0);
});
test('quiet totals preserve flags and retire older view reads', () => {
  const p = packet(), v = createPacketActionVersions(), before = v.snapshot();
  const updates = prepareCountUpdates([p], items(counts()), v, before);
  const next = applyCountUpdates(p, updates, v, before);
  assert.deepEqual(next.payload.stats, { likeCount: 12, commentCount: 8, shareCount: 5 });
  assert.equal(next.payload.actions, p.payload.actions); assert.equal(next.meta, p.meta);
  assert.deepEqual(preserveNewerPacketActions(p, next, v, before).payload.stats, next.payload.stats);
});
test('concurrent mutations retire only their fields, including changes before React applies state', () => {
  const p = packet(), v = createPacketActionVersions(), before = v.snapshot(); v.advance(p, 'like');
  const updates = prepareCountUpdates([p], items(counts()), v, before); v.advance(p, 'comments'); v.advance(p, 'shares');
  assert.equal(applyCountUpdates(p, updates, v, before), p);
});
test('null, duplicate rows and older reads retain totals without clearing uncertainty', () => {
  const p = packet(), v = createPacketActionVersions(), before = v.snapshot();
  assert.equal(prepareCountUpdates([p], items(null), v, before).size, 0);
  assert.equal(prepareCountUpdates([p], [...items(counts()), ...items(counts())], v, before).size, 0);
  prepareCountUpdates([p], items(counts()), v, before);
  assert.equal(prepareCountUpdates([p], items(counts({ likeCount: 0 })), v, before).size, 0);
});
test('visible cards intersect both viewport and root; inert/hidden roots yield no IDs', () => {
  const node = (id, top, bottom) => ({ dataset: { countPostId: id }, getClientRects: () => [1], getBoundingClientRect: () => ({ top, bottom, left: 0, right: 100 }) });
  const root = { getClientRects: () => [1], closest: () => null, getBoundingClientRect: () => ({ top: 50, bottom: 300, left: 0, right: 100 }), querySelectorAll: () => [node('42', 60, 100), node('43', 310, 400), node('44', 0, 40), node('42', 60, 100)] };
  assert.deepEqual(visibleCountPostIds(root, { width: 100, height: 250 }), ['42']); root.closest = () => ({});
  assert.deepEqual(visibleCountPostIds(root, { width: 100, height: 250 }), []);
});
test('quiet reader batches at most 50 visible IDs, ignores unrequested IDs and never writes', async () => {
  const calls = [], applied = [], ids = Array.from({ length: 53 }, (_, n) => String(n + 1));
  const reader = createVisibleCountsReader({ current: () => true, visibleIds: () => ids, capture: () => 123, apply: (rows, snapshot) => applied.push({ rows, snapshot }), get: async (url, config) => { calls.push({ url, config }); return { data: { items: [{ postId: '999', counts: counts() }, { postId: config.params.postIds.split(',')[0], counts: null }] } }; } });
  await reader.read(); assert.deepEqual(calls.map(c => c.config.params.postIds.split(',').length), [50, 3]);
  assert.ok(calls.every(c => c.url === '/rora/main/content/counts' && c.config.timeout === 15000));
  assert.equal(applied.length, 2); assert.ok(applied.every(a => a.snapshot === 123 && a.rows.length === 1));
});
for (const boundary of ['hidden', 'account', 'offscreen', 'stop']) test(`late count read cannot cross ${boundary} boundary`, async () => {
  let resolve, live = true, visible = ['42'], applied = 0, signal;
  const reader = createVisibleCountsReader({ current: () => live, visibleIds: () => visible, capture: () => 1, apply: rows => { applied += rows.length; }, get: (_url, config) => { signal = config.signal; return new Promise(r => { resolve = r; }); } });
  const pending = reader.read(); await reader.read(); // coalesced
  if (boundary === 'stop') reader.stop(); else if (boundary === 'offscreen') visible = []; else live = false;
  resolve({ data: { items: items(counts()) } }); await pending; assert.equal(applied, 0);
  if (boundary === 'stop') assert.equal(signal.aborted, true);
});
test('503 remains quiet and reader can recover on the next interval', async () => {
  let calls = 0, applied = 0;
  const reader = createVisibleCountsReader({ current: () => true, visibleIds: () => ['42'], capture: () => 1, apply: () => applied++, get: async () => { if (++calls === 1) throw Error('503'); return { data: { items: items(counts()) } }; } });
  await reader.read(); await reader.read(); assert.equal(calls, 2); assert.equal(applied, 1);
});

for (const [label, data, expected] of [['unavailable', { liked: true, likeCount: null, counts: null, countsUnavailable: true }, 7], ['zero', { liked: true, likeCount: 0, counts: counts({ likeCount: 0 }) }, 0], ['fresh', { liked: true, likeCount: 12, counts: counts() }, 12]]) test(`actual Feed like callback: ${label} acknowledgment settles once without retry`, async () => {
  const p = packet(); p.meta = {}; let latest, writes = 0, reads = 0, errors = 0;
  const toggle = sourceFunction('main/sections/FeedSection.jsx', 'togglePacketLike', { getPacketAction: (p, key) => p.payload.actions.find(a => a.key === key), nativeSessionBoundary: { capture: () => 1 }, packetActionsRef: { current: new Set() }, recoveryOwner: () => () => true, user: { id: 900001 }, advancePacket: () => {}, handleLikeChanged: (_p, liked, count) => { latest = { liked, count }; }, viewPacket: () => {}, axios: { post: async () => { writes++; return { data }; } }, reconcilePacket: async () => { reads++; return false; }, toast: { error: () => errors++ }, setPackets: () => {}, acknowledgedLikeCount });
  await toggle(p); assert.deepEqual(latest, { liked: true, count: expected }); assert.equal(writes, 1); assert.equal(reads, 0); assert.equal(errors, 0);
});
test('actual Feed comment callback applies canonical ACK and keeps null without another request', () => {
  const store = stateStore({ packets: [packet()] }); let reads = 0;
  const change = sourceFunction('main/sections/FeedSection.jsx', 'changeCommentCount', { advancePacket: () => {}, publishFeedStats: () => {}, setPackets: store.set('packets'), reconcilePacket: () => { reads++; }, hasPostCounts, validatedPostCounts, packetCountPostId });
  change(packet(), 1, { counts: counts() }); assert.equal(store.state.packets[0].payload.stats.commentCount, 8);
  change(packet(), -1, { counts: null, countsUnavailable: true }); assert.equal(store.state.packets[0].payload.stats.commentCount, 8); assert.equal(reads, 0);
  change(packet(), 1); assert.equal(store.state.packets[0].payload.stats.commentCount, 9); assert.equal(reads, 1);
});
test('actual Feed quiet callback replaces totals and absorbs prior share increments without changing action flags', () => {
  const p = packet(), versions = createPacketActionVersions(), snapshot = versions.snapshot();
  const store = stateStore({ packets: [p], increments: { [p.packetId]: 2 } });
  const apply = sourceFunction('main/sections/FeedSection.jsx', 'applyVisibleCounts', { packets: [p], packetVersions: { current: versions }, prepareCountUpdates, applyCountUpdates, countUpdateCurrent, setPackets: store.set('packets'), setShareIncrementsByPacketId: store.set('increments') });
  apply(items(counts()), snapshot);
  assert.equal(store.state.packets[0].payload.stats.shareCount, 5); assert.equal(store.state.increments[p.packetId], undefined);
  assert.equal(store.state.packets[0].payload.actions[0].active, false); assert.equal(store.state.packets[0].meta.likeUncertain, true);
});
for (const [recovered, reply] of [[false, false], [true, false], [false, true], [true, true]]) test(`actual comment ACK forwards count metadata: recovered=${recovered}, reply=${reply}`, () => {
  const events = [], noop = () => {}, row = { id: '81', text: 'fixture', parentId: reply ? '80' : null };
  const data = { interaction: row, counts: recovered ? null : counts() };
  const ack = sourceFunction('components/discussion/useCommentController.js', 'acknowledge', {
    mounted: { current: true }, recoveryOwner: () => () => true, user: { id: 900001 },
    action: { saved: () => ({ snapshot: { fields: { text: 'fixture' } } }), clear: () => true }, heldTextReceipt: () => null, heldTarget: {},
    resource: { acknowledge: value => value.interaction }, pendingRenderKey: { current: 'pending-fixture' }, mutations: { current: new Map() }, revision: { current: 0 }, setRows: noop,
    composer: { current: { draft: 'a newer preserved draft', edit: true, open: false } }, counted: { current: new Set() }, onCountChange: (...args) => events.push(args), packet: packet(), hasPostCounts,
    recoveryStore: { get: () => null }, legacyScope: 'fixture', setOptimistic: noop, setDeliveryError: noop, setAnnouncement: noop,
  });
  ack(data, recovered, 200); assert.equal(events.length, 1); assert.equal(events[0][1], recovered || reply ? 0 : 1); assert.equal(events[0][2], data);
});
test('actual tile effects: stats update preserves discussion/editor/carousel state', () => {
  const path = 'rora-frontend/src/main/feed/JoinedVerseMediaTile.jsx';
  const source = process.env.CP_TEST_SOURCE_REF ? execFileSync('git', ['show', `${process.env.CP_TEST_SOURCE_REF}:${path}`], { encoding: 'utf8' }) : readFileSync(new URL('./JoinedVerseMediaTile.jsx', import.meta.url), 'utf8');
  const tree = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
  const effects = []; const visit = node => { if (ts.isCallExpression(node) && node.expression.getText(tree) === 'useEffect' && node.arguments[1]?.getText(tree).includes('initialLikeCount')) effects.push(node.arguments[0].getText(tree)); ts.forEachChild(node, visit); }; visit(tree);
  assert.equal(effects.length, 1); const writes = {}; const bindings = { initialLiked: true, initialLikeCount: 9, initialCommentCount: 4, carouselViewportRef: { current: { scrollTo: () => { writes.scroll = true; } } } };
  for (const name of effects[0].match(/\bset\w+(?=\()/g) || []) bindings[name] = value => { writes[name] = value; };
  new Function(...Object.keys(bindings), `return (${effects[0]})()`)(...Object.values(bindings));
  assert.equal(writes.setLikeCount, 9); assert.equal(writes.setLikedByMe, undefined); assert.equal(writes.setCommentsOpen, undefined); assert.equal(writes.setCommentEditDraft, undefined); assert.equal(writes.setCarouselIndex, undefined); assert.equal(writes.scroll, undefined);
});
