import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sourceFunction, stateStore, operationHarness } from './cpSourceHarness.mjs';
import { createVerseResourcesClient, buildListResourceParams } from '../../src/api/verseResourcesCore.js';
import { commandOutcome } from '../../src/commands/commandOutcome.js';
import { resourceChangeMatches, resourceRemovalMessage } from '../../src/commands/resourceLifecycle.js';
import { changeVerseServiceBinding } from '../../src/commands/serviceBindings.js';
import { getVerseCommands } from '../../src/commands/commandRegistry.js';
const root = new URL('../../../shared/contracts/verseCommandPanel/v1/fixtures/', import.meta.url);
const fixture = name => JSON.parse(readFileSync(new URL(`${name}.json`, root)));
const fail = value => Object.assign(new Error('fixture'), { response: { status: value.status, data: value.body } });
const resourcePath = 'blocks/features/commandPanelResourcesSection.jsx', designPath = 'blocks/features/commandPanelDesignSection.jsx';
const noop = () => {};
test('restore adapter preserves only the supported active status, not arbitrary lifecycle values', async () => {
  const calls = [], api = createVerseResourcesClient({ patch: async (...args) => { calls.push(args); return { data: {} }; } });
  await api.updateResource(71, 'one', { status: 'active' }); await api.updateResource(71, 'one', { status: 'deleted' });
  assert.deepEqual(calls.map(row => row[1]), [{ status: 'active' }, {}]);
});
test('paging and search past 50 keep the server cursor and body search', () => assert.deepEqual(buildListResourceParams({ limit: 50, cursor: 'next-page', q: 'buried', status: 'archived', includeArchived: true }), { limit: 50, cursor: 'next-page', q: 'buried', status: 'archived', includeArchived: true }));
for (const action of ['archive','restore','edit','attach','detach']) test(`uncertain ${action}: fresh matching read confirms; wrong resource never does`, () => {
  const operation = { action, resourceId: '1', body: action === 'edit' ? { title: 'Changed' } : action === 'attach' ? { scopeType: 'verse', scopeId: null } : { linkId: 'gone' } };
  const resource = { id: '1', status: action === 'archive' ? 'archived' : 'active', title: 'Changed' }, links = [{ id: 'new', scopeType: 'verse', scopeId: null }];
  assert.equal(resourceChangeMatches(operation, resource, links), true); assert.equal(resourceChangeMatches(operation, { ...resource, id: 'other' }, links), false);
});
for (const action of ['create','delete']) test(`${action}: an absent item or same-title item is not a confirmed receipt`, () => {
  assert.equal(resourceChangeMatches({ action, resourceId: '1' }, null), false);
  assert.equal(resourceChangeMatches({ action, resourceId: '1' }, { id: '1', title: 'Same title' }), false);
});
test('delete receipt distinguishes bytes deleted from cleanup pending', () => {
  assert.match(resourceRemovalMessage(fixture('resources.delete.confirmed').body.removal), /stored file was deleted/);
  assert.match(resourceRemovalMessage({ state: 'removed_from_library', storedBytes: 'cleanup_retry_required' }), /still pending/);
});
for (const deny of [false, true]) test(`Restore real callback ${deny ? 'refused no local success' : 'PATCH active, refresh and notify'}`, async () => {
  const store = stateStore(), calls = [], sample = fixture('resources.restore.confirmed');
  const restore = sourceFunction(resourcePath, 'onRestore', {
    canManage: true, selected: sample.body.resource, busy: false, operation: operationHarness(), verseId: 71,
    resourceId: resource => resource.id, setBusy: store.set('busy'), setFormError: store.set('error'), setDetail: store.set('detail'), setOperationNotice: store.set('notice'),
    write: async (_action, _body, run) => run(), verseResourcesClient: { updateResource: async (...args) => { calls.push(args); if (deny) throw fail({ status: 403, body: {} }); return sample.body; } },
    loadResources: async () => calls.push('read'), notifyResourceChanged: scopes => calls.push(scopes), commandOutcome,
  });
  await restore(); assert.equal(store.state.busy, false);
  assert.deepEqual(calls[0].at(-1), { status: 'active' });
  assert.equal(!!store.state.notice, !deny); assert.equal(!!store.state.error, deny);
  if (!deny) assert.equal(calls[1], 'read');
});
for (const failure of [null, { status: 403, body: {} }]) test(`resource write journal ${failure ? 'definite refusal settles' : 'response guarded'}`, async () => {
  const op = operationHarness();
  const write = sourceFunction(resourcePath, 'write', { operation: op, selectedId: '1', commandOutcome });
  if (failure) { await assert.rejects(write('edit', { title: 'one' }, async () => { throw fail(failure); })); assert.equal(op.current(), null); }
  else { await assert.rejects(write('edit', { title: 'one' }, async () => { throw new Error('lost'); })); assert.ok(op.current()); let sent = false; await assert.rejects(write('edit', { title: 'two' }, async () => { sent = true; })); assert.equal(sent, false); }
});
for (const variant of ['ok', 'conflict', 'lost']) test(`position-only save ${variant}: URL CAS, no upload, preserve uncertainty`, async () => {
  const op = operationHarness(), store = stateStore(), calls = [];
  const body = { slot: 'hero', imagePosition: '30.0% 70.0%', expectedUrl: 'https://media.test/current' };
  const save = sourceFunction(designPath, 'savePosition', {
    savingSlot: '', operation: op, current: { hero: { url: body.expectedUrl } }, positions: { hero: { x: 30, y: 70 } }, positionValue: p => `${p.x.toFixed(1)}% ${p.y.toFixed(1)}%`, verseId: 71, LOCAL_DESIGN_OUTCOME: {},
    setSavingSlot: store.set('saving'), setNotice: store.set('notice'), commandOutcome,
    axios: { patch: async (url, submitted) => { calls.push({ url, submitted }); if (variant === 'conflict') throw fail({ status: 409, body: { code: 'VISUAL_SLOT_CHANGED' } }); if (variant === 'lost') throw new Error('lost'); return { data: { ok: true, imagePosition: body.imagePosition, changed: true } }; } },
    loadVisuals: async () => calls.push('read'), applyVerseUpdate: noop,
  });
  await save('hero'); assert.deepEqual(calls[0].submitted, body); assert.match(calls[0].url, /visuals\/position$/);
  assert.equal(!!op.current(), variant === 'lost');
  if (variant === 'conflict') { assert.equal(calls[1], 'read'); assert.match(store.state.notice.message, /replaced/); }
});
test('not-offered add-on is a typed refusal with human copy', async () => {
  await assert.rejects(changeVerseServiceBinding({ verseId: 71, serviceKey: 'opaque', action: 'attach', transport: { post: async () => { throw fail(fixture('services.attach.not-offered')); } } }), error => error.status === 409 && /isn’t available in this Verse/.test(error.message));
});
test('Showcase add material stays in the panel and opens a real create form', () => {
  const manifests = JSON.parse(readFileSync(new URL('../fixtures/verse-cp04-manifests.json', import.meta.url)));
  const commands = getVerseCommands({ manifest: manifests.showcase_wall, verseId: 71, viewerUserId: 30, ownerUserId: 30, membership: { status: 'active', role: 'owner' } });
  const command = commands.find(item => item.id === 'showcase:add-material');
  assert.equal(command.intent, 'OPEN_COMMAND_PANEL'); assert.deepEqual(command.payload, { initialSection: 'resources', resourceAction: 'create' });
});

