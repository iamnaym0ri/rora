import { commandOutcome, intentOutcome, isSilentCommandOutcome } from '../../src/commands/commandOutcome.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as commandResults from '../../src/commands/commandResult.js';
import { completeTerminalResult, shouldKeepCommandPanelOpen } from '../../src/commands/commandTerminal.js';
import { handlerFor, isPanelExecutable, isRegisteredIntent, resolveConfirmation } from '../../src/commands/commandHandlerRegistry.js';
import { createVerseResourcesClient, resourceErrorInfo } from '../../src/api/verseResourcesCore.js';
import { visibleMetricRows } from '../../src/blocks/features/commandPanelMetricGrid.js';
import { sourceFunction, fixtureRoot, fixture, errorFrom, stateStore, operationHarness } from './cpSourceHarness.mjs';

// Baseline failures are intentional requirements, NOT test.fails/todo/skip.
// Exact fixtures: server c00ed655. See README for projected versus wire bodies.
const resourcesPath = 'blocks/features/commandPanelResourcesSection.jsx';
const controlsPath = 'blocks/features/commandPanelControlSurface.jsx';
const panelPath = 'blocks/features/commandPanelBlock.jsx';
const diagnosticsPath = 'blocks/features/commandPanelDiagnostics.jsx';
const noop = () => {};

test('provenance: all 27 files retain the published server bytes', () => {
  const manifest = JSON.parse(readFileSync(new URL('provenance.json', fixtureRoot), 'utf8'));
  assert.equal(manifest.source.commit, 'c00ed65547704e1667e40c4a3dece763d81294a5');
  assert.equal(manifest.files.length, 27);
  for (const file of manifest.files) {
    assert.equal(createHash('sha256').update(readFileSync(new URL(file.path, fixtureRoot))).digest('hex'), file.sha256, file.path);
  }
});

function controlHarness({ answer, intentResult, intent, transportError } = {}) {
  const { state, set } = stateStore({ receipt: null, error: '', outputs: [], calls: [] });
  const transport = async (url, body) => {
    state.calls.push({ url, body });
    if (transportError) throw transportError;
    if (answer.status >= 400) throw errorFrom(answer);
    return { status: answer.status, data: structuredClone(answer.body) };
  };
  const deps = {
    ...commandResults, operation: operationHarness(), commandOutcome, intentOutcome, isSilentCommandOutcome, submissionVersion: { current: 0 }, busy: false, command: { id: 'fixture:action', intent: intent || 'FIXTURE_INTENT' },
    verseId: 61, subjectState: { id: 'fixture-item', label: 'Fixture item' }, surface: {}, fields: [],
    mounted: { current: true }, confirmDestructive: async () => true,
    bindingValue: value => value, setBusy: set('busy'), setActingRowId: set('acting'), setError: set('error'),
    setReceipt: set('receipt'), setPartialNotice: set('partial'), setValues: set('values'), setTouched: set('touched'),
    onResult: result => state.outputs.push(result), onRefresh: noop, onRecover: async () => ({ confirmed: false }), reload: async () => {},
    successMessage: null, savedValues: { current: {} }, dirtyCallback: { current: noop }, effectiveValue: field => field.default,
    emitIntent: async () => intentResult, axios: { post: transport, patch: transport, delete: transport },
  };
  return { state, operation: deps.operation, run: sourceFunction(controlsPath, 'runSubmit', deps) };
}
const submit = { via: 'http', method: 'POST', endpoint: '/verses/{verseId}/resources', body: {} };

for (const [name, result] of [
  ['permission refusal', commandResults.failed('permission_denied', 'You cannot change this.')],
  ['unavailable destination', commandResults.unavailable('target_absent', 'This item is unavailable.')],
  ['partial save', commandResults.partiallyApplied({ applied: ['saved'], notApplied: ['attached'], message: 'Saved, but not attached.' })],
]) test(`CP03 M4 / LG-ALL-TERM-02: intent keeps ${name}, never manufactures Done`, async () => {
  const h = controlHarness({ intentResult: result });
  await h.run({ via: 'intent', intent: 'FIXTURE_INTENT', payload: {} });
  assert.equal(h.state.receipt.state, result.state);
  assert.equal(h.state.receipt.message, result.message);
});

