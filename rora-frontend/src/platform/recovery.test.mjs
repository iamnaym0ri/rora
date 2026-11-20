import test from 'node:test';
import assert from 'node:assert/strict';
import { createRecoveryStore, attachRecoveryBoundary, RECOVERY_KEY, RECOVERY_TTL } from './recoveryStore.js';
import { createSessionBoundary } from './sessionBoundary.js';
import { createReliableActions, ACTION_MAX_AGE } from './reliableActions.js';
import { createCallLifetime } from './callLifetime.js';
import { createReliableSendController } from '../blocks/features/channel-hub/runtime/send/reliableSendController.js';
const memory = () => { const values = new Map(); return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) }; };
const missing = () => Object.assign(new Error('not committed'), { response: { status: 404, data: { code: 'operation_not_found' } } });
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };

test('paired native comment JSON/header survives restart and explicit retry with one identity', async () => {
  const storage = memory(), store = createRecoveryStore({ storage }), boundary = createSessionBoundary(); boundary.reset(1);
  const sent = [];
  let committed = false;
  const http = {
    get: async () => { if (!committed) throw missing(); return { data: { result: { interaction: { id: 91, postId: 20 } } } }; },
    post: async (endpoint, body, config) => {
      sent.push({ endpoint, body, key: config.headers['Idempotency-Key'] });
      if (sent.length === 1) throw Error('request lost before server');
      committed = true;
      throw Error('response lost after commit');
    },
  };
  const options = { store, boundary, http, uuid: () => '2d13b96e-9382-491d-979c-ce5e63a2b865', buildBody: snapshot => snapshot.fields };
  const first = createReliableActions(options);
  await assert.rejects(first.run(1, 'native:20', { snapshot: { fields: { text: 'kept', parentId: null } }, kind: 'main_comment', endpoint: '/verses/7/reader/works/20/discussion', bodyOperationId: true }));
  const restarted = createReliableActions({ ...options, store: createRecoveryStore({ storage }) });
  await assert.rejects(restarted.run(1, 'native:20'));
  assert.deepEqual(sent[0], sent[1]);
  assert.equal(sent[0].body.operationId, sent[0].key);
  assert.equal(sent[0].body.parentId, null);
  const recovered = await restarted.run(1, 'native:20');
  assert.equal(recovered.data.interaction.id, 91);
  assert.equal(sent.length, 2, 'committed recovery must not POST again');
});

test('removing a submission during its initial checkpoint prevents dispatch and late resurrection', async () => {
  const checkpoint = deferred(), storage = memory();
  const store = createRecoveryStore({ storage: { ...storage, flush: () => checkpoint.promise } });
  const boundary = createSessionBoundary(); boundary.reset(1);
  let posts = 0;
  const actions = createReliableActions({ store, boundary, http: { post: async () => { posts++; return { data: {} }; } } });
  const sending = actions.run(1, 'thread', { snapshot: { text: 'kept caption' }, kind: 'main_message', endpoint: '/send' });
  const rejected = assert.rejects(sending, { code: 'operation_interrupted' });
  const removing = actions.cancelOperation(1, 'thread');
  checkpoint.resolve(true);
  assert.deepEqual(await removing, { state: 'cancelled', snapshot: { text: 'kept caption' } });
  await rejected;
  assert.equal(posts, 0);
  assert.equal(actions.get(1, 'thread'), null);
});

test('a failed deletion is never acknowledged as a saved cancellation', async () => {
  const store = createRecoveryStore({ storage: memory() }), boundary = createSessionBoundary(); boundary.reset(1);
  const actions = createReliableActions({ store, boundary, http: {} });
  const original = actions.prepare(1, 'thread', { snapshot: { text: 'kept caption' }, kind: 'main_message', endpoint: '/send' });
  store.removeAndFlush = async () => false;
  await assert.rejects(actions.cancelOperation(1, 'thread'), { code: 'operation_storage_unavailable' });
  assert.equal(actions.get(1, 'thread').id, original.id);
});

