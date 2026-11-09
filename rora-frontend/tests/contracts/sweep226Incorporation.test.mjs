import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';
import { sourceFunction } from './cpSourceHarness.mjs';
import { getPacketVerseIdentity } from '../../src/main/feed/joinedVerseBundles.js';
import { callTimestamp } from '../../src/main/messages/vc/lib/callDuration.js';

const readSource = path => process.env.CP_TEST_SOURCE_REF
  ? execFileSync('git', ['show', `${process.env.CP_TEST_SOURCE_REF}:rora-frontend/src/${path}`], { encoding: 'utf8' })
  : readFileSync(new URL(`../../src/${path}`, import.meta.url), 'utf8');

// Evaluate each real caller's event argument with fixture closure values. HTTP,
// React and navigation do not run. The real emitter then handles that argument.
function callerEvent(path, index, bindings) {
  const source = readSource(path);
  const tree = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
  const calls = [];
  function visit(node) {
    if (ts.isCallExpression(node) && /^emitVerse(?:Enter|Click)$/.test(node.expression.getText(tree))) calls.push(node);
    ts.forEachChild(node, visit);
  }
  visit(tree);
  assert.ok(calls[index], `${path} event ${index}`);
  return new Function(...Object.keys(bindings), `return (${calls[index].arguments[0].getText(tree)});`)(...Object.values(bindings));
}

function emitter(post) {
  const path = 'main/verses/verseEvents.js';
  return sourceFunction(path, 'emitVerseEvent', {
    normalizeVerseKey: value => String(value || '').trim().toLowerCase(),
    normalizeSurface: sourceFunction(path, 'normalizeSurface'),
    sanitizeContext: sourceFunction(path, 'sanitizeContext'),
    EVENT_ENDPOINT: '/rora/main/verses/event', axios: { post }, debugLog() {},
  });
}

const instance = { verseId: 321, slug: 'fixture-reading', templateKey: 'aesthetic_club', isPredefined: false };
const callers = [
  ['search', 'main/MainShell.jsx', 0, { row: instance, verseKey: 'aesthetic_club', mobile: true, topChromeTrimmedSearch: 'fixture', index: 0 }],
  ['Overview', 'main/sections/OverviewSection.jsx', 0, { target: { ...instance, verseKey: 'aesthetic_club' }, row: instance, selectedPanelKey: null, nextDeepLink: null, selectedSubId: 8 }],
  ['Feed', 'main/sections/FeedSection.jsx', 0, { packet: { verse: instance, packetId: 'fixture' }, verseKey: 'aesthetic_club', getPacketVerseIdentity }],
  ['shared DM post', 'main/messages/MessagesSection.jsx', 0, { verseKey: 'aesthetic_club', verseId: 321, sharedContent: { verse: instance }, targetPostId: '501' }],
  ['Look Into', 'main/messages/MessagesSection.jsx', 1, { row: { ...instance, verseKey: 'aesthetic_club' }, enterSurface: 'messages', nativeChannel: false, nativeDiscussion: false }],
];
for (const [label, path, index, bindings] of callers) {
  test(`115 sender: ${label} carries the same instance as its navigation`, async () => {
    const sent = [];
    const event = callerEvent(path, index, bindings);
    assert.equal(await emitter(async (...args) => sent.push(args))({ ...event, eventType: 'enter' }), true);
    assert.equal(sent.length, 1);
    assert.equal(sent[0][0], '/rora/main/verses/event');
    assert.equal(sent[0][1].context.verseId, 321);
    assert.equal(sent[0][1].context.slug, instance.slug);
    assert.equal(sent[0][2].withCredentials, true);
  });
}

test('115 sender: incomplete self-Verse telemetry never sends or invents an instance', async () => {
  const sent = [];
  for (const context of [{}, { verseId: 0 }, { verseId: 'bad' }, { verseId: -1, slug: ' ' }]) {
    assert.equal(await emitter(async value => sent.push(value))({ verseKey: 'aesthetic_club', eventType: 'enter', context }), false);
  }
  assert.equal(await emitter(async value => sent.push(value))({ verseKey: 'fixture-slug', eventType: 'enter', context: { isPredefined: false } }), false);
  assert.equal(sent.length, 0);
});

test('115 sender: predefined, known-ID and known-slug events remain accepted', async () => {
  const sent = [];
  for (const event of [
    { verseKey: 'aesthetics' },
    { verseKey: 'aesthetic_club', context: { verseId: 321 } },
    { verseKey: 'aesthetic_club', context: { slug: instance.slug } },
    { verseKey: 'fixture-slug', context: { isPredefined: false, verseId: 321 } },
  ]) assert.equal(await emitter(async (...args) => sent.push(args))({ ...event, eventType: 'enter' }), true);
  assert.equal(sent.length, 4);
  assert.equal(sent[0][1].context, undefined, 'legacy predefined events get no guessed classification');
});

test('115 sender: a rejected event returns false without retrying', async () => {
  let sends = 0;
  assert.equal(await emitter(async () => { sends++; throw Error('fixture rejection'); })({ verseKey: 'aesthetic_club', eventType: 'enter', context: instance }), false);
  assert.equal(sends, 1);
});