for (const name of ['resources.create.pdf.pending-review', 'resources.create.image.pending-review']) {
  test(`CP03 C6-S2-RS / LG-ALL-res-04: HTTP ${name} is awaiting review`, async () => {
    const h = controlHarness({ answer: fixture(name) });
    await h.run(submit);
    assert.notEqual(h.state.receipt.state, 'completed', 'stored pending media is not a completed publication');
    assert.equal(h.state.receipt.message, 'Uploaded.', 'owner rule 286 hides scan state while retaining internal publication state');
  });
}
test('CP03 C6-S2-RS: partial HTTP response keeps both outcomes without declaration-specific hints', async () => {
  const answer = fixture('resources.create.partial');
  const h = controlHarness({ answer });
  await h.run(submit);
  assert.ok(['partial', 'partially_applied'].includes(h.state.receipt.state), 'partial response must not become completed');
  assert.deepEqual(h.state.receipt.applied, answer.body.outcome.applied);
  assert.deepEqual(h.state.receipt.notApplied, answer.body.outcome.notApplied);
});
test('CP03 confirmed control: a saved text entity receives success and one request', async () => {
  const h = controlHarness({ answer: fixture('resources.create.text.confirmed') });
  await h.run(submit);
  assert.ok(['confirmed', 'completed'].includes(h.state.receipt.state));
  assert.equal(h.state.calls.length, 1);
});
for (const name of ['resources.refused.managed', 'resources.refused.narrowing', 'resources.refused.reserved-metadata', 'resources.refused.permission', 'roles.refused.in-use']) {
  test(`CP03 definite refusal control: ${name} remains in place, never uncertain or success`, async () => {
    const answer = fixture(name);
    const h = controlHarness({ answer });
    await h.run(submit);
    assert.equal(h.state.error, answer.body.error);
    assert.equal(h.state.receipt.state, 'failed');
    assert.doesNotMatch(h.state.receipt.message, /could not be confirmed|couldn.t confirm|Done\./i);
    assert.equal(h.state.calls.length, 1, 'no blind retry');
  });
}
test('CP03 controls stop a late response after unmount', async () => {
  let receipt;
  const mounted = { current: true };
  const run = sourceFunction(controlsPath, 'runSubmit', {
    ...commandResults, operation: operationHarness(), commandOutcome, intentOutcome, isSilentCommandOutcome, submissionVersion: { current: 0 }, mounted, busy: false, command: {}, surface: {},
    setBusy: noop, setActingRowId: noop, setError: noop, setReceipt: value => { receipt = value; }, setPartialNotice: noop,
    emitIntent: async () => { mounted.current = false; return commandResults.completed(); },
  });
  await run({ via: 'intent', intent: 'FIXTURE_INTENT' });
  assert.equal(receipt, null);
});
test('CP03 C6-S2-RS: a lost write response is uncertain, with no automatic resend', async () => {
  // Synthetic network loss at the injected transport; no real network change.
  const h = controlHarness({ transportError: new Error('fixture timeout') });
  await h.run(submit);
  assert.equal(h.state.calls.length, 1);
  assert.match(h.state.error || h.state.receipt?.message || '', /couldn.t confirm|could not (?:be )?confirm|unconfirmed|outcome.{0,15}unknown/i);
});

test('CP03 a 500 error body cannot conceal an uncertain write outcome', async () => {
  const h = controlHarness({ answer: { status: 500, body: { error: 'Internal exception' } } });
  await h.run(submit);
  assert.match(h.state.error, /couldn.t confirm/i);
  assert.equal(h.state.receipt.outcomeState, 'uncertain');
  assert.equal(h.state.calls.length, 1);
});

test('CP02-IOS-01: unknown HTTP operation retains its identity and exact body independently of receipt', async () => {
  const h = controlHarness({ transportError: new Error('Synthetic lost answer') });
  await h.run(submit);
  const pending = structuredClone(h.operation.current());
  assert.equal(pending.phase, 'uncertain');
  assert.deepEqual(pending.body, h.state.calls[0].body);
  h.state.receipt = null; h.state.error = ''; // Editing may clear presentation only.
  await h.run(submit);
  assert.equal(h.state.calls.length, 1);
  assert.deepEqual(h.operation.current(), pending);
});

