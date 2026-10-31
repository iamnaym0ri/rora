import { unusableFileError } from '../../src/platform/mediaRefusal.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sourceFunction, stateStore, operationHarness } from './cpSourceHarness.mjs';
import { createVerseResourcesClient } from '../../src/api/verseResourcesCore.js';
import { recoverResourceAddition } from '../../src/commands/resourceRecovery.js';
import { resourceChangeMatches } from '../../src/commands/resourceLifecycle.js';
import { commandOutcome } from '../../src/commands/commandOutcome.js';
import { hasPendingUpload, pendingLabel } from '../../src/blocks/features/commandPanelDesignPending.js';
const id = '4d2f7a1e-9c3b-4e8a-8f21-5b6c7d8e9f01';
const sample = name => JSON.parse(readFileSync(new URL(`../../../shared/contracts/verseCommandPanel/v1/fixtures/${name}.json`, import.meta.url))).body;
const noop = () => {};
test('a pre-contract journal UUID was not sent to the server: never reuse it as proof of noncommit', async () => {
  const result = await recoverResourceAddition({ api: {}, verseId: 71, pending: { operationId: id, body: { mode: 'text' } }, retry: true });
  assert.equal(result.state, 'legacy');
});
for (const type of ['text', 'link', 'image']) test(`resource ${type} explicit UUID transport, exact same body after read-first retry`, async () => {
  const calls = [], file = new File(['safe fixture'], 'sample.png', { type: 'image/png' });
  const pending = { operationId: id, keyed: true, action: 'create', body: { resource_type: type, title: 'Sample', visibility: 'members', body: 'Note', url: 'https://example.test', scope_type: 'verse' } };
  const api = createVerseResourcesClient({ get: async url => { calls.push({ method: 'get', url }); return { data: sample('resources.operation.not-found') }; },
    post: async (url, body, config) => { calls.push({ method: 'post', url, body: body instanceof FormData ? [...body.entries()] : body, config }); return { data: { resource: { id: 'item' } } }; } });
  const send = () => type === 'image' ? api.uploadResource(71, { ...pending.body, file }, id) : api.createResource(71, pending.body, id);
  await send();
  const args = { api, verseId: 71, pending, heldFile: { operationId: id, file } };
  assert.equal((await recoverResourceAddition(args)).state, 'retry'); assert.equal(calls.length, 2);
  assert.equal((await recoverResourceAddition({ ...args, retry: true })).state, 'settled');
  assert.deepEqual(calls.map(c => c.method), ['post', 'get', 'get', 'post']);
  assert.deepEqual(calls[0], calls[3]); assert.equal(calls[3].config.headers['Idempotency-Key'], id);
});
for (const state of ['committed', 'committed_removed', 'not_found']) test(`settlement ${state} never sends automatically, including missing upload bytes`, async () => {
  const calls = [], pending = { operationId: id, keyed: true, body: { resource_type: 'image' } };
  const api = { getResourceOperation: async () => ({ operation: { id, state, resource: { id: 'item', moderationStatus: 'clean' } } }), uploadResource: async () => calls.push('sent') };
  const result = await recoverResourceAddition({ api, verseId: 71, pending, retry: true });
  assert.equal(result.state, ({ committed: 'settled', committed_removed: 'removed', not_found: 'missing_file' })[state]); assert.deepEqual(calls, []);
});
for (const fail of ['denied', 'unavailable', 'wrong_id', 'stale']) test(`a ${fail} operation read cannot authorize resend`, async () => {
  let sends = 0;
  const api = { getResourceOperation: async () => { if (['denied','unavailable'].includes(fail)) throw new Error(fail); return { operation: { id: 'other', state: 'not_found' } }; }, createResource: async () => sends++ };
  const run = () => recoverResourceAddition({ api, verseId: 71, pending: { operationId: id, keyed: true, body: { resource_type: 'text' } }, retry: true, live: () => fail !== 'stale' });
  if (fail === 'stale') assert.equal((await run()).state, 'stale'); else await assert.rejects(run());
  assert.equal(sends, 0);
});
test('actual create callback journals full type/payload before explicit keyed send', async () => {
  const calls = [], store = stateStore(), operation = operationHarness();
  const write = sourceFunction('blocks/features/commandPanelResourcesSection.jsx', 'write', { operation, selectedId: null, commandOutcome });
  const create = sourceFunction('blocks/features/commandPanelResourcesSection.jsx', 'onCreate', {
    unusableFileError,
    canCreate: true, busy: false, operation, validateForm: () => '', form: { title: 'Note', description: '', visibility: 'members', attachVerse: true, body: 'Retained text' }, mode: 'text',
    setBusy: store.set('busy'), setFormError: store.set('error'), setOperationNotice: noop, write, heldFile: { current: null }, verseId: 71, commandOutcome,
    verseResourcesClient: { createResource: async (_verse, body) => { assert.deepEqual(operation.current().body, body); calls.push(body); throw new Error('lost'); } }, finishAddition: noop,
  });
  await create({ preventDefault: noop }); assert.equal(calls.length, 1); assert.equal(operation.current().body.resource_type, 'text'); assert.equal(operation.current().body.body, 'Retained text');
  await create({ preventDefault: noop }); assert.equal(calls.length, 1);
});
test('removed detail settles without inaccessible placement read; 404 is never deletion', () => {
  assert.equal(resourceChangeMatches({ action: 'delete', resourceId: 'one' }, { id: 'one', status: 'deleted' }), true);
  assert.equal(resourceChangeMatches({ action: 'delete', resourceId: 'one' }, null), false);
});
test('a concurrent removal between not_found and retry is reported as removed', async () => {
  const api = { getResourceOperation: async () => ({ operation: { id, state: 'not_found' } }), createResource: async () => { throw Object.assign(new Error('removed'), { response: { status: 409, data: { code: 'operation_committed_unavailable' } } }); } };
  assert.equal((await recoverResourceAddition({ api, verseId: 71, pending: { operationId: id, keyed: true, body: { resource_type: 'text' } }, retry: true })).state, 'removed');
});
for (const retry of [false, true]) test(`Verse Restore recovery read then ${retry ? 'explicit same-body retry' : 'no send'}`, async () => {
  const op = operationHarness(); await op.begin({ operationId: id, id: 71, action: 'restore', body: {} });
  const store = stateStore(), calls = [];
  const check = sourceFunction('commands/pages/CommandVerseLifecyclePage.jsx', 'check', { flight: { current: false }, op, setBusy: noop, setCanRetry: store.set('canRetry'), setNotice: store.set('notice'),
    read: { load: async () => { calls.push('read'); return { verses: [] }; } }, axios: { post: async (url, body) => { calls.push({ url, body }); return { data: { ok: true, status: 'active', changed: false } }; } } });
  await check(retry); assert.equal(calls[0], 'read'); assert.equal(!!op.current(), !retry);
  if (retry) assert.deepEqual(calls[1], { url: '/verses/71/restore', body: {} }); else assert.equal(calls.length, 1);
});
test('Leave uncertainty resends original body; already-left settles without replacing it', async () => {
  const op = operationHarness(), body = { verseKey: 'reader', verseId: 71, reason: 'left_from_command_panel' }; await op.begin({ body });
  const store = stateStore(), calls = [];
  const leave = sourceFunction('blocks/features/commandPanelAudienceSections.jsx', 'leave', { leaving: false, leaveReceipt: null, leaveOperation: op, actor: { hasStanding: true }, facts: { name: 'Fixture' }, setLeaving: noop, setLeaveUncertain: store.set('uncertain'), setLeaveReceipt: store.set('receipt'),
    axios: { post: async (url, payload) => { calls.push({ url, payload }); throw Object.assign(new Error('already left'), { response: { data: { code: 'VERSE_ALREADY_LEFT' } } }); } } });
  await leave(true); assert.deepEqual(calls, [{ url: '/rora/main/verses/leave', payload: body }]); assert.equal(op.current(), null); assert.match(store.state.receipt, /already left/);
});
for (const state of ['checking', 'awaiting_review', 'refused']) test(`lost visual upload settles from changed pending slot: ${state}`, async () => {
  const operation = operationHarness(); await operation.begin({ operationId: id, action: 'upload', slot: 'search', previousPending: null, previousUrl: 'old' });
  const store = stateStore();
  const check = sourceFunction('blocks/features/commandPanelDesignSection.jsx', 'checkPending', { operation, savingSlot: '', setSavingSlot: noop, loadVisuals: async () => ({ browseAnimationUrl: 'old', pending: { search: { admission: { state, since: 'later' } } } }), hasPendingUpload, pendingLabel, drafts: {}, setDrafts: noop, setUncertainSlots: noop, setNotice: store.set('notice') });
  await check(); assert.equal(operation.current(), null); assert.equal(store.state.notice.message, state === 'refused' ? 'This replacement was not approved. The current image stays.' : 'Image upload confirmed.');
});

for (const [name, slotState] of [
  ['unchanged', { admission: { state: 'checking', since: 'earlier' } }],
  ['unknown', { admission: { state: 'future' } }], ['absent', null],
]) test(`quiet visual labels do not settle an ${name} upload read`, async () => {
  const operation = operationHarness();
  await operation.begin({ operationId: id, action: 'upload', slot: 'search',
    previousPending: { admission: { state: 'checking', since: 'earlier' } }, previousUrl: 'old' });
  const store = stateStore();
  const check = sourceFunction('blocks/features/commandPanelDesignSection.jsx', 'checkPending', {
    operation, savingSlot: '', setSavingSlot: noop,
    loadVisuals: async () => ({ browseAnimationUrl: 'old', pending: { search: slotState } }),
    hasPendingUpload, pendingLabel, drafts: {}, setDrafts: () => assert.fail('must retain draft'),
    setUncertainSlots: () => assert.fail('must retain uncertainty'), setNotice: store.set('notice'),
  });
  await check(); assert.equal(operation.current().operationId, id);
  assert.match(store.state.notice.message, /still unconfirmed; nothing was resent/);
});
