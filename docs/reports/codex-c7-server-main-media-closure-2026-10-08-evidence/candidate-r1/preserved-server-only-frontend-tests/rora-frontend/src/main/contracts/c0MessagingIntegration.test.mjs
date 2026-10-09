import test from 'node:test';
import assert from 'node:assert/strict';
import { fullLoadLimit, olderBeyondReread, pagingAfter } from '../messages/lib/threadPaging.js';
import { createRecoveryStore } from '../../platform/recoveryStore.js';
import { createSessionBoundary } from '../../platform/sessionBoundary.js';
import { createReliableActions } from '../../platform/reliableActions.js';

// Independent integration review cases; imported C0 runtime files stay exact.
const memory = () => {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
};
const row = id => ({ id, createdAt: new Date(Date.UTC(2026, 9, 5, 10) + id * 1000).toISOString(), text: `message ${id}` });

test('a 320-row reread retains the older page while applying server edits and deletes inside its 200-row window', () => {
  const shown = Array.from({ length: 320 }, (_, i) => row(i + 1));
  // Five new rows, one removed row and one edited row: the latest 200 starts at 125.
  const snapshot = Array.from({ length: 201 }, (_, i) => row(i + 125))
    .filter(message => message.id !== 200)
    .map(message => message.id === 250 ? { ...message, text: 'edited by server' } : message);
  assert.equal(fullLoadLimit({ reread: true, shown: shown.length }), 200);
  assert.equal(snapshot.length, 200);
  const retained = olderBeyondReread(shown, snapshot);
  const merged = [...retained, ...snapshot];
  assert.deepEqual(retained.map(message => message.id), Array.from({ length: 124 }, (_, i) => i + 1));
  assert.equal(merged.length, 324);
  assert.equal(new Set(merged.map(message => message.id)).size, merged.length);
  assert.equal(merged.some(message => message.id === 200), false);
  assert.equal(merged.find(message => message.id === 250).text, 'edited by server');
  assert.equal(merged.at(-1).id, 325);
  const paging = { hasMore: true, nextBefore: shown[0].createdAt, limit: 40 };
  assert.equal(pagingAfter(paging, { hasMore: false, nextSince: 'newest|325' }, 'since').nextBefore, paging.nextBefore);
  // Retained rows outside the window are intentionally not a server freshness proof.
  assert.equal(retained[0], shown[0]);
});

test('deliberately identical sends reconcile to distinct receipt IDs after their responses are lost', async () => {
  const boundary = createSessionBoundary(); boundary.reset(7);
  const store = createRecoveryStore({ storage: memory() });
  const operationIds = ['00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002'];
  const receipts = new Map(), requested = []; let posts = 0;
  const http = {
    post: async (_url, _body, options) => {
      const id = options.headers['Idempotency-Key'];
      receipts.set(id, { message: 'Message sent', threadId: 9, payload: { id: ++posts, text: 'same words' } });
      throw new Error('response lost');
    },
    get: async url => {
      requested.push(url);
      return { data: { state: 'confirmed', operationId: url.split('/').at(-1), result: receipts.get(url.split('/').at(-1)) } };
    },
  };
  const actions = createReliableActions({ store, boundary, http, uuid: () => operationIds[posts] });
  const resolved = [];
  for (const operationId of operationIds) {
    await assert.rejects(actions.run(7, 'thread:9', { snapshot: { fields: { text: 'same words' } }, endpoint: '/send', kind: 'main_message' }), /response lost/);
    const journal = actions.get(7, 'thread:9');
    const peek = await actions.peek(7, 'thread:9');
    assert.equal(requested.at(-1), `/rora/main/actions/main_message/${operationId}`);
    assert.deepEqual(actions.get(7, 'thread:9'), journal, 'peek cannot settle or replace the durable intent');
    const retry = await actions.run(7, 'thread:9');
    assert.deepEqual(retry.data, peek.data);
    resolved.push(retry.data.payload.id);
    assert.equal(actions.clear(7, 'thread:9'), true);
  }
  assert.deepEqual(resolved, [1, 2]);
  assert.equal(posts, 2, 'receipt recovery never dispatches an extra identical send');
});

test('a receipt arriving after account reset cannot settle the new account view', async () => {
  const boundary = createSessionBoundary(); boundary.reset(7);
  const store = createRecoveryStore({ storage: memory() });
  let resolve;
  const answer = new Promise(done => { resolve = done; });
  const actions = createReliableActions({ store, boundary, http: { post: async () => { throw Error('lost'); }, get: () => answer }, uuid: () => '00000000-0000-4000-8000-000000000003' });
  await assert.rejects(actions.run(7, 'thread:9', { snapshot: {}, endpoint: '/send', kind: 'main_message' }));
  const checking = actions.peek(7, 'thread:9');
  boundary.reset(8);
  resolve({ data: { result: { threadId: 9, payload: { id: 1 } } } });
  assert.equal(await checking, null);
  assert.equal(actions.get(8, 'thread:9'), null);
});

test('committed but now inaccessible receipt never retries the POST or labels the journal refused', async () => {
  const boundary = createSessionBoundary(); boundary.reset(7);
  const store = createRecoveryStore({ storage: memory() }); let posts = 0;
  const gone = Object.assign(Error('gone'), { response: { status: 410, data: { code: 'operation_committed_unavailable', committed: true } } });
  const actions = createReliableActions({ store, boundary, http: { post: async () => { posts++; throw Error('lost'); }, get: async () => { throw gone; } }, uuid: () => '00000000-0000-4000-8000-000000000004' });
  await assert.rejects(actions.run(7, 'thread:9', { snapshot: {}, endpoint: '/send', kind: 'main_message' }));
  await assert.rejects(actions.peek(7, 'thread:9'), error => error === gone);
  assert.equal(actions.get(7, 'thread:9').state, 'unknown', 'read-only peek cannot mutate the journal');
  assert.equal(actions.clear(7, 'thread:9'), false);
  await assert.rejects(actions.run(7, 'thread:9'), error => error === gone);
  assert.equal(actions.get(7, 'thread:9').state, 'confirmed');
  assert.equal(actions.clear(7, 'thread:9'), true);
  assert.equal(posts, 1);
});
