import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { commandOutcome } from '../../src/commands/commandOutcome.js';
import { governanceOutcome, createdInviteLink, roleCapabilityOptions, mergeRoleCapabilitySelection,
  readMemberHistoryPage, reconcileGrantWithdrawal } from '../../src/commands/governanceContract.js';
import { resolveChannelAccess } from '../../src/commands/pages/channelAccessOperations.js';

const root = new URL('../fixtures/verse-cp-s2-9/', import.meta.url);
const fixture = name => JSON.parse(readFileSync(new URL(`${name}.json`, root)));
const response = name => { const f = fixture(name); return { status: f.status, data: f.body }; };
const failure = name => ({ response: response(name) });
const manifest = fixture('provenance');

test('S2-9 provenance: 27 new + one changed fixture, exact published bytes, not deployed', () => {
  assert.equal(manifest.source, 'ee289ddcd7b880909931f262bf6bf01fd7dfef6e');
  assert.equal(manifest.deployed, false);
  assert.equal(manifest.files.length, 28);
  for (const file of manifest.files) assert.equal(createHash('sha256')
    .update(readFileSync(new URL(file.file, root))).digest('hex'), file.sha256, file.file);
});
for (const file of manifest.files) test(`S2-9 result classification: ${file.file}`, () => {
  const f = fixture(file.file.replace(/\.json$/, ''));
  assert.equal(commandOutcome({ response: { status: f.status, data: f.body } }).outcomeState, f.resultState);
});