test('CP03 changing the form subject discards an older operation receipt', async () => {
  let receipt;
  const version = { current: 0 };
  const run = sourceFunction(controlsPath, 'runSubmit', {
    ...commandResults, operation: operationHarness(), commandOutcome, intentOutcome, submissionVersion: version,
    mounted: { current: true }, busy: false, command: {}, surface: {},
    setBusy: noop, setActingRowId: noop, setError: noop, setReceipt: value => { receipt = value; }, setPartialNotice: noop,
    emitIntent: async () => { version.current++; return commandResults.completed({ message: 'Old subject saved' }); },
  });
  await run({ via: 'intent', intent: 'FIXTURE_INTENT' });
  assert.equal(receipt, null);
});

function resourceHarness(answer, { mode = 'file', canCreate = true } = {}) {
  const { state, set } = stateStore({ calls: 0, notices: null, invalidations: [], formError: '', pendingMine: [] });
  const request = async () => { state.calls++; if (answer.status >= 400) throw errorFrom(answer); return structuredClone(answer.body); };
  const deps = {
    commandOutcome, operation: operationHarness(), linksStatus: 'ready', canCreate, canManage: true, busy: false, verseId: 61, mode,
    form: { title: 'Fixture', description: 'Fixture only', visibility: 'members', resourceType: 'pdf', body: 'Fixture', attachVerse: true },
    validateForm: () => null, newForm: () => ({ title: '' }), resourceErrorInfo,
    setBusy: set('busy'), setFormError: set('formError'), setOperationNotice: set('notices'),
    setSelectedId: set('selected'), setMode: set('mode'), setForm: set('form'),
    loadResources: async () => {}, notifyResourceChanged: (...args) => state.invalidations.push(args),
    verseResourcesClient: { uploadResource: request, createResource: request, attachDeclaredScope: request },
    selected: { id: 'fixture-resource' }, resourceId: resource => resource.id, lower: value => String(value || '').toLowerCase(),
    setLinks: set('links'),
    heldFile: { current: null }, draftRecovery: { discard: noop }, setRetryState: noop,
  };
  deps.write = sourceFunction(resourcesPath, 'write', { operation: deps.operation, selectedId: 'fixture-resource', commandOutcome });
  deps.finishAddition = sourceFunction(resourcesPath, 'finishAddition', deps);
  return { state, deps, run: sourceFunction(resourcesPath, 'onCreate', deps) };
}
for (const name of ['resources.create.pdf.pending-review', 'resources.create.image.pending-review']) {
  test(`CP05 / LG-ALL-res-04: resource form names ${fixture(name).body._moderation.admission.state}`, async () => {
    const h = resourceHarness(fixture(name));
    await h.run({ preventDefault: noop });
    assert.equal(h.state.notices.message, 'Uploaded.', 'owner rule 286 keeps scan state invisible');
    assert.doesNotMatch(h.state.notices.message, /resource created|published/i);
  });
}
test('CP05 C6-S2-RS / UX-ALL-STATE-01: partial receipt says what saved and what did not', async () => {
  const h = resourceHarness(fixture('resources.create.partial'), { mode: 'text' });
  await h.run({ preventDefault: noop });
  assert.equal(h.state.notices.tone, 'warning');
  assert.match(h.state.notices.message, /saved|created/i);
  assert.match(h.state.notices.message, /attach|placement/i);
});
test('CP05 denied creation control: no transport or receipt', async () => {
  const h = resourceHarness(fixture('resources.create.text.confirmed'), { canCreate: false });
  await h.run({ preventDefault: noop });
  assert.equal(h.state.calls, 0);
  assert.equal(h.state.notices, null);
});
test('CP05 / LG-ALL-res-08: attach refreshes the shelf named by changedScopes', async () => {
  // Additive attach envelope constructed from C6-S2-RES-SCOPES; not a captured fixture.
  const answer = { status: 200, body: { link: { id: 'fixture-link' }, changedScopes: [{ scopeType: 'verse', scopeId: null }] } };
  const h = resourceHarness(answer);
  h.state.links = [];
  await sourceFunction(resourcesPath, 'attach', h.deps)({ scopeType: 'verse', scopeId: null });
  assert.equal(h.state.links.length, 1, 'attachment succeeds');
  assert.ok(h.state.invalidations.length > 0, 'dependent shelf must refresh after attachment');
});

