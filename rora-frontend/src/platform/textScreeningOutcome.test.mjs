import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { textScreeningOutcome } from './textScreeningOutcome.js';
import { sendFailureDecision } from './reliableSendPolicy.js';
import { createReliableActions } from './reliableActions.js';
const fixture = JSON.parse(readFileSync(new URL('../../../docs/reports/platform-sweep-2026-10/server/contracts/text-screening-fixtures.json', import.meta.url)));
const errorFor = name => ({ response: { status: fixture.cases[name].response.status, data: fixture.cases[name].response.body } });

test('exact refusal copy and local guidelines link, with no automatic send retry', () => {
  assert.deepEqual(textScreeningOutcome(errorFor('refused')), { refused: true, message: "This message can't be sent", guidelinesPath: '/community-guidelines' });
  for (const name of ['refused', 'unavailable']) {
    assert.equal(sendFailureDecision(errorFor(name), 0).action, 'stop');
    assert.equal(sendFailureDecision(errorFor(name), 0).outcome, 'refused');
    assert.equal(sendFailureDecision(errorFor(name), 1, { operationState: 'unknown' }).outcome, 'unknown');
  }
  assert.equal(textScreeningOutcome({ response: { status: 503, data: { code: 'content_refused' } } }), null);
  assert.equal(textScreeningOutcome({ response: { status: 422, data: { code: 'unrelated' } } }), null);
});
test('first screening-unavailable preserves the payload as failed, later refusal cannot erase an uncertain commit', async () => {
  for (const ambiguousFirst of [false, true]) {
    const rows = new Map(); let posts = 0;
    const store = { get: (a, k) => rows.get(k), put: (a, k, v) => (rows.set(k, v), true), flush: async () => true };
    const boundary = { capture: () => 1, current: () => true, account: () => 30, onReset: () => {} };
    const http = { get: async () => { throw { response: { status: 404, data: { code: 'operation_not_found' } } }; }, post: async () => { posts++; if (ambiguousFirst && posts === 1) throw Error('timeout'); throw errorFor('unavailable'); } };
    const actions = createReliableActions({ store, boundary, http, uuid: () => 'fixture-op' });
    const snapshot = { text: '[sweep-test] zqxv-canary-refuse' };
    await assert.rejects(actions.run(30, 'fixture', { snapshot, endpoint: '/fixture', kind: 'message', files: [] }));
    if (ambiguousFirst) await assert.rejects(actions.run(30, 'fixture'));
    const saved = actions.get(30, 'fixture');
    assert.deepEqual(saved.snapshot, snapshot);
    assert.equal(saved.state, ambiguousFirst ? 'unknown' : 'failed');
  }
});
