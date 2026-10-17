// Copy into rora-frontend/output/playwright/main-batch4-preview/fixture.jsx.
// Only synthetic data. Axios never makes a network request.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route, useNavigate, useLocation } from 'react-router';
import { Capacitor } from '@capacitor/core';
import VersePreviewPage from '../../../src/pages/VersePreviewPage.jsx';
import { AuthContext } from '../../../src/authContext.js';
import { MainContext } from '../../../src/main/MainContext.jsx';
import { nativeSessionBoundary } from '../../../src/platform/sessionBoundary.js';
import axios from '../../../src/axios.jsx';
import '../../../src/index.css';
import '../../../src/App.css';
import '../../../src/theme/theme.css';
import '../../../src/mobile/mobileExperience.css';

if (location.search.includes('native')) {
  Capacitor.isNativePlatform = () => true;
  Capacitor.getPlatform = () => 'android';
}
nativeSessionBoundary.reset(90001, { reason: 'session_start' });
const state = window.__preview = { requests: [], payloads: {}, held: {}, released: {} };
state.payload = (slug, avatarUrl, author = true) => ({
  verse: { verse_id: slug, name: 'Same display name', slug, is_predefined: false },
  showcase: { title: 'Same display name', description: 'Synthetic preview description' },
  viewer: { authenticated: true, cta: 'enter' },
  author: author ? { userId: 91000, username: 'creator name', displayName: 'Main Creator', avatarUrl, description: 'Main profile description' } : null,
});
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const path = new URL(config.url, location.origin).pathname;
  if (config.method !== 'get' || !path.startsWith('/verses/preview/')) throw Error('Unexpected fixture request');
  const slug = decodeURIComponent(path.split('/').at(-1));
  const data = state.payloads[slug] || state.payload(slug, null);
  state.requests.push({ method: config.method, path, viewer: nativeSessionBoundary.account() });
  if (state.held[slug]) await new Promise(resolve => { state.released[slug] = resolve; });
  if (data.status) throw Object.assign(Error('Fixture preview denied'), { config, response: { status: data.status, data: { message: 'Preview unavailable' } } });
  return { config, status: 200, data, headers: {} };
};

function Fixture() {
  const navigate = useNavigate(), current = useLocation();
  const [user, setUser] = useState({ id: 90001 });
  state.navigate = navigate;
  state.account = id => { nativeSessionBoundary.reset(id, { reason: 'fixture_account' }); setUser({ id }); };
  state.path = current.pathname;
  const embedded = !location.search.includes('standalone');
  return <AuthContext.Provider value={{ user }}><MainContext.Provider value={{ user }}>
    <div className={`main-shell-root${innerWidth < 600 ? ' is-phone' : ''}`} style={{ height: '100dvh' }}>
      <Routes>
        <Route path="/preview/:verseName" element={<VersePreviewPage embeddedShell={embedded} />} />
        <Route path="/profile/:username" element={<p data-profile-destination>{current.pathname}</p>} />
        <Route path="*" element={<p>Fixture home</p>} />
      </Routes>
    </div>
  </MainContext.Provider></AuthContext.Provider>;
}
createRoot(document.getElementById('root')).render(<MemoryRouter initialEntries={['/preview/initial']}><Fixture /></MemoryRouter>);
