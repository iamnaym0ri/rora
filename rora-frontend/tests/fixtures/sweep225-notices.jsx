import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router';
import { AuthContext } from '../../src/authContext.js';
import VerseGenerateFlow from '../../src/pages/VerseGenerateFlow.jsx';
import InfoRouteHost from '../../src/pages/legal/InfoRouteHost.jsx';
import InfoLink from '../../src/pages/legal/InfoLink.jsx';
import UpcomingPolicy from '../../src/pages/legal/UpcomingPolicy.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { dismissNativeTop, nativeDismissDepth } from '../../src/platform/backStack.js';
import axios from '../../src/axios.jsx';
import publicAxios from 'axios';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/mobile/mobileExperience.css';

if (!import.meta.env.DEV) throw Error('Fixture only');
const user = { id: 900001, username: 'fixture-notice-owner' };
nativeSessionBoundary.reset(user.id);
window.fixtureReads = []; window.fixtureWrites = 0;
window.fixtureBack = dismissNativeTop; window.fixtureDepth = nativeDismissDepth;
axios.get = async url => {
  window.fixtureReads.push(url);
  if (url === '/verses/outreach-drafts/capability') return { data: { enabled: false } };
  if (url.startsWith('/verses/resolve/')) throw { response: { status: 404 } };
  if (url === '/legal/upcoming') return { data: {} };
  throw Error(`Unexpected fixture read ${url}`);
};
for (const method of ['post', 'patch', 'put', 'delete']) axios[method] = async () => { window.fixtureWrites++; throw Error('Fixture forbids mutation'); };
publicAxios.get = async url => {
  window.fixtureReads.push(url);
  if (url === '/rora/main/legal/catalog') return { data: { upcoming: null } };
  throw Error(`Unexpected public fixture read ${url}`);
};
export default function FixturePage() {
  const [creator, setCreator] = useState(false);
  window.fixtureUnmountCreator = () => setCreator(false);
  return <main className={`main-shell-root${innerWidth < 600 ? ' is-phone' : ''}`} style={{ height: '100dvh', background: '#000', color: '#fff' }}>
    <button id="fixture-open-creator" onClick={() => setCreator(true)}>Open creator fixture</button>
    <InfoLink to="/legal/upcoming">Upcoming fixture</InfoLink>
    {creator && <VerseGenerateFlow onClose={() => setCreator(false)} />}
  </main>;
}
document.documentElement.dataset.roraTheme = 'dark';
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{ user, legalStatus: { acceptedAll: true, acceptedPrivacy: { isCurrent: true } } }}>
  <InfoRouteHost><Routes><Route path="/legal/upcoming" element={<UpcomingPolicy />} /><Route path="*" element={<FixturePage />} /></Routes></InfoRouteHost>
</AuthContext.Provider></BrowserRouter>);
