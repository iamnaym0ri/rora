import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, useNavigate } from 'react-router';
import { AuthContext } from '../../src/authContext.js';
import VerseNav from '../../src/verseNav.jsx';
import VerseEntryLoading from '../../src/verses/VerseEntryLoading.jsx';
import { verseEntryIdentity, verseEntryPresentation } from '../../src/verses/verseEntryPresentation.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import axios from '../../src/axios.jsx';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/mobile/mobileExperience.css';

if (!import.meta.env.DEV) throw Error('Fixture only');
const params = new URLSearchParams(location.search);
const recipe = params.get('recipe') || 'reader';
const slug = recipe === 'aesthetic' ? 'aesthetics' : 'fixture-entry';
const names = { reader: 'The Quiet Archive', channel_hub: 'Common Ground', showcase_wall: 'Light Studies', aesthetic: 'Aesthetic Verse' };
const row = { slug, name: params.has('long') ? 'A very long Verse title with a continuous word LongUnbrokenFixtureTitleForViewportWrapping' : names[recipe] || 'Fixture Verse', recipeKey: recipe,
  identity: { nativeFontFamily: params.has('custom') ? 'Georgia, serif' : null } };
nativeSessionBoundary.reset(900001);
const hint = params.has('cold') ? null : verseEntryIdentity(row);
window.fixtureRequests = []; window.fixtureWrites = 0;
const pending = [];
const defer = (method, url, config) => {
  window.fixtureRequests.push({ method, url });
  return new Promise((resolve, reject) => pending.push({ method, url, resolve, reject, signal: config?.signal }));
};
axios.get = async (url, config) => {
  if (url.startsWith('/verses/resolve/')) return defer('get', url, config);
  window.fixtureRequests.push({ method: 'get', url });
  if (url.endsWith('/settings')) return { data: {} };
  if (url.endsWith('/recipeState')) return { data: {} };
  if (url.endsWith('/members')) return { data: { members: [] } };
  throw Error('Unexpected fixture read ' + url);
};
axios.post = async (url, body, config) => {
  if (url.startsWith('/verses/enter/')) return defer('post', url, config);
  window.fixtureWrites++; throw Error('Fixture forbids mutation ' + url);
};
for (const method of ['patch', 'put', 'delete']) axios[method] = async () => { window.fixtureWrites++; throw Error('Fixture forbids mutation'); };
window.fixtureResolve = (data, status = 0, index = 0) => {
  const request = pending.filter(x => !x.settled)[index];
  if (!request) throw Error('No pending fixture request');
  request.settled = true;
  if (status) request.reject({ response: { status } }); else request.resolve({ data });
};
window.fixturePending = () => pending.filter(x => !x.settled).map(x => ({ url: x.url, aborted: x.signal?.aborted || false }));
export default function Fixture() {
  const navigate = useNavigate();
  window.fixtureEnter = (nextSlug = slug, identity = hint) => navigate(`/verse/${nextSlug}`, { state: { verseEntry: identity, ...(params.has('known') ? { verseId: 900010 } : {}) } });
  window.fixtureLeave = () => navigate('/fixture-done');
  return <Routes><Route path="/verse/:verseName/*" element={<VerseNav />} />
    <Route path="/main/verses" element={<p>Fixture Verse list</p>} />
    <Route path="/fixture-done" element={<p>Fixture closed</p>} />
    <Route path="*" element={params.has('runtime') ? <button onClick={() => window.fixtureEnter()}>Enter fixture</button>
      : <VerseEntryLoading presentation={verseEntryPresentation({ slug, hint })} />} />
  </Routes>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{ user: { id: 900001 } }}><Fixture /></AuthContext.Provider></BrowserRouter>);
