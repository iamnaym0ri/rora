import test from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY_UNREAD, mergeUnread, unreadNumber, lookIntoUnread, sumLookIntoUnread, MessageUnreadStore } from '../src/main/messages/lib/unreadCounts.js';
import { sourceFunction } from './contracts/cpSourceHarness.mjs';
const full = (direct = 2, lookInto = 14) => ({ direct, lookInto, total: direct + lookInto, available: { direct: true, lookInto: true }, measuredAt: '2026-11-04T04:00:00Z' });
const known = mergeUnread(EMPTY_UNREAD, full());
const later = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => { let resolve; return { promise: new Promise(r => { resolve = r; }), resolve: v => resolve(v) }; };
for (const value of [null, undefined, '3', -1, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1]) test(`invalid unread ${value} stays unknown`, () => assert.equal(unreadNumber(value), null));
test('full known scope and real zero replace all counters', () => {
  assert.deepEqual(known, { direct: 2, lookInto: 14, total: 16, totalFresh: true, messageCount: null });
  assert.deepEqual(mergeUnread(known, full(0, 0)), { direct: 0, lookInto: 0, total: 0, totalFresh: true, messageCount: null });
});
test('failed rails retain last measurements; total never mixes query ages as fresh', () => {
  const one = mergeUnread(known, { ...full(3, 0), available: { direct: true, lookInto: false } });
  assert.deepEqual(one, { direct: 3, lookInto: 14, total: 16, totalFresh: false, messageCount: null });
  assert.deepEqual(mergeUnread(one, { ...full(0, 0), available: { direct: false, lookInto: false } }), one);
});
test('malformed totals, unsafe sums and dates cannot replace a measured total', () => {
  for (const data of [{ ...full(), total: 999 }, full(Number.MAX_SAFE_INTEGER, 1), { ...full(), measuredAt: 'bad' }]) {
    assert.equal(mergeUnread(known, data).total, 16); assert.equal(mergeUnread(known, data).totalFresh, false);
  }
});
test('legacy numeric response is compatible, unavailable zero is never coerced', () => {
  assert.deepEqual(mergeUnread(EMPTY_UNREAD, { direct: 2, lookInto: 3, total: 5 }), { direct: 2, lookInto: 3, total: 5, totalFresh: true, messageCount: null });
  assert.equal(mergeUnread(known, { direct: '0', lookInto: null }).total, 16);
});
test('only listed known DM/Hub rows contribute; work placeholders never do', () => {
  const dm = { surfaceKind: 'direct_message', unreadCount: 6 }, hub = { surfaceKind: 'channel', unreadCount: 8, unreadAvailable: true, unreadIncludedInTotal: true };
  const work = { surfaceKind: 'work_discussion', unreadCount: 99, unreadAvailable: false, unreadIncludedInTotal: false };
  assert.equal(sumLookIntoUnread([dm, hub, work]), 14); assert.equal(lookIntoUnread(work), null);
  assert.equal(sumLookIntoUnread([dm, { ...hub, unreadAvailable: false }]), null);
  assert.equal(sumLookIntoUnread([work]), null);
});
test('signals coalesce in-flight reads and retire the old response before reread', async () => {
  const d = deferred(); let reads = 0; const s = new MessageUnreadStore(() => ++reads === 1 ? d.promise : Promise.resolve({ data: full(3, 4) }));
  const first = s.refresh(); s.refresh(); s.refresh(); await later(); assert.equal(reads, 1);
  d.resolve({ data: full(99, 99) }); await first; await later(); assert.equal(reads, 2); assert.equal(s.state.total, 7);
});
test('hidden/disabled ownership never reads or accepts a late answer', async () => {
  let visible = false, owner = true, reads = 0; const d = deferred(); const s = new MessageUnreadStore(() => { reads++; return d.promise; }, () => owner, () => visible);
  await s.refresh(); assert.equal(reads, 0); visible = true; const p = s.refresh(); await later(); visible = false;
  d.resolve({ data: full() }); await p; assert.equal(s.state.total, null); visible = true; owner = false; await s.refresh(); assert.equal(reads, 1);
});
test('stop/remount and account disposal ignore callbacks and abort the old request', async () => {
  for (const dispose of [false, true]) {
    const d = deferred(); let signal; const s = new MessageUnreadStore((_, c) => { signal = c.signal; return d.promise; });
    const p = s.refresh(); await later(); if (dispose) s.dispose(); else s.invalidate(); assert.equal(signal.aborted, true);
    d.resolve({ data: full() }); await p; assert.equal(s.state.total, null);
  }
});
test('transient errors preserve known totals; authority denial clears them', async () => {
  let status = 500; const s = new MessageUnreadStore(() => { throw { response: { status } }; }); s.state = known;
  await s.refresh(); assert.equal(s.state.total, 16); assert.equal(s.state.totalFresh, false); status = 403; await s.refresh(); assert.equal(s.state.total, null);
});
const build = () => sourceFunction('main/messages/lib/messageNormalize.js', 'buildLookIntoRows', {
  getVerseMeta: () => ({}), isComingSoonVerse: () => false, lookIntoVerseFontClass: () => '', lookIntoUnread,
  sortRowsByMainPriority: rows => rows, normalizeVersePriorityKey: value => value,
});
for (const [medium, available, expected] of [['channel', true, 8], ['channel', false, null], ['work_discussion', false, null]]) test(`actual normalizer ${medium}/${available}`, () => {
  const rows = build()([{ verseKey: 'template', verseId: 81, subaccountId: 90, unreadAvailable: available, unreadIncludedInTotal: available,
    communicationModel: { medium }, targets: [{ targetId: 'target-A', unreadCount: 8, unreadAvailable: available }] }]);
  assert.equal(rows[0].unreadCount, expected); assert.equal(rows[0].instanceKey, 'v:81'); assert.equal(rows[0].threadId, 'target-A');
});
test('actual normalizer keeps distinct Verse instances and target authority', () => {
  const rows = build()([81, 82].map(verseId => ({ verseKey: 'same', verseId, targets: [{ targetId: 'same-id', unreadCount: 0, capabilities: { canPreview: false } }] })));
  assert.deepEqual(rows.map(row => row.instanceKey), ['v:81', 'v:82']); assert.equal(rows[0].capabilities.canPreview, false); assert.equal(rows[0].unreadCount, 0);
});
test('actual Look Into list read retains rows on dependency failure and clears denial', async () => {
  let rows = [{ verseId: 81 }], status = 500; const load = sourceFunction('main/messages/MessagesSection.jsx', 'loadLookInto', {
    lookIntoLoadRef: { current: { seq: 0, inFlight: 0 } }, nativeSessionBoundary: { capture: () => 1, current: () => true },
    axios: { get: async () => { throw { response: { status } }; } }, setLookInto: next => { rows = next; }, setLoadingLookInto() {},
  });
  await load(); assert.equal(rows.length, 1); status = 403; await load(); assert.deepEqual(rows, []);
});
for (const missing of ['direct', 'lookInto']) test(`actual summary ${missing} unavailable retains known rail`, async () => {
  let state = { ...known }; const data = { ...full(0, 0), available: { direct: false, lookInto: false } };
  if (process.env.CP_TEST_SOURCE_REF) {
    const refresh = sourceFunction('main/messages/useMessagesUnread.js', 'refresh', {
      axios: { get: async () => ({ data }) }, setCounts: next => { state = next; },
    });
    await refresh();
  } else {
    const store = new MessageUnreadStore(async () => ({ data })); store.state = state; await store.refresh(); state = store.state;
  }
  assert.equal(state[missing], known[missing]); assert.equal(state.total, 16);
});
test('actual read ACK retires an earlier Look Into list response', async () => {
  let rows = [{ verseKey: 'same', verseId: 81, unreadCount: 8, targets: [{ threadId: 'dm-a', unreadCount: 8 }] }];
  const d = deferred(), stale = structuredClone(rows), lookIntoLoadRef = { current: { seq: 0, inFlight: 0, lifetime: 0 } };
  const env = { lookIntoLoadRef, nativeSessionBoundary: { capture: () => 1, current: () => true },
    axios: { get: () => d.promise, post: async () => ({ data: { ok: true } }) },
    setLookInto: next => { rows = typeof next === 'function' ? next(rows) : next; }, setLoadingLookInto() {},
    isNativeLookIntoTarget: () => false, announceMessagesRead() {},
  };
  const load = sourceFunction('main/messages/MessagesSection.jsx', 'loadLookInto', env);
  const mark = sourceFunction('main/messages/MessagesSection.jsx', 'markLookIntoRead', env);
  const pending = load({ silent: true }); await mark({ verseKey: 'same', verseId: 81, threadId: 'dm-a' });
  assert.equal(rows[0].unreadCount, 0); d.resolve({ data: { summaries: stale } }); await pending;
  assert.equal(rows[0].unreadCount, 0);
});
test('actual read ACK after account departure cannot publish or announce', async () => {
  let owned = true, updates = 0; const d = deferred();
  const mark = sourceFunction('main/messages/MessagesSection.jsx', 'markLookIntoRead', {
    lookIntoLoadRef: { current: { seq: 0, inFlight: 0, lifetime: 0 } }, nativeSessionBoundary: { capture: () => 1, current: () => owned },
    axios: { post: () => d.promise }, setLookInto: () => updates++, setLoadingLookInto() {},
    isNativeLookIntoTarget: () => false, announceMessagesRead: () => updates++,
  });
  const pending = mark({ verseKey: 'same', verseId: 81, threadId: 'dm-a' }); owned = false; d.resolve({ data: { ok: true } }); await pending;
  assert.equal(updates, 0);
});