test('draft reload, bounded eviction, quota/corruption/future format, expiry and account reset', () => {
  const storage = memory(); let now = 1000;
  const store = createRecoveryStore({ storage, now: () => now, maxRows: 2 });
  const draft = { text: 'private draft', reply: { id: 9 }, selection: 6, files: [{ name: 'photo.png', size: 5 }] };
  assert.equal(store.put(1, 'draft:thread:9', draft), true);
  assert.deepEqual(createRecoveryStore({ storage, now: () => now }).get(1, 'draft:thread:9'), draft);
  assert.equal(store.get(2, 'draft:thread:9'), null);
  store.put(1, 'draft:thread:10', { text: 'second' }); store.put(1, 'draft:thread:11', { text: 'third' });
  assert.equal(store.get(1, 'draft:thread:9'), null);
  now += RECOVERY_TTL; assert.equal(store.get(1, 'draft:thread:11'), null);
  storage.setItem(RECOVERY_KEY, '{broken'); assert.equal(store.get(1, 'draft'), null); assert.equal(store.put(1, 'draft', draft), true);
  storage.setItem(RECOVERY_KEY, JSON.stringify({ v: 99, rows: ['keep opaque'] }));
  assert.equal(store.put(1, 'new', draft), false); assert.match(storage.getItem(RECOVERY_KEY), /keep opaque/);
  const quota = createRecoveryStore({ storage: { getItem: () => null, setItem: () => { throw Error('quota'); } } });
  assert.equal(quota.put(1, 'draft', draft), false);
  store.clear(); const boundary = createSessionBoundary(); attachRecoveryBoundary(store, boundary);
  store.put(1, 'draft', draft); boundary.reset(1); assert.deepEqual(store.get(1, 'draft'), draft);
  boundary.reset(1); assert.deepEqual(store.get(1, 'draft'), draft, 'restriction reset keeps recoverable work');
  // 2.2.19n addendum (owner: "keep drafts per account"): a switch keeps the account left's work for its return; the
  // account shown reads only its own. Signing out (no account next) erases that account's work only.
  boundary.reset(2); assert.deepEqual(store.get(1, 'draft'), draft, 'the account switched away from keeps its draft');
  assert.equal(store.get(2, 'draft'), null, 'and the account switched to never sees it');
  store.put(2, 'draft', { text: 'second account' });
  boundary.reset(null, { reason: 'logout' });
  assert.equal(store.get(2, 'draft'), null, 'logging out erases that account’s work');
  assert.deepEqual(store.get(1, 'draft'), draft, 'and only that account’s');
  boundary.reset(1, { reason: 'session_start' });
  assert.deepEqual(store.get(1, 'draft'), draft, 'a launch keeps every account’s work');
});

test('2.2.19n addendum: switching accounts back and forth keeps each account’s drafts apart', () => {
  const storage = memory(), store = createRecoveryStore({ storage }), boundary = createSessionBoundary();
  attachRecoveryBoundary(store, boundary);
  boundary.reset(28, { reason: 'session_start' });
  store.put(28, 'draft:comment:5242', { text: 'from 28' });
  boundary.reset(30, { reason: 'account_change' });
  store.put(30, 'draft:comment:5242', { text: 'from 30' });
  assert.deepEqual(store.get(30, 'draft:comment:5242'), { text: 'from 30' });
  assert.deepEqual(store.entries(30, 'draft:').map((row) => row.key), ['draft:comment:5242']);
  boundary.reset(28, { reason: 'account_change' });
  assert.deepEqual(store.get(28, 'draft:comment:5242'), { text: 'from 28' });
  // A session that ended (401, idle expiry) erases the account it ended for, as before, and leaves the other.
  boundary.reset(null, { reason: 'session_ended' });
  assert.equal(store.get(28, 'draft:comment:5242'), null);
  assert.deepEqual(store.get(30, 'draft:comment:5242'), { text: 'from 30' });
});

