import test from 'node:test';
import assert from 'node:assert/strict';
import { createControlRecovery } from '../../src/commands/controlRecovery.js';
import { reportChangeResult, mergeReportDecision, reportStatusMessage } from '../../src/commands/governanceContract.js';
import { sourceFunction, operationHarness, stateStore } from './cpSourceHarness.mjs';
import { commandOutcome } from '../../src/commands/commandOutcome.js';

const room = { id: 7, name: 'Field notes', topic: 'Reading', is_private: false, channels: [{ id: 9, name: 'Welcome', slug: 'welcome', topic: 'Start here' }] };
const operation = (url, method, body) => ({ operationId: 'same-operation', phase: 'submitting', url: `/verses/71${url}`, method, body, fields: { name: body?.name }, previousValues: {} });
const recovery = api => createControlRecovery(api, { verseId: 71, actorId: 30, ownerId: 28 });
const answer = data => ({ status: 200, data });

test('room and channel reads compare every submitted field, including a leftover submitting operation', async () => {
  let reads = 0;
  const recover = recovery({ get: async () => { reads++; return answer({ rooms: [room] }); } });
  assert.equal((await recover(operation('/rooms', 'post', { name: room.name, topic: room.topic, is_private: false }))).confirmed, true);
  assert.equal((await recover(operation('/rooms/7', 'patch', { name: room.name, topic: 'Different' }))).canRetry, true);
  assert.equal((await recover(operation('/rooms/7/channels', 'post', { slug: 'welcome', name: 'Welcome' }))).confirmed, true);
  assert.equal((await recover(operation('/channels/9', 'patch', { topic: 'Start here' }))).confirmed, true);
  assert.equal((await recover(operation('/rooms', 'post', { name: room.name, topic: 'Different' }))).finished, true);
  assert.equal(reads, 5);
});

test('room/channel retry reads first, resends exact payload once, and reads after a D conflict', async () => {
  const calls = []; let created = false;
  const recover = recovery({ get: async url => { calls.push(['get', url]); return answer({ rooms: created ? [room] : [] }); },
    post: async (url, body) => { calls.push(['post', url, body]); created = true; throw { response: { status: 409 } }; } });
  const pending = operation('/rooms', 'post', { name: room.name, topic: room.topic, is_private: false });
  assert.equal((await recover(pending)).canRetry, true);
  assert.equal(calls.length, 1);
  assert.equal((await recover(pending, { retry: true })).confirmed, true);
  assert.deepEqual(calls.map(c => c[0]), ['get', 'get', 'post', 'get']);
  assert.deepEqual(calls[2][2], pending.body);
  assert.equal(pending.operationId, 'same-operation');
});

test('failed status read, changed account and other Verse never resend', async () => {
  let writes = 0;
  const api = { get: async () => { throw new Error('offline'); }, patch: async () => { writes++; } };
  const pending = operation('/rooms/7', 'patch', { name: 'New' });
  assert.match((await recovery(api)(pending, { retry: true })).message, /couldn’t be loaded/);
  api.get = async () => answer({ rooms: [room] });
  await recovery(api)(pending, { retry: true, live: () => false });
  assert.equal(recovery(api).supports({ ...pending, url: '/verses/72/rooms/7' }), false);
  assert.equal(writes, 0);
});

test('archive checks active list; invite creation lists without minting or recovering a secret', async () => {
  const calls = [];
  const api = { get: async url => { calls.push(url); return answer(url.endsWith('/invites')
    ? { invites: [{ id: 8, token_tail: 'abc123', status: 'active' }] } : { rooms: [] }); }, post: () => assert.fail('no mint') };
  assert.equal((await recovery(api)(operation('/rooms/7', 'delete', {}))).confirmed, true);
  const result = await recovery(api)(operation('/invites', 'post', { expires_in_days: 7 }), { retry: true });
  assert.equal(result.finished, true); assert.equal(result.confirmed, undefined);
  assert.match(result.message, /Creation is still unconfirmed/);
  assert.deepEqual(result.links, [{ id: 8, tail: 'abc123', status: 'active' }]);
});

test('an archive still present in the active list is unconfirmed; empty DELETE body is not a match', async () => {
  const recover = recovery({ get: async () => answer({ rooms: [room] }) });
  for (const url of ['/rooms/7', '/channels/9']) {
    const result = await recover(operation(url, 'delete', {}));
    assert.equal(result.confirmed, false);
    assert.equal(result.canRetry, true);
  }
});

