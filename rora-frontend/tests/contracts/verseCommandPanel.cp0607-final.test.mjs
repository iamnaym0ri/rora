import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { sourceFunction, stateStore, operationHarness } from './cpSourceHarness.mjs';
import { setupSummary } from '../../src/commands/commandInformation.js';
const resources = 'blocks/features/commandPanelResourcesSection.jsx';
const noop = () => {};

for (const latest of [true, false, null]) test(`CP07-COMMENTS-STUCK-01 current read ${latest}`, async () => {
  const operation = operationHarness(), state = stateStore(), calls = [];
  await operation.begin({ body: { commentsMembersOnly: latest === true ? false : true } });
  const check = sourceFunction('commands/pages/CommandCommentsSetting.jsx', 'check', {
    operation, read: { load: async () => { calls.push('GET'); return latest === null ? null : { commentsMembersOnly: latest }; } },
    setNotice: state.set('notice'), refreshVerseEngagement: noop, window: { dispatchEvent: noop }, CustomEvent: class {}, verseId: 71,
  });
  await check(); assert.deepEqual(calls, ['GET']);
  assert.equal(Boolean(operation.current()), latest === null);
  assert.match(state.state.notice, latest === null ? /cannot be confirmed/ : /still .*not applied/);
});

function library() {
  const state = stateStore({ resources: [], status: 'loading' }), calls = [];
  const loadedRange = { current: { key: null, pages: 1 } }, readGeneration = { current: 0 };
  const data = { items: Array.from({ length: 65 }, (_, index) => ({ id: String(index + 1) })), failure: null };
  const bindings = { loadedRange, readGeneration, verseId: 71, role: 'owner', statusFilter: 'active', query: '', typeFilter: '', visibilityFilter: '',
    ...Object.fromEntries(['Status','Notice','Resources','PendingMine','PendingMineState','NextCursor','Viewer','Detail','SelectedId','Mode','EditOpen'].map(key => [`set${key}`, state.set(key[0].toLowerCase() + key.slice(1))])),
    resourceErrorInfo: error => ({ permission: error.status === 403, message: 'Unavailable' }),
    verseResourcesClient: { listResources: async (_, options) => { calls.push(options); if (data.failure) throw { status: data.failure }; const start = Number(options.cursor || 0); return { resources: data.items.slice(start, start + 50), nextCursor: start + 50 < data.items.length ? String(start + 50) : null, viewer: { canManage: true } }; } },
  };
  return { state: state.state, calls, data, bindings, load: () => sourceFunction(resources, 'loadResources', bindings) };
}
test('CP05-IOS-01 refresh preserves the loaded range and replaces revoked/deleted records', async () => {
  const h = library(), load = h.load(); await load(); await load({ cursor: h.state.nextCursor });
  assert.equal(h.state.resources.length, 65); h.calls.length = 0;
  h.data.items = h.data.items.filter(item => item.id !== '60');
  await load({ quiet: true });
  assert.deepEqual(h.calls.map(row => row.cursor), [null, '50']);
  assert.ok(h.state.resources.some(item => item.id === '61'));
  assert.equal(h.state.resources.some(item => item.id === '60'), false);
  assert.equal(h.state.nextCursor, null);
});
test('CP05-IOS-01 a filter change starts a fresh range; a denied refresh clears data', async () => {
  const h = library(); await h.load()(); await h.load()({ cursor: h.state.nextCursor });
  h.bindings.query = 'new filter'; h.calls.length = 0; await h.load()();
  assert.equal(h.calls.length, 1); assert.equal(h.state.resources.length, 50);
  h.data.failure = 403; await h.load()({ quiet: true }); assert.deepEqual(h.state.resources, []); assert.equal(h.state.viewer.canManage, false);
});
test('CP05-IOS-02 Back clears the prior task receipt', () => {
  const state = stateStore({ notice: { message: 'Remove it here' } });
  const close = sourceFunction(resources, 'closePage', {
    setOperationNotice: state.set('notice'), setFormError: noop, editOpen: false, setMode: noop, setForm: noop,
    newForm: () => ({}), setSelectedId: noop, setDetail: noop, requestAnimationFrame: noop,
    origin: { current: null }, listScroll: { current: 0 }, onExit: null,
  }); close(); assert.equal(state.state.notice, null);
});
for (const [state, label] of Object.entries({ not_queued: null, queued: null, checking: null, awaiting_review: null, decided: 'Not accepted', withdrawn: 'Withdrawn', unknown: 'Upload status unavailable' })) test(`S2-26 pending admission ${state}`, () => {
  const labelFor = sourceFunction(resources, 'pendingUploadLabel');
  assert.equal(labelFor({ admission: { state } }), label);
  assert.equal(labelFor({}), 'Upload status unavailable');
  assert.equal(labelFor({ admission: { state }, _moderation: { admission: { state: 'awaiting_review' } } }), null);
});
test('CP06-SETUP-NOCMD-01 no-command text does not blame access', () => {
  const group = props => React.createElement('section', null, props.children);
  const Setup = sourceFunction('commands/pages/CommandSetupPage.jsx', 'CommandSetupPage', {
    React, setupSummary, useVerse: () => ({ verseActor: { isCanonicalOwner: true }, recipeState: { setup_progress: [{ key: 'one', label: 'Invite people', commandId: null, done: false }] } }),
    CommandTaskPage: group, CommandTaskGroup: group, CommandTaskRow: props => React.createElement('p', null, props.description), CommandTaskState: group, CommandRefreshButton: () => null, RotateCcw: () => null,
  });
  const html = renderToStaticMarkup(React.createElement(Setup));
  assert.match(html, /Do this in the Verse/); assert.doesNotMatch(html, /for your access/);
});
