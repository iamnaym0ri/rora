/* eslint-disable react-refresh/only-export-components */
import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route, useLocation, useNavigate } from 'react-router';
import { AuthContext } from '../../src/authContext.js';
import axios from '../../src/axios.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { setMediaActive } from '../../src/platform/mediaLifecycle.js';
import { callPermissionActivity } from '../../src/platform/callPermissionActivity.js';
import CallProvider from '../../src/main/messages/CallProvider.jsx';
import { useCall } from '../../src/main/messages/CallContext.js';
import '../../src/index.css';
import '../../src/main/main.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
nativeSessionBoundary.reset(999);
const session = { id: 901, creator_user_id: 999, status: 'active', created_at: new Date(Date.now() - 70000).toISOString() };
window.fixture = { calls: [], packets: [], rooms: [], disconnects: 0, active: null, denyDm: false,
  reset: () => nativeSessionBoundary.reset(997), background: () => setMediaActive(false) };
callPermissionActivity.subscribe(setMediaActive);
nativeSessionBoundary.onReset(() => callPermissionActivity.cancel());
window.fixture.inactivePrompt = () => callPermissionActivity.setActive(false, 'ios');
window.fixture.foreground = () => callPermissionActivity.setActive(true, 'ios');
window.fixture.trueBackground = () => callPermissionActivity.background();
if (new URLSearchParams(location.search).has('nativePermissions')) {
  Capacitor.isNativePlatform = () => true;
  window.fixture.captureRequests = []; window.fixture.stoppedTracks = 0;
  navigator.mediaDevices.getUserMedia = async args => {
    window.fixture.captureRequests.push(args);
    if (window.fixture.denyCapture) throw new DOMException('fixture-only', 'NotAllowedError');
    if (window.fixture.deferCapture) await new Promise(resolve => { window.fixture.finishCapture = resolve; });
    return { getTracks: () => [{ stop() { window.fixture.stoppedTracks++; } }] };
  };
}
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  window.fixture.calls.push({ url: config.url, method: config.method, body: typeof config.data === 'string' ? JSON.parse(config.data) : config.data, params: config.params });
  const ok = data => ({ data, status: 200, config, headers: {} });
  if (config.url === '/rora/main/calls/active') return ok({ activeCall: window.fixture.active });
  if (config.url === '/rora/main/calls/state') {
    if (window.fixture.deferState) await new Promise(resolve => { window.fixture.finishState = resolve; });
    return ok({ call: { kind: 'call', sessionId: 901, scope: 'main', threadId: window.fixture.wrongThread ? 'bad' : '991',
      status: 'active', canJoin: true, video: window.fixture.video !== false, caller: { kind: 'user', id: 998 }, startedAt: session.created_at } });
  }
  if (config.url.endsWith('/calls/create')) { window.fixture.active = session; return ok({ session }); }
  if (config.url.endsWith('/calls/join')) {
    if (window.fixture.joinError) throw Object.assign(Error('fixture terminal'), { response: window.fixture.joinError });
    return ok({ session });
  }
  if (config.url.endsWith('/calls/token')) return ok({ status: 'ready', wsUrl: 'fixture-only', token: 'fixture-only', session });
  if (config.url.endsWith('/calls/leave')) { window.fixture.active = null; return ok({ ok: true, callEnded: true, session: { status: 'ended' }, participantsClosed: true, providerRoomClosed: true }); }
  if (config.url === '/rora/main/friends') return ok({ friends: [{ friend_id: 998 }] });
  if (/^\/rora\/main\/profile\/\d+$/.test(config.url)) { const id = Number(config.url.split('/').at(-1)); return ok({ core: { userId: id, username: id === 999 ? 'alex' : 'david', name: id === 999 ? 'Alex' : 'David', profilePicture: '' }, banner: {} }); }
  if (config.url === '/rora/main/messages/thread') {
    if (window.fixture.denyDm) throw Object.assign(Error('Denied'), { response: { status: 403, data: { code: 'dm_policy_blocked' } } });
    return ok({ thread: { id: 992 } });
  }
  throw Error(`Unexpected fixture request ${config.url}`);
};
function Messages() {
  const call = useCall();
  const { configure } = call;
  useEffect(() => { configure({ key: '999:main:991', account: 999, threadId: '991', scope: { scope: 'main' },
    title: 'Fixture group', kind: 'group', returnTo: { path: '/main/messages', state: { thread: '991' } } }); }, [configure]);
  return <><button onClick={call.handleVoiceCallClick}>Start fixture call</button>
    <button onClick={call.handleVideoCallClick}>Start fixture video</button><output data-testid="call-notice">{call.callNotice}</output></>;
}
function Page() {
  const nav = useNavigate(), loc = useLocation(); const call = useCall();
  useEffect(() => () => callPermissionActivity.cancel(), [loc.key]);
  window.fixture.call = call;
  window.fixture.state = { route: loc.pathname, session: call.callSession?.id, status: call.roomStatus, open: call.vcOverlayOpen, admission: call.admissionOpen, media: call.mediaState };
  return <><output data-testid="route">{loc.pathname}</output><button onClick={() => nav('/main/feed')}>Feed</button><button onClick={() => nav(-1)}>Back</button>
    <button onClick={() => call.answerIncomingCall({ account: 999, sessionId: '901', threadId: '991', video: true, name: 'David' }, { path: loc.pathname })}>Answer fixture video</button>
    <button onClick={() => call.joinCall({ card: { kind: 'call', sessionId: 901, scope: 'main', threadId: '991', status: 'active', canJoin: true, video: false } })}>Answer fixture timeline</button>
    <Routes><Route path="/main/messages" element={<Messages />} /><Route path="*" element={<p>Fixture destination</p>} /></Routes></>;
}
createRoot(document.getElementById('root')).render(<MemoryRouter initialEntries={['/main/messages']}><AuthContext.Provider value={{ user: { id: 999, username: 'alex' } }}><CallProvider><Page /></CallProvider></AuthContext.Provider></MemoryRouter>);