test('R1 typed 403 overrides generic reason, retaining a permission refusal', () => {
  for (const [name, copy] of [
    ['reports.refused.resolve-required', 'You can review reports but not decide them.'],
    ['reports.refused.review-required', 'You do not have permission to review reports.'],
  ]) {
    const out = governanceOutcome('report-decide', { error: failure(name) });
    assert.equal(out.outcomeState, 'refused_permission');
    assert.equal(out.message, copy);
    assert.equal(out.reason, fixture(name).body.code);
  }
});
test('R1 replay confirms the decision without claiming target removal or retaining notes', () => {
  const out = governanceOutcome('report-decide', { response: response('reports.decide.replayed') });
  assert.equal(out.outcomeState, 'confirmed');
  assert.equal(out.replayed, true);
  assert.equal(out.message, 'Report decision saved.');
  assert.equal(JSON.stringify(out).includes('Spoke to them'), false);
  assert.equal(governanceOutcome('report-create', { response: response('reports.create.duplicate') }).message,
    'Your report is already in the queue.');
});
test('R1 uncertain decision directs a fresh report AND target read, no automatic resend', () => {
  const out = governanceOutcome('report-decide', { error: new Error('synthetic timeout') });
  assert.equal(out.recovery, 'read_report_and_target');
  assert.equal(out.automaticResend, false);
});
test('R2 invite creation is not delivery; safe receipt and transient share data stay separate', () => {
  const answer = response('invites.create.confirmed');
  const out = governanceOutcome('invite-create', { response: answer });
  assert.equal(out.message, 'Link created. Copy it to share it.');
  assert.equal(JSON.stringify(out).includes(answer.data.token), false);
  assert.equal(JSON.stringify(out).includes(answer.data.invite_url), false);
  assert.deepEqual(createdInviteLink(answer.data), {
    id: 1001, tokenTail: answer.data.token_tail, shareUrl: answer.data.invite_url,
  });
  assert.equal(createdInviteLink(fixture('invites.list.owner').body.invites[0]).shareUrl, null);
  answer.data.inbox_emitted = true;
  assert.equal(governanceOutcome('invite-create', { response: answer }).message, 'Invite sent.');
});
test('R2 lost create offers list recovery, never another POST or fabricated link', () => {
  const out = governanceOutcome('invite-create', { error: new Error('synthetic timeout') });
  assert.equal(out.recovery, 'read_invites');
  assert.equal(out.automaticResend, false);
  assert.equal(createdInviteLink(null).shareUrl, null);
});
test('R3 uses server labels and hides inapplicable switches without dropping existing grants', () => {
  const projection = fixture('roles.removed.confirmed').body;
  const chat = projection.grantableCapabilities.find(item => item.key === 'verse.chat.write');
  chat.recipeApplicable = false; // Explicit Reader variant of the published Hub fixture.
  const options = roleCapabilityOptions(projection);
  assert.equal(options.find(item => item.key === 'verse.access.manage').label, 'Create and revoke invite links');
  assert.equal(options.find(item => item.key === 'verse.diagnostics.view').label, "Read this Verse's health and diagnostics");
  assert.equal(options.includes(chat), false);
  const role = { capabilities: ['verse.chat.write', 'verse.access.manage'] };
  assert.deepEqual(mergeRoleCapabilitySelection(role, projection, ['verse.diagnostics.view', 'invented']),
    ['verse.chat.write', 'verse.diagnostics.view']);
  assert.deepEqual(role.capabilities, ['verse.chat.write', 'verse.access.manage']);
});
const historyInput = { verseId: 71, subaccountId: 9703, actor: { role: 'owner' } };
test('R3 owner history sends member filter/cursor and retains bounded completeness', async () => {
  const calls = [];
  const api = { get: async (...args) => { calls.push(args); return response('members.history.page'); } };
  const out = await readMemberHistoryPage(api, { ...historyInput, cursor: 43 });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], '/verses/71/audit/events');
  assert.deepEqual(calls[0][1].params, { subaccount_id: 9703, cursor: 43, limit: 50 });
  assert.equal(out.state, 'ready'); assert.equal(out.complete, true); assert.equal(out.events.length, 2);
  const page = response('members.history.page'); page.data.complete = false; page.data.nextCursor = 41;
  const next = await readMemberHistoryPage({ get: async () => page }, historyInput);
  assert.equal(next.complete, false); assert.equal(next.nextCursor, 41);
});
test('R3 denied tiers fetch nothing; failed/old/unfiltered reads are not empty history', async () => {
  for (const role of ['moderator', 'member', 'visitor']) {
    const result = await readMemberHistoryPage({ get: () => assert.fail('must not fetch') },
      { ...historyInput, actor: { role } });
    assert.equal(result.state, 'denied'); assert.equal(result.events, null);
  }
  const failed = await readMemberHistoryPage({ get: async () => { throw failure('members.history.read-failed'); } }, historyInput);
  assert.equal(failed.state, 'unavailable'); assert.equal(failed.events, null);
  for (const data of [{ events: [] }, { ...fixture('members.history.page').body, filter: { subaccountId: 999 } }]) {
    assert.equal((await readMemberHistoryPage({ get: async () => ({ data }) }, historyInput)).state, 'unavailable');
  }
});
test('R4 existing transport accepts decline and approval replay with one request', async () => {
  for (const [name, status] of [['access.decline.replayed', 'denied'], ['access.approve.replayed', 'approved']]) {
    let calls = 0;
    const out = await resolveChannelAccess({ patch: async () => { calls++; return response(name); } },
      { verseId: 71, requestId: 501, status });
    assert.equal(out.ok, true); assert.equal(calls, 1);
    assert.equal(governanceOutcome(status === 'denied' ? 'access-decline' : 'access-approve', { response: response(name) }).replayed, true);
  }
});
test('R4 withdrawal 404 needs fresh complete grants; denied/stale/missing reads never confirm', () => {
  const out = governanceOutcome('access-withdraw', { error: failure('access.grant.not-found') });
  assert.equal(out.outcomeState, 'uncertain'); assert.equal(out.recovery, 'read_channel_grants');
  const target = { channelId: 7, userId: 9 };
  for (const read of [{ state: 'denied', data: { channel_grants: [] } }, { state: 'ready', data: {} },
    { state: 'ready', data: { channel_grants: [{ channelId: '7', userId: '9' }] } }]) {
    assert.equal(reconcileGrantWithdrawal(read, target).confirmed, false);
  }
  assert.equal(reconcileGrantWithdrawal({ state: 'ready', data: { channel_grants: [] } }, target).confirmed, true);
});
