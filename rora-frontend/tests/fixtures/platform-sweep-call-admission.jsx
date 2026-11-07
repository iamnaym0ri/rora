// Actual MessagesSection and LiveKit hook over isolated HTTP/SDK seams.
import React from 'react';
import { Toaster } from 'react-hot-toast';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, useNavigate } from 'react-router';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import { MainContext } from '../../src/main/MainContext.jsx';
import UserModerationProvider from '../../src/main/moderation/UserModerationProvider.jsx';
import CallProvider from '../../src/main/messages/CallProvider.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { recoveryStore } from '../../src/platform/browserRecovery.js';
import { setMediaActive } from '../../src/platform/mediaLifecycle.js';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/mobile/mobileExperience.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const params = new URLSearchParams(location.search), scenario = params.get('scenario') || 'create';
const CallOwner = params.has('control') ? React.Fragment : CallProvider;
const MessagesSection = (await (params.get('control') === 'report' ? import('../../src/main/messages/MessagesSection.jsx?baseline=d7e03fbc')
  : params.has('control') ? import('../../src/main/messages/MessagesSection.jsx?baseline=adba6bd8') : import('../../src/main/messages/MessagesSection.jsx'))).default;
nativeSessionBoundary.reset(999);
window.fixtureCalls = []; window.fixtureRooms = []; window.fixtureConnects = 0; window.fixtureDisconnects = 0;
window.fixtureMedia = 0; window.fixtureStops = 0; window.fixtureUnexpected = [];
window.fixtureConnectFailure = scenario === 'retry';
window.fixtureResetAccount = () => nativeSessionBoundary.reset(997);
window.fixtureBackground = () => setMediaActive(false);
window.fixtureForeground = () => setMediaActive(true);
window.fixturePoll = [];
window.fixtureReadSignals = [];
const lifecycleFixture = scenario.startsWith('lifecycle');
const reporting = scenario.startsWith('report-');
window.fixtureRemoteParticipants = reporting ? [
  { identity: 'user:998', name: 'Fixture peer', sid: 'peer' },
  { identity: 'sub:9002', name: 'Wrong scope', sid: 'wrong' },
  { identity: 'not-an-id', name: 'Unknown identity', sid: 'unknown' },
] : [];
const nativeThread = '11111111-1111-4111-8111-111111111111';
const caps = { canReply: true, canPreview: true, canSendMedia: true, canEnterVerse: true };
let created = false, tokens = 0;
const session = { id: reporting || lifecycleFixture ? 901 : 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', status: 'active', creator_user_id: 998, participantCount: 2 };
const startedAt = new Date(Date.now() - 4000).toISOString();
const card = (id = '901', status = 'active') => ({ kind: 'call', sessionId: id, scope: 'main', threadId: '991', verseKey: null,
 caller: { kind: 'user', id: '998' }, status, startedAt, endedAt: status === 'ended' ? new Date().toISOString() : null,
 durationSeconds: status === 'ended' ? 90 : null, canJoin: status === 'active',
 lifecycle: { version: 2, state: status === 'ended' ? 'ended' : window.fixturePhase || 'ringing', serverNow: new Date().toISOString(),
 startedAt, ringingUntil: new Date(Date.parse(startedAt) + 30000).toISOString(), unansweredUntil: new Date(Date.parse(startedAt) + 90000).toISOString() } });
window.fixtureCard = card;
window.fixtureExpire = () => { window.fixtureEnded = true; session.status = 'ended'; };
window.fixtureJournal = () => recoveryStore.entries(999, 'call-intent:');
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  window.fixtureCalls.push({ method: config.method, url: config.url, body, params: config.params });
  const answer = data => ({ status: 200, data, config, headers: {} });
  const fail = (status = 403, code = 'call_not_allowed') => Promise.reject(new axios.AxiosError('Fixture failure', 'ERR_BAD_RESPONSE', config, null,
    { status, data: { code, error: 'UNTRUSTED POLICY DETAILS', ...(config.url.endsWith('/token') ? { status: 'not_allowed' } : {}) }, config, headers: {} }));
  const delayed = fn => new Promise((resolve, reject) => { window.fixtureFinish = () => Promise.resolve().then(fn).then(resolve, reject); });
  if (config.method === 'get') {
    if (/\/calls\/(active|history)$/.test(config.url)) window.fixtureReadSignals.push({ url: config.url, signal: config.signal });
    if (config.url === '/rora/main/messages/unread-summary') return answer({ totalUnread: 0, threads: [] });
    if (config.url === '/rora/main/friends') return answer({ friends: [] });
    if (/^\/rora\/main\/profile\/\d+$/.test(config.url)) return fail(403, 'profile_unavailable');
    if (config.url === '/rora/main/calls/history') {
      if (window.fixtureHistoryStatus) return fail(window.fixtureHistoryStatus, 'history_unavailable');
      if (window.fixtureDelayHistory) return delayed(() => answer({ available: true, calls: [card()], pagination: { hasMore: false, nextBefore: null } }));
      const rows = lifecycleFixture && String(config.params.threadId) === '991' ? (config.params.before ? [card('899', 'ended')] : [card('900', 'ended'), ...(created ? [card('901', window.fixtureEnded ? 'ended' : 'active')] : [])]) : [];
      return answer({ available: true, calls: rows, pagination: { hasMore: lifecycleFixture && !config.params.before, nextBefore: config.params.before ? null : '900' } });
    }
    if (config.url === '/rora/main/calls/state') {
      if (window.fixtureStateStatus) return fail(window.fixtureStateStatus, 'state_unavailable');
      return answer({ call: card(String(config.params.sessionId), window.fixtureEnded ? 'ended' : 'active'), replayAllowed: false });
    }
    if (config.url === '/rora/main/calls/active') {
      const data = { activeCall: !window.fixtureActiveEmpty && (created || ['join', 'late-join', 'retry'].includes(scenario)) && !window.fixtureEnded ? session : null };
      if (window.fixtureDelayPoll) return new Promise(resolve => window.fixturePoll.push(() => resolve(answer(data))));
      return answer(data);
    }
    if (config.url === '/rora/main/messages/threads') return answer({ threads: ['991', '992'].map(id => ({ id, kind: scenario === 'lifecycle-group' ? 'group' : 'dm', name: scenario === 'lifecycle-group' ? 'Fixture group' : null, counterpart: { id: 998, username: 'peer', name: `Fixture ${id}` }, unreadCount: 0 })) });
    if (/\/messages\/threads\/\d+$/.test(config.url)) return answer({ messages: [], pagination: { hasMore: false } });
    if (config.url.endsWith('/look-into')) return answer({ summaries: [{ verseKey: 'aesthetic_club', verseId: 81, verseName: 'Fixture DM', subaccountId: 9001, capabilities: caps,
      targets: [{ targetId: nativeThread, threadId: nativeThread, surfaceKind: 'direct_message', title: 'Fixture peer', selfSubaccountId: 9001, otherParties: [{ subaccountId: 9002, displayName: 'Fixture peer' }], capabilities: caps }] }] });
    if (config.url.endsWith('/look-into/thread')) return answer({ messages: [], selfSubaccountId: 9001, pagination: { hasMore: false } });
    if (config.url.endsWith('/held-text')) return answer({ ok: true, items: [], nextCursor: null });
    if (config.url.endsWith('/contacts')) return answer({ contacts: [] });
    if (config.url.endsWith('/metadata')) return answer({});
    if (config.url.endsWith('/settings/blocks')) return answer({ blocks: [] });
    if (config.url.includes('/blocks/relation/')) return answer({ relation: null });
  }
  if (config.url.endsWith('/read')) return answer({ ok: true });
  if (config.url === '/rora/main/usage/heartbeat') return answer({ ok: true, recorded: false, limit: null });
  if (config.url === '/rora/main/moderation/report' && reporting) {
    return new Promise((resolve, reject) => { window.fixtureFinishReport = () => {
      if (scenario === 'report-duplicate') return reject(new axios.AxiosError('Fixture duplicate', 'ERR_BAD_RESPONSE', config, null,
        { status: 409, data: { error: 'You have already reported this content' }, config, headers: {} }));
      if (scenario === 'report-failure') return reject(new axios.AxiosError('Fixture failure', 'ERR_BAD_RESPONSE', config, null,
        { status: 503, data: { error: 'UNTRUSTED REPORT DETAILS' }, config, headers: {} }));
      resolve({ status: 201, data: { reportId: 301, status: 'open', callContext: scenario.slice(7) }, config, headers: {} });
    }; });
  }
  if (config.url === '/rora/main/calls/create') {
    const result = () => {
      if (scenario === 'create' || scenario === 'late-refusal') return fail();
      if (scenario === 'provider') return fail(503, 'internal_error');
      if (lifecycleFixture) {
        const records = window.fixtureJournal();
        if (!records.some(row => row.value?.operationId === body.operationId)) throw Error('Intent not durable before create');
        session.lifecycle = card().lifecycle;
      }
      created = true; return answer({ session });
    };
    return ['late-create', 'late-refusal'].includes(scenario) ? delayed(result) : result();
  }
  if (config.url === '/rora/main/calls/leave' || config.url === '/rora/main/calls/end') {
    if (window.fixtureExitUnknown) return fail(503, 'unavailable');
    if (scenario === 'lifecycle-group' && config.url.endsWith('/leave')) return answer({ ok: true, callEnded: false });
    window.fixtureExpire(); return answer({ ok: true, callEnded: true, session, participantsClosed: true, providerRoomClosed: true });
  }
  if (config.url === '/rora/main/calls/join') {
    if (scenario === 'late-join') return delayed(() => answer({ session }));
    return scenario === 'join' || scenario === 'start-join' ? fail() : answer({ session });
  }
  if (config.url === '/rora/main/calls/token') {
    tokens++;
    const result = () => scenario === 'token' || scenario === 'late-token-refusal' || scenario === 'retry' && tokens > 1 ? fail()
      : answer({ status: 'ready', wsUrl: 'wss://fixture.invalid', token: 'local-fixture-only', roomName: 'fixture', session });
    return ['late-token', 'late-token-refusal'].includes(scenario) ? delayed(result) : result();
  }
  window.fixtureUnexpected.push(`${config.method} ${config.url}`);
  throw Error('Unexpected fixture endpoint');
};
const self = { id: 999, username: 'fixture', name: 'Fixture' }, noop = () => {};
function ConversationFixture() {
  const [mounted, setMounted] = React.useState(true);
  const navigate = useNavigate();
  window.fixtureConversation = { setMounted, navigate };
  return mounted ? <MessagesSection /> : <p>Fixture destination</p>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{ user: self }}>
  <MainContext.Provider value={{ user: self, clearInboxFocusIntent: noop, setVerseSettingsOpen: noop, openProfileForUser: noop,
    openProfileByUsername: noop, pushInboxFocusIntent: noop, returnToPreviousMainPage: noop }}>
    <UserModerationProvider><CallOwner><div className={`main-shell-root${innerWidth < 600 ? ' is-phone' : ''}`} style={{ height: '100dvh' }}><ConversationFixture /></div><Toaster /></CallOwner></UserModerationProvider>
  </MainContext.Provider></AuthContext.Provider></BrowserRouter>);
