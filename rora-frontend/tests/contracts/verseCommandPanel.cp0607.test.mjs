import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sourceFunction, stateStore, operationHarness } from './cpSourceHarness.mjs';
import { setupSummary, currentMetricRows, attentionItems, informationSections, verseDescription, auditDisplay, quickCreateCommands } from '../../src/commands/commandInformation.js';
import { resolveVerseActor, VERSE_CAPABILITY } from '../../src/commands/verseAuthority.js';
import { getVerseCommands } from '../../src/commands/commandRegistry.js';
import { buildCommands as runtimeCommands } from '../../src/commands/providers/runtimeCommands.js';
import { buildCommands as globalCommands } from '../../src/commands/providers/globalCommands.js';
import { commandOutcome } from '../../src/commands/commandOutcome.js';
import { readCommandPanelSections, resolveCommandPanelSections } from '../../src/commands/commandPanelContract.js';
import { can } from '../../src/commands/verseAuthority.js';
const payloads = JSON.parse(readFileSync(new URL('../fixtures/verse-cp0607-payloads.json', import.meta.url)));
const fixture = name => JSON.parse(readFileSync(new URL(`../../../shared/contracts/verseCommandPanel/v1/fixtures/${name}.json`, import.meta.url)));
const owner = resolveVerseActor({ viewerUserId: 30, ownerUserId: 30, membership: { role: 'owner', status: 'active' } });
const mod = resolveVerseActor({ viewerUserId: 31, ownerUserId: 30, membership: { role: 'mod', status: 'active' } });
const summary = { total: 5, done: 2, remaining: 2, unknown: 1, steps: [] };
const sections = ['overview', 'analytics', 'insights', 'setup', 'moderation'].map(key => ({ key, status: 'available' }));
test('CP05-RESOPS-CLIENT-05: human review is awaiting review, not automated checking', () => {
  const outcome = commandOutcome({ response: { status: 202, data: { pending: true, admission: { state: 'queued' }, resource: { _moderation: { admission: { state: 'awaiting_review' } } } } } });
  assert.equal(outcome.outcomeState, 'pending_review'); assert.match(outcome.message, /Awaiting review/); assert.doesNotMatch(outcome.message, /Being checked/);
});
test('CP05-RESOPS-CLIENT-05: a decided refusal settles as refusal', () => {
  const outcome = commandOutcome({ response: { status: 200, data: { admission: { state: 'decided' }, resource: { moderationStatus: 'refused' } } } });
  assert.equal(outcome.outcomeState, 'refused_invalid'); assert.match(outcome.message, /not accepted/);
});
test('setup badge counts remaining, never completion records', () => {
  const commands = runtimeCommands({ actor: owner, recipeState: { setup_tasks: [{ task_key: 'one', completed_at: 'today' }], setup_summary: summary } });
  assert.equal(commands.find(row => row.id === 'runtime:setup-progress').label, 'Continue setup (2 remaining)');
});
for (const value of [null, undefined, {}, { ...summary, remaining: -1 }, { ...summary, remaining: '2' }]) test(`unknown setup is not a count: ${JSON.stringify(value)}`, () => assert.equal(setupSummary({ setup_summary: value }), null));
test('no invented count from old API completions', () => assert.equal(runtimeCommands({ actor: owner, recipeState: { setup_tasks: [{ task_key: 'one' }] } }).some(row => row.id === 'runtime:setup-progress'), false));
test('moderator receives no setup even with stray summary', () => assert.equal(runtimeCommands({ actor: mod, recipeState: { setup_summary: summary } }).some(row => row.id === 'runtime:setup-progress'), false));
test('unknown setup does not become remaining', () => assert.equal(setupSummary({ setup_summary: summary }).remaining, 2));
for (const recipe of Object.keys(payloads)) {
  const payload = payloads[recipe], manifest = payload.manifest;
  test(`${recipe} real compiled sections expose one Insights to an analytics-only custom role`, () => {
    const actor = resolveVerseActor({ viewerUserId: 31, ownerUserId: 30, membership: { role: 'member', status: 'active', metadata: { custom_role: 'analyst' } }, customRoles: [{ id: 'analyst', capabilities: [VERSE_CAPABILITY.ANALYTICS_VIEW] }] });
    const base = resolveCommandPanelSections({ manifest, isInsider: true, canActor: key => can(actor, key) });
    const pages = informationSections(base, actor, readCommandPanelSections(manifest));
    assert.equal(pages.filter(row => row.key === 'insights').length, 1);
    assert.equal(pages.some(row => row.key === 'logs' || row.key === 'setup' || row.key === 'analytics'), false);
  });
  const wire = fixture(`insights.${recipe === 'showcase_wall' ? 'showcase' : recipe === 'channel_hub' ? 'channel-hub' : 'reader'}`).body.telemetry;
  test(`${recipe} serializer metrics keep not-applicable separate`, () => {
    const rows = currentMetricRows(wire); assert.ok(rows.length); assert.ok(rows.every(row => !row.sliced));
    if (recipe !== 'channel_hub') assert.equal(rows.find(row => row.metricKey === 'platform.posts.total').values.value.state, 'not_applicable');
  });
  test(`${recipe} About uses its compiled projection, no recipe boilerplate`, () => assert.equal(verseDescription(payload, manifest), 'A place for careful conversations.'));
  for (const tier of ['owner','mod','member','visitor']) test(`${recipe}/${tier} information exposure`, () => {
    const actor = resolveVerseActor({ viewerUserId: tier === 'owner' ? 30 : 31, ownerUserId: 30, membership: tier === 'visitor' ? null : { role: tier, status: 'active' } });
    const result = informationSections(sections, actor);
    assert.equal(result.some(row => row.key === 'analytics'), false);
    assert.equal(result.filter(row => row.key === 'insights').length, ['owner','mod'].includes(tier) ? 1 : 0);
    assert.equal(result.some(row => row.key === 'setup'), tier === 'owner');
    assert.ok(result.some(row => row.key === 'about'));
  });
  test(`${recipe} real command setup and About are reachable`, () => {
    const rows = getVerseCommands({ manifest, viewerUserId: 30, ownerUserId: 30, verseId: 71, membership: { role: 'owner', status: 'active' }, recipeState: { setup_summary: summary } });
    assert.equal(rows.find(row => row.id === 'verse:info').payload.initialSection, 'about');
    assert.ok(rows.find(row => row.id === 'runtime:setup-progress'));
    const quick = quickCreateCommands(rows);
    assert.deepEqual(quick.map(row => row.id), rows.filter(row => row.enabled && ['reader:new-work', 'showcase:new-work', 'owner:create-room', 'owner:create-channel'].includes(row.id)).map(row => row.id));
    assert.ok(quick.length > 0);
    assert.equal(quickCreateCommands(quick.map(row => ({ ...row, enabled: false }))).length, 0);
  });
}
test('Verse info opens About in the current panel', () => { const command = globalCommands()[0]; assert.equal(command.intent, 'OPEN_COMMAND_PANEL'); assert.deepEqual(command.payload, { initialSection: 'about' }); });
test('attention rows require value, capability AND an existing destination', () => {
  const telemetry = { available: true, rows: ['moderation.reports.actionable','platform.access_requests.pending'].map(metricKey => ({ metricKey, bucket: { kind: 'current' }, values: { value: { state: 'ok', value: 3 } } })) };
  assert.equal(attentionItems({ actor: owner, telemetry, sections, recipeState: { setup_summary: summary } }).length, 3);
  assert.equal(attentionItems({ actor: owner, telemetry, sections: [] }).length, 0);
  assert.equal(attentionItems({ actor: owner, telemetry: { ...telemetry, available: false }, sections }).length, 0);
  const helper = resolveVerseActor({ viewerUserId: 31, ownerUserId: 30, membership: { role: 'member', status: 'active', metadata: { custom_role: 'helper' } }, customRoles: [{ id: 'helper', capabilities: [VERSE_CAPABILITY.MEMBERS_VIEW] }] });
  assert.equal(attentionItems({ actor: helper, telemetry, sections, recipeState: { setup_summary: summary } }).length, 0);
});
test('system and actorless legacy audit entries never appear as authored', () => {
  assert.equal(auditDisplay({ actionType: 'resource.resource_created', actor: 30 }).authored, false);
  assert.equal(auditDisplay({ activity: { kind: 'system', actor: { kind: 'system' } } }).actor, 'Rora');
  assert.deepEqual(auditDisplay({ summary: 'Changed name', activity: { kind: 'authored', actor: { kind: 'person', userId: 30 }, target: { type: 'verse', id: 71 }, at: 'now' } }, [{ id: 30, display_name: 'Named curator' }]), { authored: true, actor: 'Named curator', action: 'Changed name', target: 'verse', at: 'now', technical: undefined });
});
for (const status of [400, 403, 422]) test(`Reader identity ${status} refusal keeps independent results and draft`, async () => {
  const editor = { title: 'Archive', description: 'Text', notes: [{ text: 'Note' }] }, store = stateStore({ editor });
  const save = sourceFunction('blocks/features/reader/useReaderRuntime.js', 'saveIdentity', {
    identityEditor: editor, verseId: 71, identityKey: { current: null }, generateIdempotencyKey: () => 'test', structuredConfigRoutesEnabled: () => false,
    setIdentityEditor: store.set('editor'), setRuntime: () => {}, raiseNotice: () => {},
    axios: { patch: async () => { throw Object.assign(new Error(), { response: { status } }); }, put: async () => ({ data: { notes: editor.notes } }) },
  });
  await save(); assert.match(store.state.editor.error, /Name and description were not saved/); assert.match(store.state.editor.error, /Notes saved/); assert.deepEqual(store.state.editor.notes, editor.notes);
});
for (const failure of [null, 403, 503]) test(`Main comment adapter ${failure || 'confirmed'}: exact payload and truthful receipt`, async () => {
  const op = operationHarness(), store = stateStore(), calls = [];
  const change = sourceFunction('commands/pages/CommandCommentsSetting.jsx', 'change', {
    busy: false, operation: op, read: { state: 'ready', load: async () => calls.push('read'), deny: () => calls.push('deny') }, path: '/settings', verseId: 71,
    setBusy: store.set('busy'), setNotice: store.set('notice'), confirmRora: value => calls.push(value), refreshVerseEngagement: () => calls.push('invalidate'),
    window: { dispatchEvent: () => {} }, CustomEvent: class {}, axios: { patch: async (path, body) => { calls.push({ path, body }); if (failure) throw Object.assign(new Error(), { response: { status: failure } }); return { data: body }; } },
  });
  await change(true); assert.deepEqual(calls[0], { path: '/settings', body: { commentsMembersOnly: true } });
  assert.equal(Boolean(op.current()), failure === 503);
  if (failure === 403) assert.match(store.state.notice, /not changed/);
  if (!failure) { assert.ok(calls.includes('read')); assert.ok(calls.includes('invalidate')); }
});

for (const confirmed of [true, false]) test(`Main comment recovery ${confirmed ? 'confirmed' : 'unknown'} refreshes dependents only after confirmation, without resend`, async () => {
  const op = operationHarness(), calls = [], store = stateStore();
  await op.begin({ body: { commentsMembersOnly: true } });
  const check = sourceFunction('commands/pages/CommandCommentsSetting.jsx', 'check', {
    operation: op, verseId: 71,
    read: { load: async () => { calls.push('GET'); return confirmed ? { commentsMembersOnly: true } : null; } },
    refreshVerseEngagement: id => calls.push(['invalidate', id]),
    window: { dispatchEvent: event => calls.push(event.type) },
    CustomEvent: class { constructor(type) { this.type = type; } }, setNotice: store.set('notice'),
  });
  await check();
  assert.deepEqual(calls, confirmed ? ['GET', ['invalidate', 71], 'rora:verse-settings-updated'] : ['GET']);
  assert.equal(Boolean(op.current()), !confirmed);
  assert.match(store.state.notice, confirmed ? /Confirmed/ : /cannot be confirmed/);
});
