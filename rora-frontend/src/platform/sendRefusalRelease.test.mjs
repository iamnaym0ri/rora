import test from 'node:test';
import assert from 'node:assert/strict';
import { createRecoveryStore } from './recoveryStore.js';
import { createSessionBoundary } from './sessionBoundary.js';
import { createReliableActions, DEFINITE_REFUSALS } from './reliableActions.js';

/**
 * Which first-POST answers release a submission's operation (reliableActions.js).
 *
 * A16, 6 Oct (runs/wm1/owner-failed-persist.json): a DM whose first POST was
 * answered 413 { message: "File too large" } showed "Not sent", but the journal
 * kept it as an unknown outcome (only 400/403/404/422 released), so leaving
 * Messages and coming back resumed it by itself and the server stored it (id
 * 277). On the iPhone the same kept operation held its conversation's one slot,
 * so the plain text typed after a refused video could not go either.
 *
 * Run: node --test src/platform/sendRefusalRelease.test.mjs
 */

const memory = () => { const values = new Map(); return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) }; };
const answered = (status, data = {}) => Object.assign(new Error(`status ${status}`), { response: { status, data } });
const missing = () => answered(404, { code: 'operation_not_found' });
const SEND = { kind: 'main_message', endpoint: '/rora/main/messages/send' };

// One device: storage that outlives restarts, and a fake API that stores a
// message once per operation ID unless told to answer otherwise.
function device() {
  const storage = memory(), posts = [], stored = new Map();
  let answer = null;
  const http = {
    post: async (url, body, { headers }) => {
      const key = headers['Idempotency-Key'];
      posts.push(key);
      if (answer) return answer(key);
      if (!stored.has(key)) stored.set(key, { id: 270 + stored.size + 1, text: body.text });
      return { data: { payload: stored.get(key) } };
    },
    get: async (url) => {
      const key = url.split('/').pop();
      if (!stored.has(key)) throw missing();
      return { data: { result: { payload: stored.get(key) } } };
    },
  };
  let ids = 0;
  const start = () => {
    const boundary = createSessionBoundary(); boundary.reset(7);
    // useReliableAction's body for a message without attachments.
    return createReliableActions({ store: createRecoveryStore({ storage }), boundary, http, uuid: () => `op-${++ids}`, buildBody: (snapshot) => snapshot.fields });
  };
  return { posts, stored, start, answer: (next) => { answer = next; } };
}

test('a first POST answered 413 or 415 is released: the server stored nothing, and no later run posts it', async () => {
  for (const [status, data] of [[413, { message: 'File too large' }], [413, '<html>413</html>'], [415, { code: 'request_failed' }]]) {
    const phone = device();
    phone.answer(() => { throw answered(status, data); });
    const actions = phone.start();
    await assert.rejects(actions.run(7, 'message:main:2', { snapshot: { format: 'json', fields: { threadId: 2, text: 'cue' } }, ...SEND }));
    assert.equal(actions.get(7, 'message:main:2').state, 'failed', `${status} is a definite refusal`);
    if (data?.message) assert.equal(actions.get(7, 'message:main:2').message, data.message);
    assert.equal(actions.clear(7, 'message:main:2'), true, `${status} releases the operation`);
    // Leaving Messages, or a restart: nothing is left to resume.
    phone.answer(null);
    const restarted = phone.start();
    assert.equal(restarted.get(7, 'message:main:2'), null);
    await assert.rejects(restarted.run(7, 'message:main:2'), /No compatible saved submission/);
    assert.equal(phone.posts.length, 1, 'posted once, never again by itself');
    assert.equal(phone.stored.size, 0, 'the server has no copy');
  }
});

test('the conversation slot is free after a released refusal: the next message goes at once', async () => {
  const phone = device();
  phone.answer(() => { throw answered(413, { message: 'File too large' }); });
  const actions = phone.start();
  await assert.rejects(actions.run(7, 'message:main:2', { snapshot: { format: 'json', fields: { text: 'video' } }, ...SEND }));
  assert.equal(actions.clear(7, 'message:main:2'), true);
  phone.answer(null);
  const sent = await actions.run(7, 'message:main:2', { snapshot: { format: 'json', fields: { text: 'plain text' } }, ...SEND });
  assert.equal(sent.data.payload.text, 'plain text');
  assert.deepEqual(phone.posts, ['op-1', 'op-2'], 'a new operation, posted once');
});

test('409 and 410 on a first POST are kept: those answers come with a receipt under the operation', async () => {
  for (const [status, code] of [[409, 'idempotency_conflict'], [409, 'conversation_closed'], [410, 'operation_expired']]) {
    const phone = device();
    phone.answer(() => { throw answered(status, { code }); });
    const actions = phone.start();
    await assert.rejects(actions.run(7, 'message:main:2', { snapshot: { format: 'json', fields: { text: 'cue' } }, ...SEND }));
    assert.equal(actions.get(7, 'message:main:2').state, 'unknown', `${status} ${code}`);
    assert.equal(actions.clear(7, 'message:main:2'), false, `${status} ${code} keeps the operation`);
  }
  assert.equal(DEFINITE_REFUSALS.includes(409) || DEFINITE_REFUSALS.includes(410), false);
});

test('a 413 after an unanswered try is kept: the earlier try may have been stored', async () => {
  const phone = device();
  phone.answer(() => { throw Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }); });
  const actions = phone.start();
  await assert.rejects(actions.run(7, 'message:main:2', { snapshot: { format: 'json', fields: { text: 'cue' } }, ...SEND }));
  phone.answer(() => { throw answered(413, { message: 'File too large' }); });
  await assert.rejects(actions.run(7, 'message:main:2'));
  assert.equal(actions.get(7, 'message:main:2').state, 'unknown');
  assert.equal(actions.clear(7, 'message:main:2'), false);
  assert.deepEqual(phone.posts, ['op-1', 'op-1'], 'one operation, never a second one');
});

test('discard drops a kept operation without a request, never while one of it is in flight', async () => {
  const phone = device();
  phone.answer(() => { throw answered(409, { code: 'conversation_closed' }); });
  const actions = phone.start();
  await assert.rejects(actions.run(7, 'message:main:2', { snapshot: { format: 'json', fields: { text: 'cue' } }, ...SEND }));
  // In flight: the answer would write it back, so it is not dropped.
  let release;
  phone.answer(() => new Promise((resolve, reject) => { release = () => reject(answered(409, { code: 'conversation_closed' })); }));
  const retrying = actions.run(7, 'message:main:2');
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(actions.discard(7, 'message:main:2'), false);
  release(); await assert.rejects(retrying);
  assert.equal(actions.get(7, 'message:main:2').state, 'unknown');
  const before = phone.posts.length;
  assert.equal(actions.discard(7, 'message:main:2'), true);
  assert.equal(actions.get(7, 'message:main:2'), null);
  assert.equal(phone.start().get(7, 'message:main:2'), null, 'gone after a restart too');
  assert.equal(phone.posts.length, before, 'deleting sends nothing');
});
