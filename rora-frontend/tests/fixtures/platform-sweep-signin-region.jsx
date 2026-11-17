/* eslint-disable react-refresh/only-export-components -- Standalone local fixture. */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';
import AuthProvider from '../../src/Auth.jsx';
import { useAuth } from '../../src/useAuth.js';
import Login from '../../src/pages/Login.jsx';
import AppNoticeHost from '../../src/platform/AppNoticeHost.jsx';
import axios from '../../src/axios.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import '../../src/App.css';
import '../../src/index.css';
import '../../src/theme/theme.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const params = new URLSearchParams(location.search);
const scenario = params.get('case') || sessionStorage.getItem('signin-case') || 'password';
sessionStorage.setItem('signin-case', scenario);
window.fixtureCalls = []; window.fixtureUser = null; window.fixtureRegionMode = 'success';
window.fixtureChangeAccount = () => nativeSessionBoundary.reset(998);
const user = { id: 999, username: 'fixture', birthdayRequired: false, eligibilityReviewRequired: false };
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  window.fixtureCalls.push({ method: config.method, url: config.url, fields: Object.keys(body || {}),
    ...(config.url === '/rora/main/auth/region' ? { body } : {}),
    credentials: config.withCredentials, csrf: config.headers?.get?.('X-CSRF-Token') === 'fixture-csrf' });
  const answer = (data, status = 200) => ({ status, data, config, headers: {} });
  const fail = (status, code) => Promise.reject(new axios.AxiosError('Fixture response', 'ERR_BAD_RESPONSE', config, null,
    { status, data: { code, message: 'Fixture response', confirmPath: 'https://untrusted.invalid/region' }, config, headers: {} }));
  if (config.url === '/rora/main/me') return answer({ user: window.fixtureUser });
  if (config.url === '/rora/main/auth/providers') return answer({ providers: {} });
  if (config.url === '/rora/main/auth/signup/mode') return answer({ mode: 'public', available: true });
  if (config.url === '/rora/main/auth/oauth/link-context') return answer({});
  if (config.url === '/rora/main/settings') return answer({});
  if (config.url === '/rora/main/legal/consent-status') return answer({ acceptedAll: true, acceptedTerms: { isCurrent: true }, acceptedPrivacy: { isCurrent: true } });
  if (config.url === '/rora/main/login') {
    if (scenario === 'ordinary') { window.fixtureUser = user; return answer({ user, successful: true }); }
    if (scenario === 'two-factor') return answer({ twoFactorRequired: true });
    if (scenario === 'wrong-status') return fail(403, 'region_required');
    return fail(428, 'region_required');
  }
  if (config.url === '/rora/main/auth/2fa/verify') return fail(428, 'region_required');
  if (config.url === '/rora/main/auth/region') {
    const finish = () => {
      if (window.fixtureRegionMode === 'expired') return fail(401, 'region_confirmation_expired');
      if (window.fixtureRegionMode === 'unavailable') return fail(503, 'age_status_unavailable');
      if (window.fixtureRegionMode === 'invalid') return fail(400, 'invalid_region');
      if (window.fixtureRegionMode === 'malformed') return answer({ successful: true });
      if (window.fixtureRegionMode === 'lost') throw new axios.AxiosError('Fixture lost response', 'ERR_NETWORK', config);
      if (body.region === 'TN') return fail(403, 'region_requires_adult');
      window.fixtureUser = user; return answer({ user, successful: true });
    };
    if (window.fixtureRegionMode === 'delayed') return new Promise(resolve => { window.fixtureFinish = () => resolve(finish()); });
    return finish();
  }
  throw Error(`Unexpected fixture endpoint: ${config.url}`);
};
function Content() {
  const auth = useAuth(); window.fixtureAuth = auth;
  return <Routes><Route path="/app/*" element={<h1>Fixture signed in {auth.user?.id || 'none'}</h1>} />
    <Route path="*" element={<Login />} /></Routes>;
}
// 2.2.19h: Login's form errors are 5-second toasts; mount the app's toast host so they render here.
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthProvider><Content /></AuthProvider><AppNoticeHost /></BrowserRouter>);
