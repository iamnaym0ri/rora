/* eslint-disable react-refresh/only-export-components -- Standalone synthetic fixture. */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';
import AuthProvider from '../../src/Auth.jsx';
import { useAuth } from '../../src/useAuth.js';
import Login from '../../src/pages/Login.jsx';
import Contact from '../../src/pages/Contact.jsx';
import axios from '../../src/axios.jsx';
import '../../src/App.css';
import '../../src/index.css';
import '../../src/theme/theme.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const scenario = new URLSearchParams(location.search).get('scenario') || 'password';
const user = { id: 999, username: 'fixture', name: 'Fixture', birthdayRequired: true, eligibilityReviewRequired: false };
window.fixtureUser = scenario === 'session' ? user : null;
window.fixtureCalls = []; window.fixtureUnexpected = []; window.fixtureSave = 'success';
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  window.fixtureCalls.push({ method: config.method, url: config.url,
    ...(config.url.endsWith('/complete-birthday') ? { body, privacy: config.headers?.get?.('X-Rora-Privacy-Document') } : {}) });
  const answer = data => ({ status: 200, data, config, headers: {} });
  const fail = (status, data) => Promise.reject(new axios.AxiosError('Fixture response', 'ERR_BAD_RESPONSE', config, null, { status, data, config, headers: {} }));
  if (config.url === '/rora/main/me') return answer({ user: window.fixtureUser });
  if (config.url === '/rora/main/auth/providers') return answer({ providers: {} });
  if (config.url === '/rora/main/auth/signup/mode') return answer({ mode: 'public', available: true });
  if (config.url === '/rora/main/auth/oauth/link-context' || config.url === '/rora/main/settings') return answer({});
  if (config.url === '/rora/main/legal/consent-status') return answer({ acceptedAll: true });
  if (config.url === '/rora/main/usage/heartbeat') return answer({ ok: true, recorded: false, limit: null });
  if (config.url === '/rora/main/login') {
    if (scenario === 'two-factor') return answer({ twoFactorRequired: true });
    window.fixtureUser = user; return answer({ user, successful: true });
  }
  if (config.url === '/rora/main/auth/2fa/verify') { window.fixtureUser = user; return answer({ user, successful: true }); }
  if (config.url === '/rora/main/auth/complete-birthday') {
    if (window.fixtureSave === 'locked') return fail(409, { code: 'birthday_locked', birthdayRequired: false });
    if (window.fixtureSave === 'malformed') return fail(409, { code: 'birthday_locked' });
    if (window.fixtureSave === 'review') return fail(403, { code: 'eligibility_review_required', message: 'Fixture review required' });
    window.fixtureUser = { ...user, birthdayRequired: false };
    return answer({ birthdayRequired: false });
  }
  window.fixtureUnexpected.push(config.url); throw Error('Unexpected fixture request');
};
function Content() {
  const auth = useAuth(); window.fixtureAuth = auth;
  return <Routes><Route path="/contact" element={<Contact />} />
    <Route path="*" element={auth.user ? <h1>Fixture content for {auth.user.id}</h1> : <Login />} /></Routes>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthProvider><Content /></AuthProvider></BrowserRouter>);
