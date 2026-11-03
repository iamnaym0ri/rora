import React, { useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, useLocation, useNavigate } from 'react-router';
import axios from '../../src/axios.jsx';
import { MainContext } from '../../src/main/MainContext.jsx';
import OverviewSection from '../../src/main/sections/OverviewSection.jsx';
import { createActiveDeepLinkReturn, resolveDeepLinkOrigin } from '../../src/main/utils/deepLinkReturn.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import '../../src/index.css';
import '../../src/mobile/mobileExperience.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';

// Dev-only, all reads and analytics are intercepted. No live accounts/content.
if (!import.meta.env.DEV) throw new Error('Fixture is development only');
document.documentElement.dataset.roraTheme = 'dark';
const art = color => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="360" height="180"><rect width="360" height="180" fill="${color}"/></svg>`)}`;
const controls = [
  { key: 'enter', label: 'Enter', primary: true }, { key: 'mute', label: 'Mute' },
  { key: 'set-default', label: 'Make default' }, { key: 'pin', label: 'Pin to Overview' },
  { key: 'deactivate', label: 'Go dormant', destructive: true }, { key: 'leave', label: 'Leave Verse', destructive: true },
];
const rows = [
  { id: 12, verseId: 1, verseKey: 'aesthetics', verseName: 'Fixture Aesthetic', isPredefined: true, role: 'member', state: 'active', displaySlot: 0 },
  { id: 315, verseId: 145, verseKey: 'self', verseName: 'Fixture Showcase', slug: 'fixture-showcase', defaultSurface: 'feed', isPredefined: false, role: 'member', state: 'active', displaySlot: 1 },
];
const payloads = Object.fromEntries(rows.map((row, i) => [row.verseId, {
  verseId: row.verseId, slug: row.slug, isPredefined: row.isPredefined, recipeKey: i ? 'showcase_wall' : 'aesthetics', recipeLabel: i ? 'Showcase' : 'Aesthetic',
  identity: { name: row.verseName, visibility: 'public', defaultSurface: row.defaultSurface,
    carouselBackground: { kind: i ? 'hero' : 'banner', src: art(i ? '#2077cc' : '#207744') },
    heroImageUrl: art('#ff0000'), backgroundImageUrl: art('#ff00ff') },
  viewer: { role: 'member', standing: 'active', subaccount: { displayName: 'Fixture persona' } },
  headline: { members: 2, content: { key: 'posts', label: 'Posts', value: 0 } }, facts: [],
  details: Array.from({ length: 16 }, (_, n) => ({ key: `fact-${n}`, label: `Membership fact ${n}`, value: `Fixture ${n}` })), controls,
}]));
window.fixtureCalls = [];
axios.get = async (url) => {
  window.fixtureCalls.push({ method: 'GET', url });
  if (url === '/rora/main/overview/poll') return { data: { cockpit: { visible: rows, overflow: [], deactivated: [] }, membershipPayloads: payloads } };
  if (url === '/rora/main/verses/metadata') return { data: { metadata: {} } };
  return { data: { items: [], likes: [], profileData: {}, followers: [], following: [] } };
};
axios.post = async (url) => {
  window.fixtureCalls.push({ method: 'POST', url });
  if (url !== '/rora/main/verses/event') throw new Error('Fixture forbids mutations');
  return { data: { ok: true } };
};
nativeSessionBoundary.reset(30);
const context = { user: { id: 30, username: 'fixture' }, setVerseSettingsOpen: () => {} };
function VerseExitFixture() {
  const location = useLocation();
  const navigate = useNavigate();
  const exit = useRef(createActiveDeepLinkReturn(resolveDeepLinkOrigin(location.state)));
  return <main style={{ color: 'white', background: 'black', minHeight: '100vh' }}>
    <p data-testid="verse-path">{location.pathname}{location.search}</p>
    <button onClick={() => { const destination = exit.current?.(); if (destination) navigate(destination.path, { replace: true, state: destination.state }); }}>Exit Verse</button>
  </main>;
}
function App() {
  return <MainContext.Provider value={context}><Routes>
    <Route path="/verse/*" element={<VerseExitFixture />} />
    <Route path="*" element={<main className="main-shell-root is-phone" style={{ background: '#000', minHeight: '100dvh' }}><OverviewSection /></main>} />
  </Routes></MainContext.Provider>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><App /></BrowserRouter>);
