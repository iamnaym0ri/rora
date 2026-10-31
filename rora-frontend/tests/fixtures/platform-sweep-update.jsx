/* eslint-disable react-refresh/only-export-components -- Standalone local fixture. */
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal } from 'react-dom';
import { BrowserRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import AuthProvider from '../../src/Auth.jsx';
import { useAuth } from '../../src/useAuth.js';
import AppUpdateGate from '../../src/platform/AppUpdateGate.jsx';
import { appVersionPolicy } from '../../src/platform/installedBuild.js';
import { VERSION_POLICY_PATH } from '../../src/platform/appVersionPolicy.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { serviceNotices } from '../../src/api/serviceNoticeStore.js';
import '../../src/index.css';

if (!import.meta.env.DEV || !['127.0.0.1', 'localhost'].includes(location.hostname)) throw Error('Local development fixture only');
axios.defaults.baseURL = location.origin;
const scenario = new URLSearchParams(location.search).get('scenario') || 'warm';
const platform = appVersionPolicy.platform || 'android';
window.fixtureCalls = []; window.fixtureOpens = []; window.fixtureErrors = []; window.fixturePolicy = 'allowed'; window.fixtureServerGate = false;
const data = { platform, minimumVersion: '2.0.0+42', storeUrl: platform === 'ios' ? 'https://apps.apple.com/us/app/rora/id123456' : 'https://play.google.com/store/apps/details?id=com.rora.app' };
window.fixtureRefusal = () => ({ ok: false, code: 'update_required', ...data });
const reject = (config, status, body) => Promise.reject(new axios.AxiosError('Fixture response', 'ERR_BAD_RESPONSE', config, null, { status, data: body, config, headers: {} }));
axios.defaults.adapter = async config => {
  window.fixtureCalls.push({ method: config.method, url: config.url, data: config.data, headers: config.headers.toJSON() });
  if (config.url === VERSION_POLICY_PATH) {
    if (window.fixturePolicy === 'offline') return reject(config, 503, { code: 'unavailable' });
    return { status: 200, data: { ok: true, ...data, updateRequired: window.fixturePolicy !== 'allowed',
      ...(window.fixturePolicy === 'missing' ? { storeUrl: null } : {}), ...(window.fixturePolicy === 'unsafe' ? { storeUrl: 'https://unlisted.invalid/' } : {}) }, config, headers: {} };
  }
  if ((scenario === 'cold' && config.url === '/rora/main/me') || window.fixtureServerGate) return reject(config, 426, window.fixtureRefusal());
  if (config.url === '/rora/main/me') return { status: 200, data: { user: { id: 999, username: 'fixture', birthdayRequired: false } }, config, headers: {} };
  if (config.url === '/rora/main/legal/consent-status') return { status: 200, data: { acceptedAll: true }, config, headers: {} };
  if (config.url === '/rora/main/settings') return { status: 200, data: { settings: {} }, config, headers: {} };
  return { status: 200, data: {}, config, headers: {} };
};
window.fixtureRequest = (method, path) => axios.request({ method, url: path,
  ...(method !== 'get' ? { data: { text: '[sweep-test] local fixture', operationId: 'unchanged-fixture-operation' }, headers: { 'Idempotency-Key': 'unchanged-fixture-operation' } } : {}),
}).then(() => 'ok').catch(error => { window.fixtureErrors.push({ code: error.code, status: error.response?.status, update: Boolean(error.roraAppUpdate) }); return error.response?.status; });
window.fixtureState = () => ({ policy: appVersionPolicy.getSnapshot(), account: nativeSessionBoundary.account(), generation: nativeSessionBoundary.capture(), service: serviceNotices.getSnapshot() });
const openStore = async url => { window.fixtureOpens.push(url); if (window.fixtureOpenFail) throw Error('Fixture store unavailable'); };
function Content() {
  const auth = useAuth(), [draft, setDraft] = useState('Original local draft'), [late, setLate] = useState(false);
  window.fixtureAuth = auth; window.fixtureLate = () => setLate(true);
  return <main><h1>Fixture account {auth.user?.id || 'pending'}</h1><label>Draft<textarea value={draft} onChange={event => setDraft(event.target.value)} /></label>
    {late ? createPortal(<div role="dialog"><button>Late unrelated dialog</button></div>, document.body) : null}</main>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AppUpdateGate openStore={openStore} /><AuthProvider><Content /></AuthProvider></BrowserRouter>);
window.fixtureReady = true;
