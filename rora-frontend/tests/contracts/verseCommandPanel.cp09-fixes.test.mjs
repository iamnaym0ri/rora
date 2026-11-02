import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sourceFunction, stateStore } from './cpSourceHarness.mjs';
import { commandOutcome } from '../../src/commands/commandOutcome.js';
import { readOperationalControls } from '../../src/commands/commandPanelContract.js';

test('Setup launches an editor with a return origin; returning restores the task and consumes that origin', () => {
  const store = stateStore({ section: 'setup', payload: {}, query: '', phone: true });
  const setupOrigin = { current: null }, operationView = { current: 0 }, events = [];
  const row = { getAttribute: () => 'first-reference', focus: options => events.push(options) };
  const scroll = { scrollTop: 120 };
  const PANEL_SCROLLERS = '.v-command-panel-content, .v-command-panel-body';
  const panelRef = { current: { querySelector: () => scroll, querySelectorAll: selector => selector === PANEL_SCROLLERS ? [scroll] : [row] } };
  const bindings = { setupOrigin, operationView, panelRef, PANEL_SCROLLERS, pendingScroll: { current: null }, sectionOrigin: { current: [] }, phonePage: true, phoneSection: true, effectiveActiveSection: 'setup',
    activeSectionPayload: {}, setTerminalResult: store.set('result'), setActiveSection: store.set('section'),
    setPhoneSection: store.set('phone'), setActiveSectionPayload: store.set('payload'), setQuery: store.set('query'),
    resolveInitialSection: p => p.initialSection || 'overview', document: { activeElement: { closest: () => row } },
    requestAnimationFrame: callback => callback() };
  sourceFunction('blocks/features/commandPanelBlock.jsx', 'applyEmbeddedNavigation', bindings)({ initialSection: 'resources', resourceAction: 'create' });
  assert.equal(store.state.section, 'resources');
  assert.equal(setupOrigin.current?.key, 'first-reference');
  scroll.scrollTop = 0;
  sourceFunction('blocks/features/commandPanelBlock.jsx', 'returnToSetup', bindings)();
  assert.equal(store.state.section, 'setup'); assert.equal(store.state.phone, true);
  assert.equal(scroll.scrollTop, 120); assert.deepEqual(events, [{ preventScroll: true }]);
  assert.equal(setupOrigin.current, null);
  sourceFunction('blocks/features/commandPanelBlock.jsx', 'applyEmbeddedNavigation', { ...bindings, phoneSection: false })({ initialSection: 'about' });
  assert.equal(setupOrigin.current, null, 'visiting another section from the index must not retain Setup');
});

for (const editOpen of [false, true]) test(`Resource Back ${editOpen ? 'leaves edit for detail' : 'returns to Setup without a library stop'}`, () => {
  const store = stateStore({ mode: 'link', selectedId: '21' }); let returned = 0, restore = 0;
  sourceFunction('blocks/features/commandPanelResourcesSection.jsx', 'closePage', {
    editOpen, selected: { title: 'Saved' }, onExit: () => returned++, origin: { current: null }, detailReturn: { current: null },
    pageRef: { current: null }, listScroll: { current: 0 }, newForm: kind => ({ kind }),
    requestAnimationFrame: callback => { restore++; callback(); },
    setFormError: store.set('error'), setOperationNotice: store.set('notice'), setEditOpen: store.set('editOpen'),
    setEditForm: store.set('editForm'), setMode: store.set('mode'), setForm: store.set('form'), setSelectedId: store.set('selectedId'), setDetail: store.set('detail'),
  })();
  assert.equal(returned, editOpen ? 0 : 1); assert.equal(restore, editOpen ? 1 : 0);
});

for (const [busy, dirty] of [[true, false], [false, true], [false, false]]) test(`Resource Back preserves pending/draft guards (busy=${busy}, dirty=${dirty})`, () => {
  let left = 0, prompted = 0;
  sourceFunction('blocks/features/commandPanelResourcesSection.jsx', 'back', { busy, dirty, setLeave: () => prompted++, closePage: () => left++ })();
  assert.equal(left, !busy && !dirty ? 1 : 0); assert.equal(prompted, !busy && dirty ? 1 : 0);
});

test('S2-28 CHANNEL_FIELD_INVALID is a refusal with the server reason, never saved', () => {
  const error = { response: { status: 400, data: { code: 'CHANNEL_FIELD_INVALID', field: 'kind', allowed: ['text','announcements','rules','media'], error: 'Invalid kind. Allowed: text, announcements, rules, media.' } } };
  const result = commandOutcome({ error });
  assert.equal(result.outcomeState, 'refused_invalid'); assert.equal(result.message, error.response.data.error);
});

const payloads = JSON.parse(readFileSync(new URL('../fixtures/verse-cp0607-payloads.json', import.meta.url)));
const fields = readOperationalControls(payloads.channel_hub.manifest).flatMap(c => c.surfaces || [])
  .find(s => s.commandId === 'owner:create-channel').fields;
for (const [key, allowed] of Object.entries({ kind: ['text','announcements','rules','media'], writePolicy: ['members','mod','owner'], readPolicy: ['members','mod','owner'], postingMode: ['free','announcements'] })) {
  test(`S2-28 declared ${key} values and default stay in the server vocabulary`, () => {
    const field = fields.find(f => f.key === key);
    assert.deepEqual(field.options.map(o => o.value), allowed); assert.ok(allowed.includes(field.default));
  });
}