test('Reader note refusal is definitive and names the refused note while keeping confirmed identity', async () => {
  const editor = { title: 'Archive', description: 'A reading space', notes: [{ id: 'n1', text: 'First' }, { id: 'n2', text: 'Second' }] };
  const store = stateStore({ editor, runtime: { identity: { notes: [{ id: 'old', text: 'Saved' }] } } });
  const save = sourceFunction('blocks/features/reader/useReaderRuntime.js', 'saveIdentity', {
    identityEditor: editor, verseId: 71, identityKey: { current: null }, generateIdempotencyKey: () => 'fixture-key',
    structuredConfigRoutesEnabled: () => false, setIdentityEditor: store.set('editor'), setRuntime: store.set('runtime'), raiseNotice: noop,
    axios: { patch: async () => ({ data: {} }), put: async () => { throw fail({ status: 422, body: { code: 'content_refused', details: { noteId: 'n2' } } }); } },
  });
  await save(); assert.match(store.state.editor.error, /Note 2 was not accepted/);
  assert.match(store.state.editor.error, /Name and description saved/);
  assert.deepEqual(store.state.editor.notes, editor.notes); assert.equal(store.state.runtime.identity.notes[0].id, 'old');
  assert.ok(store.state.editor.savedConfig); assert.equal(store.state.editor.savedNotes, undefined);
});