const contract = JSON.parse(readFileSync(new URL('../../../docs/reports/platform-sweep-2026-10/server/contracts/call-incoming-226.json', import.meta.url), 'utf8'));
for (const [label, body, expected] of [
  ['voice', contract.examples.ringingVoice, false], ['video', contract.examples.ringingVideo, true],
  ['unavailable', { available: false, calls: contract.examples.ringingVideo.calls }, null],
  ['waiting', { available: true, calls: [{ ...contract.examples.ringingVoice.calls[0], lifecycle: { state: 'waiting' } }] }, null],
  ['unreadable', null, null],
]) {
  test(`S01 ${contract.contract}: actual island reader accepts ${label}`, async () => {
    const values = [], requests = [], scheduled = [];
    const read = sourceFunction('main/messages/notifications/IncomingCallIsland.jsx', 'read', {
      timer: null, clearTimeout() {}, read() {}, current: () => true, running: false, document: { visibilityState: 'visible' },
      account: '30',
      setTimeout: (_callback, delay) => scheduled.push(delay), POLL_MS: 5000,
      axios: { get: async path => {
        requests.push(path);
        if (!body) throw Error('fixture unavailable');
        return { data: path.endsWith('/incoming') ? structuredClone(body) : { threads: [{ id: '42', counterpart: { id: '1', username: 'fixture' } }] } };
      } }, dismissed: { current: new Set() }, profiles: { current: new Map() }, key: value => String(value ?? '').trim(),
      callerProfile: sourceFunction('main/messages/notifications/IncomingCallIsland.jsx', 'callerProfile', { key: value => String(value ?? '').trim() }),
      callTimestamp, setIncoming: value => values.push(value),
    });
    await read();
    assert.deepEqual(scheduled, [5000]);
    assert.equal(requests[0], '/rora/main/calls/incoming');
    if (expected === null) { assert.deepEqual(values, [null]); assert.equal(requests.length, 1); }
    else { assert.equal(values[0].video, expected); assert.equal(values[0].name, '@fixture'); assert.equal(values[0].sessionId, '10'); assert.equal(values[0].account, '30'); }
  });
}

import { canonicalAestheticPostId, resolveAestheticFeedItems } from '../../src/verses/aestheticPhone/curatedPosts.js';
test('S10 Feed read reaches the adapter, exits a timeout and accepts an explicit retry', async () => {
  const state = {}, requests = [], sequence = { current: 0 };
  let fail = true;
  const read = sourceFunction('verses/aestheticPhone/AestheticPhoneFeed.jsx', 'fetchPage', {
    verseId: 321, requestControllerRef: { current: null }, requestSequenceRef: sequence,
    requestScopeRef: { current: 'fixture' }, requestKey: 'fixture', verseType: 'aesthetic_club', cursorRef: { current: null },
    activeAestheticId: null, verseSettings: {}, hiddenIds: [], feedSeed: null, buildSeedParams: () => ({}),
    setLoading: v => { state.loading = v; }, setLoadingMore: v => { state.more = v; }, setError: v => { state.error = v; },
    setHasMore: v => { state.hasMore = v; }, setItems: fn => { state.items = typeof fn === 'function' ? fn([]) : fn; },
    normalizeItem: v => v, canonicalAestheticPostId, resolveAestheticFeedItems,
    axios: { get: async (...args) => { requests.push(args); if (fail) throw Object.assign(Error('timeout'), { code: 'ECONNABORTED' }); return { data: { items: [] } }; } },
  });
  await read({ reset: true });
  assert.equal(requests[0][0], '/verses/feed'); assert.equal(requests[0][1].params.verseId, 321);
  assert.equal(state.loading, false); assert.equal(state.error, 'Could not load the feed.');
  fail = false; await read({ reset: true });
  assert.equal(requests.length, 2); assert.equal(state.loading, false); assert.equal(state.error, ''); assert.deepEqual(state.items, []);
});

test('S10 Forward targets fall back after a timeout and settle on a failed fallback', async () => {
  const path = 'main/components/ShareSheetModal.jsx', requests = [];
  const bindings = {
    dedupeUsersById: sourceFunction(path, 'dedupeUsersById'), normalizeFriendRow: v => v,
    normalizeConversationTarget: sourceFunction(path, 'normalizeConversationTarget'),
    axios: { get: async route => {
      requests.push(route);
      if (route.endsWith('/friends')) return { data: { friends: [{ userId: 7 }] } };
      throw Object.assign(Error('fixture timeout'), { code: 'ECONNABORTED' });
    } },
  };
  assert.deepEqual(await sourceFunction(path, 'loadShareTargets', bindings)(), [{ userId: 7 }]);
  assert.deepEqual(requests, ['/rora/main/friends-corner', '/rora/main/friends', '/rora/main/messages/threads']);
  let failed = 0;
  await assert.rejects(sourceFunction(path, 'loadShareTargets', { ...bindings, axios: { get: async () => { failed++; throw Error('fixture timeout'); } } })());
  assert.equal(failed, 2);
});

for (const status of [404, 403]) {
  test(`S08 friend-request refusal ${status} never presents a sent request`, async () => {
    const state = {}, successes = [], sentStates = [];
    const send = sourceFunction('main/sections/ProfileSection.jsx', 'sendFriendRequest', {
      guardGuestProfileInteraction: () => false, profile: { core: { username: 'fixture' } },
      user: { id: 30 }, friendActionBusy: false,
      setFriendActionBusy: v => { state.busy = v; }, setFriendActionError: v => { state.error = v; },
      setFriendRequestState: v => sentStates.push(v), announceFirstStepProgress: () => successes.push('progress'),
      toast: { success: value => successes.push(value), error() {} },
      axios: { post: async () => { throw { response: { status, data: { message: 'Receiver not found.' } } }; } },
    });
    await send();
    assert.equal(state.busy, false); assert.equal(state.error, 'Receiver not found.');
    assert.deepEqual(sentStates, []); assert.deepEqual(successes, []);
  });
}
