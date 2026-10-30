import test from 'node:test';
import assert from 'node:assert/strict';
import { heldTextDisposition, heldTextItems, readHeldOperation } from './heldText.js';
import { createReliableActions } from './reliableActions.js';
import { createRecoveryStore } from './recoveryStore.js';
import { createSessionBoundary } from './sessionBoundary.js';
import { sendFailureDecision } from './reliableSendPolicy.js';
const id = 'd6228950-0652-4bfe-b64f-ab9be95488c8';
const operation = { scope: 'route:verse_profile PATCH /:id/reader/profiles/me', id };
const scope = { surface: 'verse_profile', target: { type: 'verse_profile', id: '9999' }, context: { verseId: '9999' } };
const item = { ...scope, operation, heldId: id, kind: 'edit', state: 'held', committed: null, text: 'zqxv-canary-hold', createdAt: '2026-10-30T12:00:00Z' };
const error = (status, data) => Object.assign(Error('Fixture'), { response: { status, data } });
function device(http) {
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
  return () => {
    const boundary = createSessionBoundary(); boundary.reset(999);
    return createReliableActions({ store: createRecoveryStore({ storage }), boundary, http, uuid: () => id });
  };
}
const submit = actions => actions.run(999, 'fixture', { snapshot: { text: 'zqxv-canary-hold' }, endpoint: '/send', kind: 'main_message' });

test('.6 retains tri-state outcomes and rejects contradictory or malformed records', async () => {
  for (const state of ['held', 'released', 'refused', 'release_failed', 'expired', 'cancelled', 'unresolved']) {
    const committed = state === 'released' ? true : ['held', 'unresolved'].includes(state) ? null : false;
    const result = await readHeldOperation({ get: async () => ({ status: 200, data: { ok: true, item: { ...item, state, committed } } }) }, operation, scope);
    assert.equal(result.committed, committed);
    assert.equal(heldTextDisposition(result), committed === true ? 'sent' : committed === false ? 'unsent' : 'unknown');
  }
  for (const committed of ['false', 0, undefined, true, false]) {
    assert.throws(() => heldTextItems({ ok: true, items: [{ ...item, committed }] }, scope));
  }
  assert.equal(heldTextDisposition({ state: 'released', reason: 'operation_committed' }), 'sent');
  assert.equal(heldTextDisposition({ state: 'released', reason: 'any_reason' }), 'sent');
  assert.equal(heldTextDisposition({ state: 'refused' }), 'unknown');
  assert.equal(heldTextDisposition({ state: 'release_failed', reason: 'operation_committed' }), 'unknown');
});

for (const state of ['refused', 'release_failed', 'expired']) test(`RMS11 route failure then ${state}: read first, preserve draft, no replay across restart`, async () => {
  let sends = 0, reads = 0, gone = false;
  const launch = device({ post: async () => { sends++; throw error(500, { code: 'INTERNAL_ERROR' }); }, get: async () => {
    reads++; throw error(gone ? 404 : 422, gone ? { code: 'operation_not_found' } : { code: 'content_refused', state, committed: false });
  } });
  let actions = launch();
  await assert.rejects(submit(actions));
  assert.equal(actions.get(999, 'fixture').state, 'unknown');
  await assert.rejects(actions.run(999, 'fixture'));
  assert.equal(sends, 1); assert.equal(reads, 1);
  assert.equal(actions.get(999, 'fixture').state, 'failed');
  assert.equal(actions.get(999, 'fixture').operationDecided, true);
  actions = launch(); gone = true;
  await assert.rejects(actions.run(999, 'fixture'), { code: 'operation_decided' });
  assert.equal(sends, 1); assert.equal(reads, 1);
  assert.equal(actions.get(999, 'fixture').snapshot.text, 'zqxv-canary-hold');
  await actions.run(999, 'fixture', { checkOnly: true });
  await assert.rejects(actions.run(999, 'fixture'), { code: 'operation_decided' });
  assert.equal(sends, 1); assert.equal(reads, 2);
});

test('write won the race: status reports committed, never Not sent or a second write', async () => {
  let sends = 0;
  const actions = device({ post: async () => { sends++; throw error(500, {}); }, get: async () => { throw error(410, { code: 'operation_committed_unavailable', state: 'released', committed: true, reason: 'operation_committed' }); } })();
  await assert.rejects(submit(actions));
  await assert.rejects(actions.run(999, 'fixture'));
  assert.equal(actions.get(999, 'fixture').state, 'confirmed');
  assert.equal(actions.get(999, 'fixture').committedUnavailable, true);
  assert.equal(sends, 1);
});

test('released ACK without a domain receipt uses committed-unavailable, never fabricated content', async () => {
  const actions = device({ post: async () => ({ status: 200, data: { code: 'held_text_released', state: 'released', committed: true, reason: 'operation_committed' } }) })();
  await assert.rejects(submit(actions), value => value.response.status === 410 && sendFailureDecision(value, 0).action === 'committed');
  assert.equal(actions.get(999, 'fixture').state, 'confirmed');
});

test('queue terminal decisions prohibit retry; unknown or superseded legacy outcomes never imply refusal', () => {
  for (const state of ['refused', 'release_failed', 'expired', 'cancelled']) {
    const decision = sendFailureDecision(error(422, { code: 'content_refused', state, committed: false }), 2, { operationState: 'unknown' });
    assert.equal(decision.outcome, 'refused'); assert.equal(decision.retry, false);
  }
  for (const reason of [null, 'operation_committed', 'anything']) assert.equal(sendFailureDecision(error(422, { state: 'released', reason }), 0).action, 'committed');
  assert.equal(sendFailureDecision(error(409, { code: 'held_text_outcome_unknown', committed: null }), 0).outcome, 'unknown');
});
