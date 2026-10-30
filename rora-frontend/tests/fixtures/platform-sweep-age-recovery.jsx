/* eslint-disable react-refresh/only-export-components -- Standalone local fixture. */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router';
import AuthProvider from '../../src/Auth.jsx';
import { useAuth } from '../../src/useAuth.js';
import axios from '../../src/axios.jsx';
import { retainSignupAgeSignal } from '../../src/platform/storeAgeSignals.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import Contact from '../../src/pages/Contact.jsx';
import '../../src/index.css';
import '../../src/theme/theme.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
window.fixtureNativeAge = true; window.fixtureNativeReads = 0; window.fixtureListeners = 0;
window.fixtureCalls = []; window.fixtureLegal = false; window.fixtureAllowReport = false; window.fixtureMeFailure = false;
window.fixtureUser = null;
window.fixtureSignal = { platform: 'android', source: 'google_play_age_signals', status: 'shared', lowerBound: 16, upperBound: 17, observedAt: '2026-10-29T12:00:00Z' };
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const data = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  window.fixtureCalls.push({ method: config.method, url: config.url, data });
  const answer = body => ({ status: 200, data: body, config, headers: {} });
  const fail = (status, code) => Promise.reject(new axios.AxiosError('Fixture unavailable', 'ERR_BAD_RESPONSE', config, null, { status, data: { code }, config, headers: {} }));
  if (config.url === '/rora/main/me') return window.fixtureMeFailure ? fail(503, 'unavailable') : answer({ user: window.fixtureUser });
  if (config.url === '/rora/main/legal/consent-status') return answer({ acceptedAll: window.fixtureLegal });
  if (config.url === '/rora/main/legal/accept') { window.fixtureLegal = true; return answer({ acceptedAll: true }); }
  if (config.url === '/rora/main/account/age-signal') {
    if (!window.fixtureLegal) return fail(451, 'legal_consent_required');
    if (!window.fixtureAllowReport) return fail(503, 'unavailable');
    window.fixtureUser = { id: 999, username: 'fixture', birthdayRequired: false, eligibilityReviewRequired: false };
    return answer({ ok: true });
  }
  throw Error(`Unexpected fixture endpoint: ${config.url}`);
};
function Content() {
  const auth = useAuth(); window.fixtureAuth = auth;
  return <Routes><Route path="/contact" element={<Contact />} /><Route path="*" element={<h1>Fixture account {auth.user?.id || 'signed out'}</h1>} /></Routes>;
}
window.fixtureSeed = ({ pending = true, legal = false } = {}) => {
  window.fixtureLegal = legal;
  window.fixtureUser = { id: 999, username: 'fixture', birthdayRequired: true, eligibilityReviewRequired: true };
  window.fixtureAuth.setAuthedUser({ ...window.fixtureUser, ...(pending ? { ageSignalPending: true } : {}) }, 'signup');
  if (pending) retainSignupAgeSignal({ status: 201, data: { ageSignalPending: true, user: window.fixtureUser } }, window.fixtureSignal);
};
window.fixtureBoundary = () => ({ account: nativeSessionBoundary.account(), generation: nativeSessionBoundary.capture() });
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthProvider><Content /></AuthProvider></BrowserRouter>);