test('real journal survives committed/lost response; retry after restart resolves without another POST', async () => {
  const storage = memory(), store = createRecoveryStore({ storage }), boundary = createSessionBoundary(); boundary.reset(1);
  let posts = 0, committed = false;
  const http = { post: async () => { posts++; committed = true; throw Error('response lost'); }, get: async () => { if (!committed) throw missing(); return { data: { result: { id: 91 } } }; } };
  const first = createReliableActions({ store, boundary, http, uuid: () => 'operation-1' });
  await assert.rejects(first.run(1, 'thread:9', { snapshot: { fields: { text: 'first' } }, kind: 'main_message', endpoint: '/send' }));
  assert.equal(first.get(1, 'thread:9').state, 'unknown'); assert.equal(first.clear(1, 'thread:9'), false);
  const restarted = createReliableActions({ store: createRecoveryStore({ storage }), boundary, http });
  const result = await restarted.run(1, 'thread:9'); assert.equal(result.data.id, 91); assert.equal(posts, 1);
  assert.equal(restarted.get(1, 'thread:9').state, 'confirmed'); assert.equal(restarted.clear(1, 'thread:9'), true);
});

test('cancel, current account, durable-before-dispatch, explicit retry and attempt/age bounds', async () => {
  const storage = memory(), store = createRecoveryStore({ storage }), boundary = createSessionBoundary(); attachRecoveryBoundary(store, boundary); boundary.reset(1);
  let posts = 0, now = Date.now(); const waiting = deferred();
  const http = { get: async () => { throw missing(); }, post: async () => { posts++; await waiting.promise; return { data: { id: 1 } }; } };
  const actions = createReliableActions({ store, boundary, http, now: () => now });
  const sending = actions.run(1, 'post', { snapshot: { fields: { text: 'saved' } }, kind: 'main_post', endpoint: '/create' });
  assert.equal(actions.get(1, 'post').state, 'pending'); await Promise.resolve();
  actions.cancel(1, 'post'); waiting.resolve(); await assert.rejects(sending); assert.equal(actions.get(1, 'post').state, 'unknown');
  const before = posts; now += ACTION_MAX_AGE + 1; await assert.rejects(actions.run(1, 'post')); assert.equal(posts, before);
  now -= ACTION_MAX_AGE + 1; const pending = deferred(); http.post = async () => { posts++; return pending.promise; };
  const late = actions.run(1, 'other', { snapshot: {}, kind: 'main_message', endpoint: '/send' });
  const postsAtSwitch = posts;
  await Promise.resolve(); boundary.reset(2); pending.resolve({ data: {} }); await assert.rejects(late);
  // 2.2.19n addendum: the switch keeps account 1's cut-off send for account 1 (never account 2's to see), under its
  // own submission ID, so checking or retrying it later can never post it twice; the switch itself sends nothing.
  assert.equal(store.get(2, 'action:other'), null);
  const kept = store.get(1, 'action:other');
  assert.equal(kept?.state, 'pending');
  assert.equal(typeof kept?.id, 'string');
  assert.equal(posts, postsAtSwitch);
  const quota = createReliableActions({ store: { get: () => null, put: () => false }, boundary, http });
  await assert.rejects(quota.run(2, 'post', { snapshot: {}, kind: 'main_post', endpoint: '/create' }), /cannot save/);
});

test('receipt access refusal after a lost response never makes the uncertain send clearable', async () => {
  const store = createRecoveryStore({ storage: memory() }), boundary = createSessionBoundary(); boundary.reset(1);
  let posts = 0;
  const refusal = Object.assign(new Error('Access changed'), { response: { status: 403, data: {} } });
  const http = { post: async () => { posts++; throw Error('response lost'); }, get: async () => { throw refusal; } };
  const actions = createReliableActions({ store, boundary, http });
  await assert.rejects(actions.run(1, 'thread', { snapshot: {}, kind: 'main_message', endpoint: '/send' }));
  await assert.rejects(actions.run(1, 'thread', { checkOnly: true }));
  assert.equal(actions.get(1, 'thread').state, 'unknown');
  assert.equal(actions.clear(1, 'thread'), false); assert.equal(posts, 1);
  http.post = async () => { throw refusal; };
  await assert.rejects(actions.run(1, 'refused', { snapshot: {}, kind: 'main_message', endpoint: '/send' }));
  assert.equal(actions.get(1, 'refused').state, 'failed'); assert.equal(actions.clear(1, 'refused'), true);
});

