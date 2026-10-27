import test from 'node:test';
import assert from 'node:assert/strict';
import { commandOutcome } from '../../src/commands/commandOutcome.js';
import { createRecoveryStore } from '../../src/platform/recoveryStore.js';
import { sourceFunction } from './cpSourceHarness.mjs';
import { reportTargetLabel, memberRoleLabel, openReportCount } from '../fixtures/verse-cp02-presentation.js';

test('RC-INC1-05: Retry-After seconds and date are honoured; absent/expired headers never retry instantly', () => {
  const now = Date.parse('2026-10-26T01:00:00Z');
  for (const [header, wait] of [['3600', 3600000], ['Mon, 26 Oct 2026 02:00:00 GMT', 3600000], [undefined, 60000], ['-1', 1000]]) {
    const out = commandOutcome({ now, response: { status: 429, data: { code: 'INVITE_RATE_LIMIT_ACTOR' }, headers: { 'retry-after': header } } });
    assert.equal(out.outcomeState, 'unavailable'); assert.equal(out.rateLimited, true);
    assert.equal(out.retryAt - now, wait); assert.equal(out.message, 'Not saved. Try again later.');
  }
});
test('CP02-IOS-01: real account-scoped operation store survives remount; wrong operation cannot settle it', async () => {
  let raw = null;
  const store = createRecoveryStore({ storage: { getItem: () => raw, setItem: (_key, value) => { raw = value; } } });
  const useOperation = sourceFunction('commands/pages/useCommandOperation.js', 'useCommandOperation', {
    useContext: () => ({ user: { id: 999071 } }), AuthContext: {}, useState: () => [0, () => {}], useRef: value => ({ current: value }),
    recoveryOwner: () => () => true, recoveryStore: store,
  });
  const first = useOperation('fixture:role');
  const operation = { operationId: 'fixture-operation-1', method: 'patch', url: '/__cp02/role', body: { name: 'Community helper' }, phase: 'submitting' };
  assert.equal(await first.begin(operation), true);
  assert.equal(await first.checkpoint({ ...operation, phase: 'uncertain' }), true);
  const remount = useOperation('fixture:role');
  assert.deepEqual(remount.pending.body, operation.body);
  assert.equal(await remount.begin({ ...operation, operationId: 'fixture-operation-2' }), false);
  assert.equal(await remount.settle('wrong-id'), false);
  assert.equal(await remount.checkpoint({ ...operation, operationId: 'wrong-id' }), false);
  assert.equal(remount.current().phase, 'uncertain');
  assert.equal(await remount.settle(operation.operationId), true);
  assert.equal(useOperation('fixture:role').pending, null);
});
test('RC-INC1-04: member/message/held context never implies a missing target', () => {
  assert.equal(reportTargetLabel({ kind: 'member', displayName: 'Sample persona' }), 'Sample persona');
  assert.equal(reportTargetLabel({ kind: 'message', excerpt: 'A sample message' }), 'A sample message');
  assert.match(reportTargetLabel({ kind: 'message', held: true, channel: 'general' }), /awaiting review/);
  assert.equal(reportTargetLabel(null), 'Details couldn’t be loaded');
  assert.match(reportTargetLabel({ kind: 'message', gone: true }), /no longer available/);
});
test('RC-INC1-06: role labels come from the projection; counts exclude other statuses and resolved items', () => {
  assert.equal(memberRoleLabel({ custom_role: 'helper' }, { roles: [{ id: 'helper', label: 'Reader guide' }] }), 'Reader guide');
  assert.equal(memberRoleLabel({ custom_role: 'helper' }, { roles: [] }), 'Role details unavailable');
  assert.equal(openReportCount([{ id: 1, status: 'open' }, { id: 2, status: 'reviewing' }, { id: 3, status: 'resolved' }, { id: 4, status: 'open' }], 4), 1);
});