function listHarness(answer, overrides = {}) {
  const { state, set } = stateStore({ resources: [], pendingMine: [], nextCursor: null, calls: [] });
  const deps = {
    verseId: 91, role: 'owner', typeFilter: '', visibilityFilter: '', statusFilter: 'active', query: 'guide', search: 'guide', cursor: null,
    readGeneration: { current: 0 }, loadedRange: { current: { key: null, pages: 1 } }, resourceErrorInfo,
    verseResourcesClient: { listResources: async (_id, filters) => { state.calls.push(filters); return structuredClone(answer.body); } },
    setResources: set('resources'), setPendingMine: set('pendingMine'), setPendingMineState: set('pendingMineState'), setNextCursor: set('nextCursor'),
    setViewer: set('viewer'), setStatus: set('status'), setNotice: set('notice'),
    setDetail: set('detail'), setSelectedId: set('selected'), setMode: set('mode'), setEditOpen: set('editOpen'),
    ...overrides,
  };
  return { state, run: sourceFunction(resourcesPath, 'loadResources', deps) };
}
test('CP05 / LG-ALL-res-04: first page retains the uploader pendingMine projection', async () => {
  const h = listHarness(fixture('resources.list.pending-mine'));
  await h.run();
  assert.deepEqual(h.state.pendingMine, fixture('resources.list.pending-mine').body.pendingMine);
});

test('C6-S2-RES-PENDING: failed held-upload read stays unavailable, not empty', async () => {
  const answer = JSON.parse(readFileSync(new URL('../fixtures/verse-cp-s2-8/resources.list.pending-unavailable.json', import.meta.url)));
  const h = listHarness(answer);
  await h.run();
  assert.equal(h.state.pendingMine, null);
  assert.equal(h.state.pendingMineState, 'unavailable');
  assert.equal(h.state.status, 'ready');
});
test('CP05 / LG-ALL-res-01: resource page sends search to the server', async () => {
  const h = listHarness(fixture('resources.list.owner'));
  await h.run();
  assert.equal(h.state.calls[0].q, 'guide');
});
test('CP05 / LG-ALL-res-01: a short page retains nextCursor for continuation', async () => {
  // The server search fixture omits the opaque cursor: this is an explicit transport envelope.
  const page = fixture('resources.list.search-page');
  const h = listHarness({ status: 200, body: { resources: page.body.ids.map(id => ({ id })), nextCursor: 'fixture-next-page', meta: page.body.meta } });
  await h.run();
  assert.equal(h.state.nextCursor, 'fixture-next-page');
});
test('CP05 revoked read control: clear previously displayed privileged data', async () => {
  const h = listHarness(null, { verseResourcesClient: { listResources: async () => { throw errorFrom(fixture('resources.refused.permission')); } } });
  h.state.resources = [{ id: 'old-private-item' }];
  await h.run();
  assert.deepEqual(h.state.resources, []);
  assert.equal(h.state.viewer.canManage, false);
});
test('CP05 API control: preserve pendingMine and q/cursor without flattening', async () => {
  let params;
  const body = { ...fixture('resources.list.pending-mine').body, resources: [], nextCursor: 'opaque-fixture' };
  const api = createVerseResourcesClient({ get: async (_url, config) => { params = config.params; return { data: body }; } });
  assert.deepEqual(await api.listResources(91, { q: 'guide', cursor: 'opaque-fixture', limit: 1 }), body);
  assert.deepEqual(params, { q: 'guide', limit: 1, cursor: 'opaque-fixture' });
});