test('peek asks the server by operation ID without the lock, a POST or a journal change', async () => {
  const store = createRecoveryStore({ storage: memory() }), boundary = createSessionBoundary(); boundary.reset(1);
  let posts = 0, gets = 0, committed = false; const answer = deferred();
  const http = {
    post: async () => { posts++; committed = true; return answer.promise; },
    get: async url => { gets++; assert.equal(url, '/rora/main/actions/main_message/operation-7'); if (!committed) throw missing(); return { data: { result: { payload: { id: 77 } } } }; },
  };
  const actions = createReliableActions({ store, boundary, http, uuid: () => 'operation-7' });
  assert.equal(await actions.peek(1, 'thread:9'), null, 'nothing journaled');
  const sending = actions.run(1, 'thread:9', { snapshot: { fields: { text: 'same words' } }, kind: 'main_message', endpoint: '/send' });
  // The POST is still waiting for its answer: run() would refuse (operation_busy); peek does not.
  await new Promise(resolve => setTimeout(resolve, 0));
  await assert.rejects(actions.run(1, 'thread:9', { checkOnly: true }), /already in progress/);
  const seen = await actions.peek(1, 'thread:9');
  assert.equal(seen.data.payload.id, 77); assert.equal(seen.reconciled, true);
  assert.equal(actions.get(1, 'thread:9').state, 'sending', 'the journal is untouched'); assert.equal(posts, 1);
  answer.resolve({ data: { payload: { id: 77 } } }); await sending;
  boundary.reset(2); assert.equal(await actions.peek(1, 'thread:9'), null, 'another account never asks');
  boundary.reset(1);
  const hanging = (url, body, { signal }) => new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(Error('aborted'))));
  const never = createReliableActions({ store: createRecoveryStore({ storage: memory() }), boundary, http: { get: async () => { gets++; throw missing(); }, post: hanging }, uuid: () => 'operation-8' });
  const hung = never.run(1, 'other', { snapshot: {}, kind: 'main_message', endpoint: '/send' });
  await new Promise(resolve => setTimeout(resolve, 0));
  const before = gets; assert.equal(await never.peek(1, 'other'), null, 'not committed'); assert.equal(gets, before + 1);
  never.cancel(1, 'other'); await assert.rejects(hung); assert.equal(never.get(1, 'other').state, 'unknown');
  const failing = createReliableActions({ store, boundary, http: { get: async () => { throw Object.assign(Error('unavailable'), { response: { status: 503, data: {} } }); } } });
  await assert.rejects(failing.peek(1, 'thread:9'), /unavailable/, 'an unknown answer stays unknown');
});

test('call leave/background closes tracks; late permission completion cannot reopen the old room', () => {
  const calls = []; const room = name => ({ localParticipant: { trackPublications: new Map([[1, { track: { stop: () => calls.push(`${name}:stop`) } }]]) }, disconnect: () => { calls.push(`${name}:disconnect`); return Promise.resolve(); } });
  const lifetime = createCallLifetime(), old = room('old'), next = room('next');
  const ticket = lifetime.adopt(old); lifetime.release();
  const nextTicket = lifetime.adopt(next);
  assert.equal(lifetime.valid(old, ticket, { track: { stop: () => calls.push('late:stop') } }), false);
  assert.ok(calls.includes('late:stop')); assert.ok(calls.includes('old:disconnect'));
  assert.equal(calls.includes('next:disconnect'), false); assert.equal(lifetime.valid(next, nextTicket), true);
  lifetime.release(); assert.ok(calls.includes('next:stop'));
});

test('Channel Hub deadline releases a hung send without automatic retry', async () => {
  let calls = 0;
  const controller = createReliableSendController({ attemptTimeoutMs: 5, transport: { send: () => { calls++; return new Promise(() => {}); } } });
  controller.bindScope({ accountId: 1, verseId: 2, roomId: 3, channelId: 4 }, { canWrite: true });
  controller.setDraftText('bounded wait');
  const sending = controller.send();
  await new Promise(resolve => setTimeout(resolve, 15)); await sending;
  assert.equal(controller.getViewModel().phase, 'failed_retryable');
  assert.equal(controller.getViewModel().failure.ambiguous, true); assert.equal(calls, 1);
  controller.dispose();
});
