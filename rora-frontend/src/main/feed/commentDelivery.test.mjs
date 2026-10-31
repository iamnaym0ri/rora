import test from 'node:test';
import assert from 'node:assert/strict';
import { commentDeliveryState } from './commentDelivery.js';
import { createReliableActions } from '../../platform/reliableActions.js';
import { createRecoveryStore } from '../../platform/recoveryStore.js';
import { createSessionBoundary } from '../../platform/sessionBoundary.js';

const pending = { v: 1, id: 'original', at: 1_000, attempts: 1, state: 'unknown' };
test('comment retry presentation refuses access loss, expiry, conflict and cancelled/confirmed operations', () => {
  assert.equal(commentDeliveryState(pending, { now: 2_000 }).retry, true);
  for (const extra of [{ stopped: true }, { failureStatus: 401 }, { failureStatus: 403 }, { failureStatus: 404 },
    { state: 'failed' }, { state: 'confirmed' }, { failureCode: 'operation_expired' }, { failureCode: 'idempotency_conflict' },
    { committedUnavailable: true }, { attempts: 6 }]) assert.equal(commentDeliveryState({ ...pending, ...extra }, { now: 2_000 }).retry, false);
  assert.equal(commentDeliveryState(pending, { now: 90_000_000 }).retry, false);
  assert.equal(commentDeliveryState(pending, { now: 2_000, canSend: false }).retry, false);
  for (const extra of [{ state: 'confirmed' }, { failureStatus: 403 }, { failureCode: 'operation_expired' }, { committedUnavailable: true }, { attempts: 6 }]) {
    const stopped = commentDeliveryState({ ...pending, ...extra, stopped: true }, { now: 90_000_000, canSend: false });
    assert.equal(stopped.recover, true, 'Local stop still permits read-only resolution');
    assert.equal(stopped.retry, false, 'Resolution never restarts submission');
  }
  assert.equal(commentDeliveryState({ ...pending, stopped: true, state: 'failed' }).recover, false);
  for (const extra of [{}, { stopped: true }, { noReceipt: true }]) {
    const accepted = commentDeliveryState({ ...pending, state: 'confirmed', ...extra });
    assert.match(accepted.label, /^Submission received\./, 'A successful response may be held, not delivered');
    assert.equal(accepted.retry, false);
  }
});

function harness(http) {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  const boundary = createSessionBoundary(); boundary.reset(30);
  const create = () => createReliableActions({ store: createRecoveryStore({ storage }), boundary, http, uuid: () => 'same-comment-id', buildBody: value => value.fields });
  return { create, boundary };
}
const intent = { snapshot: { format: 'json', fields: { text: 'Exact original text', parentId: 'root-2' }, files: [] }, kind: 'main_comment', endpoint: '/verses/2/reader/works/7/discussion', bodyOperationId: true };
test('Cancel survives restart, blocks resend and keeps original evidence for a later committed lookup', async () => {
  let posts = 0, reads = 0;
  const h = harness({ post: async () => { posts++; throw Error('lost answer'); }, get: async () => { reads++; return { data: { result: { interaction: { id: 'canonical', postId: '7', text: intent.snapshot.fields.text, parentId: 'root-2' } } } }; } });
  const actions = h.create();
  await assert.rejects(actions.run(30, 'discussion', intent));
  await actions.stop(30, 'discussion');
  const restarted = h.create();
  assert.equal(restarted.get(30, 'discussion').stopped, true);
  assert.deepEqual(restarted.get(30, 'discussion').snapshot, intent.snapshot);
  await assert.rejects(restarted.run(30, 'discussion'), { code: 'operation_stopped' });
  const result = await restarted.run(30, 'discussion', { checkOnly: true });
  assert.equal(result.data.interaction.id, 'canonical');
  assert.equal(posts, 1); assert.equal(reads, 1);
});
test('late cancelled POST cannot overwrite the durable stop marker', async () => {
  let answer, called;
  const dispatched = new Promise(resolve => { called = resolve; });
  const h = harness({ post: async () => { called(); return new Promise(resolve => { answer = resolve; }); } });
  const actions = h.create();
  const sending = actions.run(30, 'discussion', intent);
  const rejected = assert.rejects(sending, { code: 'operation_interrupted' });
  await dispatched;
  await actions.stop(30, 'discussion');
  answer({ data: { comment: { id: 'committed' } } });
  await rejected;
  assert.equal(actions.get(30, 'discussion').stopped, true);
  assert.equal(actions.get(30, 'discussion').attempts, 1);
  assert.equal(actions.get(30, 'discussion').id, 'same-comment-id');
});