test('native resume callback cannot restart a retired unread subscription', async () => {
  let callback, refreshes = 0, removes = 0, unsubscribes = 0;
  const registration = deferred();
  const store = { refresh: () => { refreshes++; }, invalidate() {} };
  const target = { addEventListener() {}, removeEventListener() {} };
  const start = sourceFunction('main/messages/useMessagesUnread.js', 'start', {
    window: target, document: target, setInterval: () => 1, clearInterval() {}, MESSAGES_READ_EVENT: 'read',
    subscribeToMessageSignals: () => ({ unsubscribe: () => { unsubscribes++; } }), isNativeTrial: () => true,
    App: { addListener: (_name, listener) => { callback = listener; return registration.promise; } },
  });
  start(store); assert.equal(refreshes, 1); store.stop(); store.stop();
  callback({ isActive: true }); assert.equal(refreshes, 1); assert.equal(store.active, false);
  registration.resolve({ remove: async () => { removes++; } }); await later();
  assert.equal(removes, 1); assert.equal(unsubscribes, 1);
});

test('native listener failure leaves the normal unread refresh usable', async () => {
  let refreshes = 0;
  const store = { refresh: () => { refreshes++; }, invalidate() {} };
  const target = { addEventListener() {}, removeEventListener() {} };
  const start = sourceFunction('main/messages/useMessagesUnread.js', 'start', {
    window: target, document: target, setInterval: () => 1, clearInterval() {}, MESSAGES_READ_EVENT: 'read',
    subscribeToMessageSignals: () => ({ unsubscribe() {} }), isNativeTrial: () => true,
    App: { addListener: async () => { throw Error('plugin unavailable'); } },
  });
  start(store); await later(); assert.equal(refreshes, 1); store.stop();
});
