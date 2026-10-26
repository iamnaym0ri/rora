import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { reportChangeResult, sendReportChange, readGrantWithdrawal, reconcileGrantWithdrawal, canDecideReport } from '../../src/commands/governanceContract.js';
import { resolveVerseActor, can, VERSE_CAPABILITY } from '../../src/commands/verseAuthority.js';
import { buildCommands } from '../../src/commands/providers/channelHubCommands.js';
import { sourceFunction } from './cpSourceHarness.mjs';

const root = new URL('../fixtures/verse-cp-s2-11/', import.meta.url);
const fixture = name => JSON.parse(readFileSync(new URL(`${name}.json`, root)));
const response = name => { const f = fixture(name); return { status: f.status, data: structuredClone(f.body) }; };
const custom = capabilities => resolveVerseActor({ role: 'member', customRoleId: 'helper',
  customRoles: [{ id: 'helper', label: 'Helper', capabilities }] });

test('S2-11: six exact source fixtures with provenance, no deployment assertion', () => {
  const manifest = fixture('provenance');
  assert.equal(manifest.source, 'd3a9cf4afc92ea7391dbd2df062e7f040c65a0d8');
  assert.equal(manifest.deployed, false);
  for (const item of manifest.files) assert.equal(createHash('sha256').update(readFileSync(new URL(item.file, root))).digest('hex'), item.sha256);
});

test('S2-11 report conflict: returned winner, finished state, exactly one PATCH, no resend', async () => {
  const calls = [];
  const winner = response('reports.refused.decided-elsewhere');
  const result = await sendReportChange({ patch: async (...args) => { calls.push(args); throw { response: winner }; } },
    { verseId: 71, report: { id: 1, status: 'open' }, change: { status: 'dismissed', note: 'Another opinion' } });
  assert.equal(calls.length, 1); assert.equal(result.finished, true); assert.equal(result.conflict, true);
  assert.equal(result.outcome.outcomeState, 'stale'); assert.equal(result.outcome.automaticResend, false);
  assert.deepEqual(result.report, winner.data.report);
  assert.match(result.outcome.message, /Already resolved/);
  assert.equal(JSON.stringify(result.outcome).includes('Spoke to them'), false);
  assert.equal(reportChangeResult(999, { response: winner }).finished, false);
});

test('S2-11 decided report target action sends resolution_action alone; replay never implies target success', async () => {
  const calls = [];
  for (const effect of [null, { ok: true, changed: false }, { ok: false, changed: false }]) {
    const answer = response('reports.decide.replayed'); answer.data.resourceModeration = effect;
    const result = await sendReportChange({ patch: async (...args) => { calls.push(args); return answer; } },
      { verseId: 71, report: answer.data.report, change: { status: 'resolved', note: 'must not be sent', resolutionAction: 'remove_target' } });
    assert.deepEqual(calls.at(-1)[1], { resolution_action: 'remove_target' });
    assert.equal(result.outcome.replayed, true); assert.deepEqual(result.target, effect);
    assert.equal(result.outcome.message, 'Report decision saved.');
  }
  assert.equal(calls.length, 3);
});

test('S2-11 grant recovery: exact GET after unknown DELETE; capped, complete or missing lists never prove withdrawal', async () => {
  const target = { verseId: 71, channelId: 1004, userId: 11, actor: { role: 'owner' } };
  for (const complete of [false, true, undefined]) {
    const data = { channel_grants: [], channel_grants_complete: complete };
    assert.deepEqual(reconcileGrantWithdrawal({ state: 'ready', data }, target), { confirmed: false, state: 'unknown' });
  }
  const calls = [];
  const api = { get: async (...args) => { calls.push(args); return response('access.grant.status-revoked'); } };
  assert.deepEqual(await readGrantWithdrawal(api, target), { confirmed: true, state: 'revoked' });
  assert.equal(calls.length, 1); assert.equal(calls[0][0], '/verses/71/channels/1004/grants/11');
  for (const status of ['active', 'none']) {
    const answer = response('access.grant.status-revoked'); answer.data.grant.status = status;
    assert.deepEqual(await readGrantWithdrawal({ get: async () => answer }, target), { confirmed: false, state: status });
  }
  const failed = await readGrantWithdrawal({ get: async () => { throw { response: response('access.grant.status-unavailable') }; } }, target);
  assert.deepEqual(failed, { confirmed: false, state: 'unknown' });
  assert.equal((await readGrantWithdrawal({ get: () => assert.fail('denied actor must not fetch') }, { ...target, actor: { role: 'mod' } })).state, 'denied');
  assert.equal(reconcileGrantWithdrawal({ state: 'ready', data: { grant: { channelId: 1004, userId: 12, status: 'revoked' } } }, target).confirmed, false);
});

test('S2-11 report authority: review AND resolve; neither one-sided role gains a decision', () => {
  for (const [keys, expected] of [[[], false], [['verse.moderation.resolve'], false], [['verse.moderation.review'], false], [['verse.moderation.review','verse.moderation.resolve'], true]]) {
    assert.equal(canDecideReport(custom(keys)), expected);
  }
  assert.equal(fixture('reports.refused.resolve-only').status, 403);
});

test('directive 128: both Hub commands and page use analytics authority; denied page performs no read', () => {
  const actors = [[custom(['verse.analytics.view']), true], [custom(['verse.moderation.review']), false],
    [custom([]), false], [resolveVerseActor({ role: 'owner' }), true], [resolveVerseActor({ role: 'mod' }), true], [resolveVerseActor({ role: 'member' }), false]];
  for (const [actor, allowed] of actors) {
    const commands = buildCommands({ actor, verseId: 71, activeChannel: { id: 1004 }, routeState: { activeChannelId: 1004 }, verseRooms: [] });
    for (const id of ['stats:channel-activity', 'stats:verse-overview']) assert.equal(commands.find(c => c.id === id).enabled, allowed, `${actor.role}:${id}`);
    let enabled;
    const Component = sourceFunction('commands/pages/ChannelActivityPage.jsx', 'ChannelActivityPage', {
      useVerse: () => ({ verseId: 71 }), useState: () => ['7d', () => {}], can, VERSE_CAPABILITY,
      useCommandRead: (_key, _read, gate) => { enabled = gate; return { state: 'ready' }; },
      React: { createElement: () => null }, RotateCcw: () => null,
    });
    Component({ actor, channelId: 1004 }); assert.equal(enabled, allowed);
  }
});