function panelHarness({ embedded = true, response, sections = [] } = {}) {
  const { state, set } = stateStore({ result: null, navigation: [], emitted: [], signals: [] });
  const operationView = { current: 0 };
  const command = { id: 'members:report', intent: 'OPEN_REPORT_TARGET_SHEET', label: 'Report', enabled: true };
  const deps = {
    ...commandResults, operation: operationHarness(), commandOutcome, intentOutcome, isSilentCommandOutcome, submissionVersion: { current: 0 }, completeTerminalResult, shouldKeepCommandPanelOpen,
    handlerFor, isPanelExecutable, isRegisteredIntent, resolveConfirmation,
    operationView, visibleSections: sections, query: '', captureCommandTrigger: noop, setTerminalResult: set('result'),
    embeddedSurfaceByCommandId: new Map(embedded ? [[command.id, { section: 'moderation' }]] : []),
    applyEmbeddedNavigation: payload => state.navigation.push(payload),
    emitIntent: async input => { state.emitted.push(input); return response || commandResults.accepted(); },
    emitCommandResultTelemetry: async () => {}, verseId: 61, axios: {}, close: noop,
    reportCommandResult: result => state.signals.push(result), emitResultSignal: result => state.signals.push(result),
    clearCommandTrigger: noop, restoreCommandTrigger: () => true, focusCommandLauncher: noop,
    inputRef: { current: null }, requestAnimationFrame: noop, confirmDestructive: async () => true,
  };
  return { state, command, operationView, run: sourceFunction(panelPath, 'runCommand', deps) };
}
test('CP03 M1 / LG-ALL-AUD-03: declared staff surface cannot swallow member Report intent', async () => {
  const h = panelHarness();
  await h.run(h.command);
  assert.equal(h.state.emitted.length, 1, 'Report must reach its own report form, not a staff section');
});
test('CP03 O17 / UX-ALL-RCPT-01: pure embedded navigation leaves no outcome receipt', async () => {
  const h = panelHarness();
  await h.run(h.command);
  assert.equal(h.state.result, null);
  assert.equal(h.state.signals.length, 0);
});
test('CP03 / LG-ALL-RCPT-07: changing panel page clears the old operation receipt', () => {
  const { state, set } = stateStore({ result: commandResults.completed({ message: 'Old save' }) });
  sourceFunction(panelPath, 'applyEmbeddedNavigation', {
    phonePage: false, phoneSection: false, effectiveActiveSection: 'overview', setupOrigin: { current: null }, sectionOrigin: { current: [] },
    operationView: { current: 0 }, setActiveSection: set('section'), setPhoneSection: set('phone'), setActiveSectionPayload: set('payload'),
    setQuery: set('query'), setTerminalResult: set('result'),
    resolveInitialSection: sourceFunction(panelPath, 'resolveInitialSection'),
  })({ section: 'about' });
  assert.equal(state.result, null);
});
test('CP03 / LG-ALL-RCPT-07: a previous page operation cannot publish into the new page', async () => {
  let finish;
  const response = new Promise(resolve => { finish = resolve; });
  const h = panelHarness({ embedded: false, response });
  const running = h.run(h.command);
  assert.equal(h.state.emitted.length, 1, 'the source actually reached the awaited handler');
  sourceFunction(panelPath, 'applyEmbeddedNavigation', {
    phonePage: false, phoneSection: false, effectiveActiveSection: 'overview', setupOrigin: { current: null }, sectionOrigin: { current: [] },
    operationView: h.operationView, setActiveSection: value => { h.state.page = value; }, setPhoneSection: noop,
    setActiveSectionPayload: noop, setQuery: noop, setTerminalResult: value => { h.state.result = value; },
    resolveInitialSection: sourceFunction(panelPath, 'resolveInitialSection'),
  })({ section: 'resources' });
  finish(commandResults.completed({ message: 'Old page saved' }));
  await running;
  assert.equal(h.state.result, null);
  assert.equal(h.state.signals.length, 0, 'old operation may settle internally but must not report in a new view');
});
test('CP03 denied command control: no navigation or handler call', async () => {
  const h = panelHarness();
  await h.run({ ...h.command, enabled: false, disabledReason: 'Not allowed' });
  assert.equal(h.state.emitted.length + h.state.navigation.length, 0);
  assert.equal(h.state.result.state, 'failed');
});

