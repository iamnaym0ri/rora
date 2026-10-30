// Local-only actual-component fixture. All accounts and responses are synthetic.
/* eslint-disable react-refresh/only-export-components -- Standalone fixture entry. */
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import '../../src/App.css';
import Register from '../../src/pages/Register.jsx';
import RegisterComplete from '../../src/pages/RegisterComplete.jsx';
import Login from '../../src/pages/Login.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { COUNTRY_UNAVAILABLE, REGION_REQUIRES_ADULT } from '../../src/pages/auth/signupGates.js';
import '../../src/index.css';
import '../../src/theme/theme.css';

if (!import.meta.env.DEV || !['127.0.0.1', 'localhost'].includes(location.hostname)) throw Error('Local development fixture only');
const params = new URLSearchParams(location.search), view = params.get('view') || 'email';
const scenario = params.get('scenario') || 'region';
nativeSessionBoundary.reset(null);
window.fixtureCalls = []; window.fixtureApplied = []; window.fixturePending = null;
window.fixtureChangeAccount = () => nativeSessionBoundary.reset(998);
const fail = (status, code, message) => Promise.reject({ response: { status, data: { code, message } } });
let completions = 0;
axios.get = async (url, config) => {
  window.fixtureCalls.push({ method: 'GET', url, config });
  if (url === '/rora/main/auth/signup/mode') {
    if (scenario === 'probe403') return fail(403, 'country_not_available', COUNTRY_UNAVAILABLE);
    if (scenario === 'probe503') return fail(503, 'unavailable', 'Unavailable');
    return { data: { mode: scenario === 'waitlist' ? 'waitlist_only' : 'public',
      ...(scenario === 'country' ? { available: false, code: 'country_not_available' } : {}) } };
  }
  if (url === '/rora/main/auth/providers') return { data: { providers: {} } };
  return { data: {} };
};
axios.post = async (url, body, config) => {
  window.fixtureCalls.push({ method: 'POST', url, body: structuredClone(body), config });
  if (url.endsWith('/signup/eligibility')) {
    if (scenario === 'eligibility-country') return fail(403, 'country_not_available', COUNTRY_UNAVAILABLE);
    return { data: { eligible: true } };
  }
  if (url.endsWith('/signup/start')) {
    if (scenario === 'start-country') return fail(403, 'country_not_available', COUNTRY_UNAVAILABLE);
    return { data: { signupToken: 'fixture-setup-only' } };
  }
  if (url.endsWith('/signup/verify-email')) return { data: {} };
  if (url.endsWith('/complete-profile')) {
    completions++;
    if (scenario === 'complete-country') return fail(403, 'country_not_available', COUNTRY_UNAVAILABLE);
    if (scenario === 'complete-adult') return fail(403, 'region_requires_adult', REGION_REQUIRES_ADULT);
    if (scenario === 'malformed') return fail(403, 'region_required', 'Fixture malformed refusal');
    if (scenario === 'removed503') return Promise.reject({ response: { status: 503, data: { accountCreated: true, ageSignalPending: true, user: { id: 999, eligibilityReviewRequired: true }, message: 'Fixture service unavailable' } } });
    if (scenario === 'held201') return { status: 201, data: { ageSignalPending: true, user: { id: 999, birthdayRequired: true, eligibilityReviewRequired: true }, next: '/app' } };
    if (completions === 1 && scenario !== 'success') return fail(428, 'region_required', 'Choose your state to continue.');
    if (scenario === 'region-adult') return fail(403, 'region_requires_adult', REGION_REQUIRES_ADULT);
    if (scenario === 'region-country') return fail(403, 'country_not_available', COUNTRY_UNAVAILABLE);
    if (scenario === 'region-network') throw Error('Fixture connection lost');
    if (scenario === 'region-delayed') return new Promise((resolve, reject) => { window.fixturePending = { resolve, reject }; });
    return { data: { user: { id: 999, name: 'Fixture' }, next: '/app' } };
  }
  throw Error(`Unexpected fixture mutation: ${url}`);
};
for (const method of ['patch', 'put', 'delete']) axios[method] = async () => { throw Error('Unexpected fixture mutation'); };
function Fixture() {
  const [user, setUser] = useState(null);
  const auth = { user, legalStatus: { acceptedAll: true }, refreshUser: async () => null,
    setAuthedUser: value => { window.fixtureApplied.push(value.id); window.fixtureUser = value; nativeSessionBoundary.reset(value.id); setUser(value); },
    login: async () => { window.fixtureCalls.push({ method: 'LOGIN' }); if (scenario === 'login-adult') return fail(403, 'region_requires_adult', REGION_REQUIRES_ADULT); return {}; },
  };
  return <AuthContext.Provider value={auth}><Routes>
    <Route path="/app" element={<h1>Fixture signed in</h1>} />
    <Route path="/login" element={<Login />} />
    <Route path="/register" element={<Register />} />
    <Route path="*" element={view === 'oauth' ? <RegisterComplete /> : view === 'login' ? <Login /> : <Register />} />
  </Routes></AuthContext.Provider>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><Fixture /></BrowserRouter>);
