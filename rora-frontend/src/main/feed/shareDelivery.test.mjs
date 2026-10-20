import test from 'node:test';
import assert from 'node:assert/strict';
import { deliverShares } from './shareDelivery.js';
import { createReliableActions } from '../../platform/reliableActions.js';

function fixture() {
  const rows = new Map(), calls = [], release = new Map(), progress = {};
  let counter = 0, lose = new Set([2]), status = 'missing', owned = true;
  const actions = createReliableActions({
    store: { get: (_, key) => rows.get(key), put: (_, key, value) => { rows.set(key, value); return true; }, remove: (_, key) => rows.delete(key), flush: async () => true },
    boundary: { capture: () => 1, current: value => value === 1 && owned, account: () => 999, onReset: () => {} },
    uuid: () => `operation-${++counter}`, buildBody: snapshot => snapshot.fields,
    http: {
      get: async url => {
        calls.push({ method: 'get', url });
        if (status === 'committed') return { data: { result: { threadId: 'thread', payload: { id: 'message-2' } } } };
        throw { response: { status: status === 'missing' ? 404 : 503, data: { code: status === 'missing' ? 'operation_not_found' : 'operation_status_unavailable' } } };
      },
      post: async (url, body, config) => {
        calls.push({ method: 'post', body, id: config.headers['Idempotency-Key'] });
        await new Promise(resolve => release.set(body.friendId, resolve));
        if (lose.has(body.friendId)) throw Error('response lost');
        return { data: { shared: true, committed: true, deliveredToUserId: body.friendId, operationId: config.headers['Idempotency-Key'], messageId: `message-${body.friendId}`, threadId: 'thread' } };
      },
    },
  });
  const handles = [1, 2, 3].map(id => ({ friend: { userId: id }, handle: {
    get: () => actions.get(999, String(id)),
    prepare: body => actions.prepare(999, String(id), { snapshot: { format: 'json', fields: body, files: [] }, kind: 'main_message', endpoint: '/rora/main/feed/share' }),
    send: () => actions.run(999, String(id)), clear: () => actions.clear(999, String(id)),
  } }));
  const options = { contentId: '100', contentType: 'verse', owns: () => owned, progress: (id, state) => { progress[id] = state; } };
  return { handles, options, calls, release, progress, lose: value => { lose = new Set(value); }, status: value => { status = value; }, reset: () => { owned = false; } };
}
const tick = () => new Promise(resolve => setImmediate(resolve));

test('all recipients start before any response; completion keeps each row and retry preserves original ID/body', async () => {
  const f = fixture(), promise = deliverShares(f.handles, f.options);
  await tick(); assert.equal(f.release.size, 3);
  assert.deepEqual(Object.values(f.progress).map(row => row.status), ['sending', 'sending', 'sending']);
  f.release.forEach(resolve => resolve());
  assert.deepEqual(await promise, [true, false, true]);
  assert.deepEqual(Object.values(f.progress).map(row => row.status), ['sent', 'failed', 'sent']);
  const original = f.calls.find(call => call.body?.friendId === 2);
  f.lose([]);
  const retry = deliverShares([f.handles[1]], f.options);
  await tick(); f.release.get(2)(); await retry;
  assert.deepEqual(f.calls.filter(call => call.body?.friendId === 2), [original, original]);
  assert.equal(f.calls[3].method, 'get');
  assert.equal(f.progress[2].status, 'sent');
});

test('uncertain status forbids resend; a committed status reconciles without another write', async () => {
  const f = fixture(), first = deliverShares([f.handles[1]], f.options);
  await tick(); f.release.get(2)(); await first;
  f.status('unavailable'); await deliverShares([f.handles[1]], f.options);
  assert.equal(f.calls.filter(call => call.method === 'post').length, 1);
  f.status('committed'); await deliverShares([f.handles[1]], f.options);
  assert.equal(f.calls.filter(call => call.method === 'post').length, 1);
  assert.equal(f.progress[2].status, 'sent');
});

test('account reset does not acknowledge or start another recipient', async () => {
  const f = fixture(), first = deliverShares([f.handles[0]], f.options);
  await tick(); f.reset(); f.release.get(1)(); await first;
  await deliverShares([f.handles[2]], f.options);
  assert.equal(f.calls.length, 1);
  assert.notEqual(f.progress[1].status, 'sent');
});