test('CP03 tier-inaccessible declared destination is unavailable, without fallback', async () => {
  const h = panelHarness();
  await h.run({ ...h.command, intent: 'OPEN_INVITE_SHEET' });
  assert.equal(h.state.result.state, 'unavailable');
  assert.equal(h.state.navigation.length + h.state.emitted.length, 0);
});

test('CP03 authorized embedded navigation is silent and goes to the declared page', async () => {
  const h = panelHarness({ sections: [{ key: 'moderation', status: 'available' }] });
  await h.run({ ...h.command, intent: 'OPEN_INVITE_SHEET' });
  assert.deepEqual(h.state.navigation, [{ section: 'moderation' }]);
  assert.equal(h.state.result, null);
  assert.equal(h.state.signals.length, 0);
});
test('CP03 M3 / LG-ALL-SETUP-01m: missing declared Setup id does not fall through to unrelated intent', () => {
  const wrong = { id: 'audit:history', intent: 'OPEN_COMMAND_PANEL' };
  const resolve = sourceFunction('blocks/features/commandPanelOperationalSections.jsx', 'commandForSetupTask');
  assert.equal(resolve({ commandId: 'owner:create-channel', intent: 'OPEN_COMMAND_PANEL' }, new Map([[wrong.intent, wrong]]), new Map([[wrong.id, wrong]])), null);
});

test('CP06 / LG-ALL-DIAG-02: stale monitoring outranks a legacy nothing_unusual claim', () => {
  const HEALTH_TONE = { GOOD: 'good', BAD: 'bad', NONE: 'none' };
  const claimStatusTone = sourceFunction(diagnosticsPath, 'claimStatusTone', { HEALTH_TONE });
  const baselineProgress = sourceFunction(diagnosticsPath, 'baselineProgress');
  const claimStatusSummary = sourceFunction(diagnosticsPath, 'claimStatusSummary', { baselineProgress });
  const Verdict = sourceFunction(diagnosticsPath, 'HealthVerdict', { React, claimStatusTone, claimStatusSummary });
  // Server fixture is the summary projection; wrap it in the documented health slot.
  const health = { ...fixture('health.summary.stale').body, claims: [], claimStatus: { status: 'nothing_unusual' } };
  const rendered = renderToStaticMarkup(React.createElement(Verdict, { health }));
  assert.doesNotMatch(rendered, /Checks look good|data-health-tone="good"/);
  assert.match(rendered, /out of date|stopped reporting|can't vouch|can&#x27;t vouch/i);
});
for (const name of ['channel.analytics.summary.ok', 'channel.analytics.summary.read-failed']) {
  test(`CP06 C6-S2-CHA / LG-C-recipe-03: channel activity reads ${name}`, () => {
    const sample = fixture(name);
    const Page = sourceFunction('commands/pages/ChannelActivityPage.jsx', 'ChannelActivityPage', {
      React, useVerse: () => ({ verseId: 61 }), useState: value => [value, noop],
      can: () => true, VERSE_CAPABILITY: { MODERATION_REVIEW: 'review' },
      useCommandRead: () => ({ data: sample.body, state: 'ready', load: noop }), RotateCcw: () => null,
    });
    const rendered = renderToStaticMarkup(React.createElement(Page, { actor: {}, channelId: 31 }));
    for (const metric of Object.values(sample.body.summary.metrics)) {
      if (metric.state === 'ok') assert.ok(rendered.includes(`<dd>${metric.value}</dd>`), 'serializer value must be visible');
      else assert.match(rendered, /Unavailable/);
    }
  });
}
test('CP06 M5 control: not_applicable stays hidden; measured zero and unavailable remain distinct', () => {
  // Documented C6-S2-METRIC-NA envelopes, not a server capture.
  const rows = [
    { metricKey: 'platform.rooms.active', values: { value: { state: 'not_applicable', reason: 'recipe_declares_no_such_entity' } } },
    { metricKey: 'platform.members.active', values: { value: { state: 'ok', value: 0 } } },
    { metricKey: 'platform.activity.last_at', values: { value: { state: 'unavailable' } } },
  ];
  assert.deepEqual(visibleMetricRows(rows), rows.slice(1));
});