test('report recovery distinguishes another actor and never asserts a content effect', async () => {
  const winner = { id: 1, status: 'resolved', resolved_by: 28, resolution_note: 'Done' };
  const recover = recovery({ get: async () => answer({ available: true, report: winner }), patch: () => assert.fail('winner never resent') });
  const result = await recover(operation('/moderation/reports/1', 'patch', { status: 'resolved', resolution_note: 'Done' }));
  assert.equal(result.finished, true); assert.equal(result.conflict, true);
  assert.equal(result.message, 'Already resolved by the owner.');
  assert.doesNotMatch(result.message, /unchanged/);
  assert.match((await recover(operation('/moderation/reports/1', 'patch', { resolution_action: 'restore_target' }))).message, /content change is not confirmed/);
});

test('report missing is a finished unknown outcome; unavailable 404 is not missing', async () => {
  const pending = operation('/moderation/reports/1', 'patch', { status: 'resolved' });
  for (const available of [true, false]) {
    const result = await recovery({ get: async () => { throw { response: { status: 404, data: { code: 'REPORT_NOT_FOUND', available } } }; } })(pending);
    assert.equal(result.finished === true, available);
    assert.notEqual(result.confirmed, true);
  }
});

test('report status-first explicit retry returns replay or conflict; remove effect stays partial', async () => {
  let patches = 0;
  const report = { id: 1, status: 'open' };
  const api = { get: async () => answer({ report }), patch: async (_url, body) => {
    patches++; assert.deepEqual(body, { status: 'resolved', resolution_action: 'remove_target' });
    return answer({ replayed: true, report: { ...report, status: 'resolved', resolved_by: 30 }, resourceModeration: null });
  } };
  const pending = operation('/moderation/reports/1', 'patch', { status: 'resolved', resolution_action: 'remove_target' });
  assert.equal((await recovery(api)(pending)).canRetry, true); assert.equal(patches, 0);
  const result = await recovery(api)(pending, { retry: true });
  assert.equal(patches, 1); assert.equal(result.finished, true); assert.equal(result.outcomeState, 'partial');
});

test('S2-15 decision null summary preserves the loaded target, status words never invent a role', () => {
  const loaded = { id: 1, target_summary: { kind: 'resource', title: 'Reading notes' } };
  const result = mergeReportDecision(loaded, { id: 1, status: 'resolved', target_summary: null });
  assert.deepEqual(result.target_summary, loaded.target_summary);
  assert.equal(reportStatusMessage({ status: 'reviewing', resolved_by: 3 }), 'Already being reviewed by someone else.');
  assert.equal(reportStatusMessage({ status: 'escalated', resolved_by: 3 }), 'Already escalated to the owner by someone else.');
  assert.match(reportChangeResult(1, { error: { response: { status: 409, data: { code: 'REVISION_CONFLICT', report: { id: 1, status: 'resolved' } } } } }).outcome.message, /someone else/);
});

test('real surface recovery settles legacy submitting row and uses scoped success copy', async () => {
  const journal = operationHarness();
  await journal.begin(operation('/rooms/7', 'patch', { name: 'Reading' }));
  const ui = stateStore();
  const recover = sourceFunction('blocks/features/commandPanelControlSurface.jsx', 'recover', {
    operation: journal, recovering: false, mounted: { current: true },
    setRecovering: ui.set('recovering'), setRecoveryRetry: ui.set('retry'), setReceipt: ui.set('receipt'), setError: ui.set('error'),
    onRecover: async () => ({ confirmed: true }), reload: async () => {}, savedValues: { current: {} },
    successMessage: body => `Saved. ${body.name} can now manage shared resources.`, commandOutcome,
    surface: {}, onResult: null, onRefresh: null,
  });
  await recover();
  assert.equal(journal.current(), null);
  assert.equal(ui.state.receipt.message, 'Saved. Reading can now manage shared resources.');
});

test('real surface legacy unsupported row has an explicit unconfirmed exit, never a false success', async () => {
  const journal = operationHarness(); await journal.begin(operation('/unknown', 'post', { name: 'Keep draft' }));
  const ui = stateStore();
  const recover = sourceFunction('blocks/features/commandPanelControlSurface.jsx', 'recover', {
    operation: journal, recovering: false, mounted: { current: true },
    setRecovering: ui.set('recovering'), setRecoveryRetry: ui.set('retry'), setReceipt: ui.set('receipt'), setError: ui.set('error'),
    onRecover: null, reload: async () => {}, savedValues: { current: {} }, successMessage: null,
    commandOutcome, surface: {}, onResult: null, onRefresh: null,
  });
  await recover();
  assert.equal(journal.current(), null);
  assert.equal(ui.state.receipt.outcomeState, 'uncertain');
  assert.equal(ui.state.receipt.recoveryComplete, true);
});
