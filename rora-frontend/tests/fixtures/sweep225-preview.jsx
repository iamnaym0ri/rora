import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route } from 'react-router';
import { AuthContext } from '../../src/authContext.js';
import { MainContext } from '../../src/main/MainContext.jsx';
import { MainSupportProvider } from '../../src/main/support/MainSupportContext.jsx';
import VersePreviewPage from '../../src/pages/VersePreviewPage.jsx';
import VerseGenerateFlow from '../../src/pages/VerseGenerateFlow.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import axios from '../../src/axios.jsx';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/mobile/mobileExperience.css';

if (!import.meta.env.DEV) throw Error('Fixture only');
const params = new URLSearchParams(location.search);
const user = { id: 900001, username: 'fixture-preview-owner' };
const editable = !params.has('readonly');
nativeSessionBoundary.reset(user.id);
window.fixtureReads = []; window.fixtureWrites = 0;
const identity = { name: 'Fixture Preview', descriptionState: 'present', description: 'Benign isolated preview.' };
const author = { anonymous: true, displayName: params.has('long') ? 'LongAnonymousAuthorFixtureName' : 'Fixture Author', description: params.has('long') ? 'A longer author description wrapping across several lines without overlapping the edit control.' : 'Fixture author description.', tappable: false };
axios.get = async (url) => {
  window.fixtureReads.push(url);
  if (url === '/verses/preview/fixture-preview') return { data: {
    verse: { verse_id: 900010, slug: 'fixture-preview', name: identity.name, recipe_key: 'reader', template_key: 'reader', status: 'active' },
    identity, author, anonymousAuthor: { editable }, viewer: { authenticated: true, isMember: true, cta: 'enter' },
    showcase: { title: identity.name, description: identity.description },
  } };
  if (url === '/rora/main/verses/900010/engagement-settings') return { data: { anonymousAuthor: { name: 'Fixture Author', editable, picture: null }, pendingPicture: null } };
  if (url === '/verses/outreach-drafts/capability') return { data: { enabled: false } };
  if (url.startsWith('/verses/resolve/')) throw { response: { status: 404 } };
  throw Error(`Unexpected fixture read ${url}`);
};
for (const method of ['post', 'patch', 'put', 'delete']) axios[method] = async () => { window.fixtureWrites++; throw Error('Fixture forbids mutation'); };
const noop = () => {};
const main = { user, setVerseShellBackground: noop, setVerseSettingsOpen: noop };
export default function Fixture() {
  const [creator, setCreator] = useState(false);
  return <AuthContext.Provider value={{ user }}><MainContext.Provider value={main}><MainSupportProvider activeSection="verses"><MemoryRouter initialEntries={['/preview/fixture-preview']}>
    <main className={`main-shell-root${innerWidth < 600 ? ' is-phone' : ''}`} style={{ height: '100dvh', background: '#000', color: '#fff' }}>
      {params.has('creator') ? <><button id="fixture-open-creator" onClick={() => setCreator(true)}>Open creator fixture</button>{creator && <VerseGenerateFlow onClose={() => setCreator(false)} />}</>
        : <Routes><Route path="/preview/:verseName" element={<VersePreviewPage embeddedShell={!params.has('standalone')} />} /></Routes>}
    </main>
  </MemoryRouter></MainSupportProvider></MainContext.Provider></AuthContext.Provider>;
}
document.documentElement.dataset.roraTheme = 'dark';
createRoot(document.getElementById('root')).render(<Fixture />);
