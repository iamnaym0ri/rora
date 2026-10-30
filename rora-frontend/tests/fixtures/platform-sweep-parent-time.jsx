/* eslint-disable react-refresh/only-export-components -- Local synthetic-account fixture. */
import { useContext, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, useNavigate, useLocation } from 'react-router';
import axios from '../../src/axios.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { dismissNativeTop } from '../../src/platform/backStack.js';
import { appVersionPolicy } from '../../src/platform/installedBuild.js';
import { parentLinkChanges } from '../../src/main/settings/parentLinkRuntime.js';
import UserModerationProvider from '../../src/main/moderation/UserModerationProvider.jsx';
import { UserModerationContext } from '../../src/main/moderation/userModerationContext.js';
import { AuthContext } from '../../src/authContext.js';
import InfoRouteHost from '../../src/pages/legal/InfoRouteHost.jsx';
import '../../src/index.css';
import '../../src/App.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
window.fixtureCalls = [];
window.fixtureLimit = { ok: true, recorded: false, limit: null };
window.fixtureBoundary = nativeSessionBoundary;
window.fixtureBack = dismissNativeTop;
window.fixtureVersion = appVersionPolicy;
window.fixtureInvalidate = () => parentLinkChanges.publish(nativeSessionBoundary.account(), nativeSessionBoundary.capture(), { kind: 'controls_changed' });
const realNow = Date.now; let offset = 0;
Date.now = () => realNow() + offset;
window.fixtureAdvance = ms => { offset += ms; };
const realInterval = window.setInterval, realClear = window.clearInterval;
const intervals = new Map(); let nextId = 1e8;
window.setInterval = (fn, ms, ...args) => {
  if (ms !== 60_000) return realInterval(fn, ms, ...args);
  const id = ++nextId; intervals.set(id, fn); return id;
};
window.clearInterval = id => { if (intervals.has(id)) intervals.delete(id); else realClear(id); };
window.fixtureTick = () => { offset += 60_000; [...intervals.values()].forEach(fn => fn()); };
window.fixtureVisibility = hidden => { Object.defineProperty(document, 'hidden', { configurable: true, value: hidden }); document.dispatchEvent(new Event('visibilitychange')); };
window.fixtureIntervals = intervals;
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  window.fixtureCalls.push({ path: config.url, method: config.method, body, csrf: Boolean(config.headers.get('X-CSRF-Token')), credentials: config.withCredentials });
  const response = data => ({ data: structuredClone(data), config, status: 200, headers: {} });
  const refuse = (status, data) => { throw new axios.AxiosError('Fixture refusal', 'ERR_BAD_RESPONSE', config, null, { config, status, data, headers: {} }); };
  if (config.url === '/rora/main/usage/heartbeat') {
    if (window.fixtureOffline) throw new axios.AxiosError('Fixture offline', 'ECONNABORTED', config);
    return response(window.fixtureLimit);
  }
  if (config.url === '/rora/main/feed') return refuse(423, { code: 'parent_time_limit_reached', resetsAt: '2026-11-01T05:00:00Z' });
  if (config.url === '/rora/main/settings/blocks/relation/998') return response({ ok: true, blocked: false, restricted: false });
  if (config.url === '/rora/main/legal/catalog') return response({ ok: true, documents: [] });
  throw Error(`Unexpected fixture API ${config.method} ${config.url}`);
};
window.fixtureRefuse = () => axios.get('/rora/main/feed').catch(() => null);
nativeSessionBoundary.reset(999);
function Controls() {
  const navigate = useNavigate(), location = useLocation(), safety = useContext(UserModerationContext);
  window.fixtureNavigate = navigate;
  window.fixtureReport = () => safety.openReport({ subjectType: 'user_profile', subjectId: '998', username: 'fixture-parent' });
  window.fixtureBlock = () => safety.openBlock({ id: 998, username: 'fixture-parent' });
  return <output data-testid="location">{location.pathname}</output>;
}
function WarmScreen() {
  const [draft, setDraft] = useState('unsent fixture draft');
  return <main><h1>Fixture Verse</h1><input aria-label="Warm draft" value={draft} onChange={event => setDraft(event.target.value)} /></main>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{ user: { id: 999 }, legalStatus: { acceptedAll: true } }}>
  <UserModerationProvider><Controls /><InfoRouteHost><Routes>
    <Route path="/settings" element={<main><h1>Fixture settings exit</h1><button type="button" onClick={() => history.back()}>Return from settings</button></main>} />
    <Route path="*" element={<WarmScreen />} />
  </Routes></InfoRouteHost></UserModerationProvider>
</AuthContext.Provider></BrowserRouter>);
