import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { sourceFunction, operationHarness } from './cpSourceHarness.mjs';
import { reportChangePayload, reportChangeResult, readGrantWithdrawal } from '../../src/commands/governanceContract.js';

const send = sourceFunction('commands/governanceContract.js', 'sendReportChange', { reportChangePayload, reportChangeResult });
for (const thrown of [false, true]) test(`RC-CC6-01 owner attribution across ${thrown ? 'rejected' : 'returned'} 409`, async () => {
  const calls = [];
  const answer = { status: 409, data: { code: 'REVISION_CONFLICT', report: { id: 1, status: 'resolved', resolved_by: 28 } } };
  const api = { patch: async (...args) => { calls.push(args); if (thrown) throw { response: answer }; return answer; } };
  const result = await send(api, { verseId: 71, ownerId: 28, report: { id: 1 }, change: { status: 'dismissed' } });
  assert.equal(result.outcome.message, 'Already resolved by the owner.');
  assert.equal(result.finished, true);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0][1], { status: 'dismissed' }); // owner is display context, never write authority
});

function accessPage({ data, pending = null, read = async () => data, owner = true, api = {} }) {
  let loader, enabled;
  const journal = operationHarness();
  const current = () => pending;
  const Page = sourceFunction('commands/pages/ChannelAccessPage.jsx', 'ChannelAccessPage', {
    React, Check: () => null, X: () => null, RotateCcw: () => null, UserMinus: () => null,
    useVerse: () => ({ refreshRecipeState: read, verseRooms: [] }),
    useRef: value => ({ current: value }), useState: value => [value, () => {}], useEffect: () => {}, useCommandDecision: () => {},
    useCommandOperation: () => ({ ...journal, current, pending }),
    useCommandRead: (_key, fn, allowed) => { loader = fn; enabled = allowed; return { data, state: 'ready', load: () => {} }; },
    readGrantWithdrawal, axios: api, memberName: item => item.member?.displayName || 'Former member',
  });
  const element = Page({ ctx: { verseId: 71, isOwner: owner } });
  return { html: renderToStaticMarkup(element), loader, enabled };
}

test('CP04-GRANTS-UNAVAILABLE-01 failed grant list retains usable requests, never reports no access', async () => {
  const data = { access_requests: [{ id: 9, channel_id: 1004, status: 'pending', member: { displayName: 'Jordan' } }], channel_grants_available: false, channel_grants_complete: false };
  const page = accessPage({ data });
  const result = await page.loader({ signal: new AbortController().signal });
  assert.equal(result.channel_grants_available, false);
  assert.match(page.html, /Current access is unknown/);
  assert.match(page.html, /Jordan/);
  assert.doesNotMatch(page.html, /No individual channel grants/);
});

test('failed grant flag wins even over an inconsistent empty or old populated list', () => {
  for (const rows of [[], [{ id: 1, member: { displayName: 'Stale person' } }]]) {
    const page = accessPage({ data: { access_requests: [], channel_grants_available: false, channel_grants: rows } });
    assert.match(page.html, /Current access is unknown/);
    assert.doesNotMatch(page.html, /No individual channel grants|Stale person|Withdraw channel access/);
  }
});

test('a successful empty grant read is distinct from unknown', async () => {
  const page = accessPage({ data: { access_requests: [], channel_grants_available: true, channel_grants_complete: true, channel_grants: [] } });
  await page.loader({});
  assert.match(page.html, /No individual channel grants/);
  assert.doesNotMatch(page.html, /Current access is unknown|Older grants/);
});

test('a capped grant list states its truthful history limit', () => {
  const page = accessPage({ data: { access_requests: [], channel_grants_available: true, channel_grants_complete: false, channel_grants: [{ id: 1, member: { displayName: 'Jordan' } }] } });
  assert.match(page.html, /Older grants may not appear here/);
});

test('an empty partial grant list never claims global absence', () => {
  const page = accessPage({ data: { access_requests: [], channel_grants_available: true, channel_grants_complete: false, channel_grants: [] } });
  assert.match(page.html, /No grants in this part of the list/);
  assert.doesNotMatch(page.html, /No individual channel grants/);
});

test('an unavailable list does not prevent an exact recovery read; 503 keeps outcome unknown', async () => {
  for (const fails of [false, true]) {
    const calls = [];
    const page = accessPage({ data: { access_requests: [], channel_grants_available: false },
      pending: { kind: 'withdraw', channelId: 1004, userId: 11 },
      api: { get: async url => { calls.push(url); if (fails) throw { response: { status: 503, data: { code: 'CHANNEL_GRANT_READ_FAILED' } } };
        return { data: { grant: { channelId: 1004, userId: 11, status: 'revoked' } } }; } },
    });
    const result = await page.loader({});
    assert.deepEqual(calls, ['/verses/71/channels/1004/grants/11']);
    assert.equal(result.recovery.state, fails ? 'unknown' : 'revoked');
  }
});

test('malformed unflagged grant data still fails closed', async () => {
  const page = accessPage({ data: { access_requests: [] } });
  await assert.rejects(page.loader({}), /unavailable/);
});

test('non-owner receives no access page or enabled read', () => {
  const page = accessPage({ owner: false, data: null });
  assert.equal(page.html, ''); assert.equal(page.enabled, false);
});

test('Health uses Sep consistently, without seconds', () => {
  const dateLabel = sourceFunction('blocks/features/commandPanelDiagnostics.jsx', 'dateLabel');
  assert.match(dateLabel('2026-09-26T07:00:00Z'), /^26 Sep 2026, \d{2}:\d{2}$/);
  assert.equal(dateLabel('unavailable'), 'Unknown date');
});
