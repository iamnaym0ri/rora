import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthoredPosts } from '../../src/verses/authoredPosts.js';
import { createSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { isEmptyMessageDraft } from '../../src/platform/emptyMessageDraft.js';
import { sourceFunction } from './cpSourceHarness.mjs';
import { createRecoveryStore } from '../../src/platform/recoveryStore.js';
import { subscribeRestoredDraft } from '../../src/platform/restoredDraft.js';

const scope = { account: 999, verseId: 998, persona: 997 };
function fixture() {
  const boundary = createSessionBoundary(); boundary.reset(999);
  let now = 1_000, count = 0; const revoked = [];
  const cache = createAuthoredPosts({ boundary, now: () => now, limit: 2,
    url: { createObjectURL: () => `blob:fixture-${++count}`, revokeObjectURL: value => revoked.push(value) } });
  const remember = (id = 995) => cache.remember(scope, { id, caption: '[sweep-test] shape', visibility: 'private',
    media: [{ file: new File(['benign'], 'shape.png', { type: 'image/png' }), kind: 'image' }] });
  return { cache, boundary, revoked, remember, expire: () => { now += 600_001; } };
}
test('confirmed own receipt is available immediately with independent local bytes; all scope boundaries deny it', () => {
  const h = fixture(); h.remember();
  const [post] = h.cache.merge(scope, []);
  assert.equal(post.id, 995); assert.equal(post.media[0].url, 'blob:fixture-1');
  for (const other of [{ account: 996 }, { verseId: 996 }, { persona: 996 }]) {
    assert.deepEqual(h.cache.merge({ ...scope, ...other }, []), []);
  }
  assert.equal(h.cache.read(scope).length, 1);
});
test('canonical metrics and removal win; held local bytes never appear on another post', () => {
  const h = fixture(); h.remember();
  const server = { id: 995, likes: 2, moderation: { moderationState: 'quarantined' }, media: [{ url: '/media/v1/held' }] };
  let posts = h.cache.merge(scope, [server, { id: 994, media: [{ url: '/other' }] }]);
  assert.equal(posts.length, 2); assert.equal(posts[0].likes, 2); assert.equal(posts[0].media[0].url, 'blob:fixture-1');
  assert.equal(posts[1].media[0].url, '/other');
  posts = h.cache.merge(scope, [{ ...server, moderation: { admission: { state: 'refused' } } }]);
  assert.equal(posts[0].media[0].url, '/media/v1/held'); assert.equal(h.cache.read(scope).length, 0);
  assert.deepEqual(h.revoked, ['blob:fixture-1']);
});
test('delete, session reset, expiry and bounded eviction release local bytes', () => {
  const h = fixture(); h.remember(1); h.remember(2); h.remember(3);
  assert.deepEqual(h.revoked, ['blob:fixture-1']);
  h.cache.forget(scope, 2); assert.equal(h.cache.read(scope).length, 1);
  h.boundary.reset(996); assert.equal(h.cache.read(scope).length, 0); assert.equal(h.revoked.length, 3);
  h.boundary.reset(999); h.remember(4); h.expire(); assert.equal(h.cache.read(scope).length, 0); assert.equal(h.revoked.length, 4);
});
test('no receipt or current account means no local post', () => {
  const h = fixture(); h.remember(null); h.boundary.reset(null); h.remember();
  assert.deepEqual(h.cache.read(scope), []);
});
test('only known empty message envelopes qualify for retirement', () => {
  const empty = { text: '', reply: null, files: [], selection: 0, gifHint: false, fileRefusal: '' };
  assert.equal(isEmptyMessageDraft(empty), true);
  for (const data of [{ text: 'draft' }, { reply: { id: 'reply' } }, { files: ['image'] }, { fileRefusal: 'refused' },
    { futureRecoveryFlag: true }, { operation: {} }, { missingFiles: ['shape.png'] }, { text: ' ' }]) {
    assert.equal(isEmptyMessageDraft({ ...empty, ...data }), false);
  }
  assert.equal(isEmptyMessageDraft(null), false);
});
test('durable draft hook retires empty envelopes on mount and after send, keeps live edits and foreign owners', async () => {
  let disk, active = true;
  const store = createRecoveryStore({ storage: { getItem: () => disk, setItem: (_, value) => { disk = value; }, flush: async () => true } });
  const initial = { text: '', reply: null, fileRefusal: '' };
  store.put(999, 'draft:room', initial); store.put(999, 'unrelated', { text: 'keep' });
  const effects = [];
  const hook = sourceFunction('platform/useDurableDraft.js', 'useDurableDraft', {
    AuthContext: {}, useContext: () => ({ user: { id: 999 } }), identity: value => value, subscribeRestoredDraft,
    useRef: value => ({ current: value }), useState: value => [typeof value === 'function' ? value() : value, () => {}],
    useCallback: fn => fn, useEffect: fn => effects.push(fn), recoveryStore: store, recoveryOwner: () => () => active,
  });
  const [, set] = hook('room', initial, { isEmpty: isEmptyMessageDraft });
  effects.forEach(fn => fn()); await store.flush();
  assert.equal(store.get(999, 'draft:room'), null);
  set({ ...initial, text: 'keep new prose' }); assert.equal(store.get(999, 'draft:room').text, 'keep new prose');
  active = false; set(initial); assert.equal(store.get(999, 'draft:room').text, 'keep new prose');
  active = true; set(initial); await store.flush(); assert.equal(store.get(999, 'draft:room'), null);
  assert.equal(store.get(999, 'unrelated').text, 'keep');
});
test('completed Reader creation retires its panel origin; ordinary cancel still returns to the panel', () => {
  const path = 'commands/useRecipePanelReturn.js';
  let origin = { payload: { initialSection: 'recipe' } }, refreshes = 0, emitted = [];
  const enteredEditor = { current: true }, setOrigin = value => { origin = value; };
  const complete = sourceFunction(path, 'completeToContent', { setOrigin, enteredEditor });
  complete(); assert.equal(origin, null); assert.equal(enteredEditor.current, false);
  const back = sourceFunction(path, 'returnToPanel', { origin: { payload: { initialSection: 'recipe' } }, setOrigin, enteredEditor,
    refreshRecipeState: () => { refreshes++; }, emitIntent: value => emitted.push(value) });
  back(); assert.equal(refreshes, 1); assert.equal(emitted[0].type, 'OPEN_COMMAND_PANEL');
});
test('room original seed cleanup only removes the confirmed UUID under its current owner and target', async () => {
  const id = '00000000-0000-4000-8000-000000000001', values = new Map([[id, { self: 997 }], ['unrelated', { text: 'keep' }]]);
  let owner = true, deleted = [], active = { current: 'scope' };
  const remove = sourceFunction('platform/useRoomFailureRemoval.jsx', 'removed', {
    enabled: true, nativeMessageUuid: value => value === id, recoveryOwner: () => () => owner,
    account: 999, self: 997, mounted: { current: true }, active, identity: 'scope', originalKey: x => x,
    recoveryStore: { get: (_, key) => values.get(key), removeAndFlush: async (_, key) => { values.delete(key); deleted.push(key); return true; } },
    retained: { current: new Map([[id, 'bytes']]) },
  });
  owner = false; assert.equal(await remove(id), false); owner = true;
  active.current = 'other'; assert.equal(await remove(id), false); active.current = 'scope';
  values.set(id, { self: 996 }); assert.equal(await remove(id), false); values.set(id, { self: 997 });
  assert.equal(await remove(id), true); assert.deepEqual(deleted, [id]); assert.ok(values.has('unrelated'));
});
