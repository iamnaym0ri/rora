import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { ChevronLeft } from 'lucide-react';
import { AuthContext } from '../../src/authContext.js';
import { MainContext } from '../../src/main/MainContext.jsx';
import FeedSection from '../../src/main/sections/FeedSection.jsx';
import useProfilePullRefresh from '../../src/main/mobile/useProfilePullRefresh.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import axios from '../../src/axios.jsx';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
if (!import.meta.env.DEV) throw Error('Fixture only');
const params = new URLSearchParams(location.search);
const user = { id: 900001, username: 'fixture-feed-owner' };
nativeSessionBoundary.reset(user.id);
window.fixtureReads = []; window.fixtureWrites = 0; window.fixturePending = []; window.fixtureBacks = 0;
const packets = (generation = 1, count = 12) => Array.from({ length: count }, (_, n) => ({
  packetId: `feed-fixture-${generation}-${n}`, packetType: 'fixture_post', renderVariant: 'default',
  verse: { verseId: 900010, verseKey: 'fixture', verseName: 'Fixture Verse' },
  content: { contentType: 'verse_post', contentId: String(n) },
  payload: { title: `Generation ${generation} post ${n}`, text: 'Benign fixture text for feed scrolling.', body: 'Benign fixture text for feed scrolling.', actions: [], stats: {} },
  meta: { createdAt: '2026-11-03T00:00:00Z' },
}));
let feedReads = 0;
axios.get = async (url, config) => {
  window.fixtureReads.push({ url, params: config?.params });
  if (url === '/rora/main/feed/joined-verses') {
    if (++feedReads === 1) return { data: { packets: packets(1, params.has('empty') ? 0 : 12), hasMore: false } };
    return new Promise((resolve, reject) => window.fixturePending.push({ resolve, reject }));
  }
  if (url === '/rora/main/friends-corner') return { data: { friends: [] } };
  if (url === '/rora/main/verses/metadata') return { data: { metadata: {} } };
  throw Error(`Unexpected fixture read ${url}`);
};
for (const method of ['post','put','patch','delete']) axios[method] = async () => { window.fixtureWrites++; throw Error('Fixture forbids mutation'); };
window.fixtureResolve = (generation = 2, count = 12, more = false) => window.fixturePending.shift()?.resolve({ data: { packets: packets(generation, count), hasMore: more, nextCursor: more ? 'fixture-cursor' : null } });
window.fixtureReject = status => window.fixturePending.shift()?.reject(status ? { response: { status, data: { message: 'Fixture read refusal' } } } : Error('Fixture offline'));
const noop = () => {};
const main = { user, openProfileByUsername: noop, openProfileForUser: noop, pushInboxFocusIntent: noop, setVerseSettingsOpen: noop };
function ProfileGesture() {
  const root = useRef(null);
  const state = useProfilePullRefresh(root, { enabled: true, refresh: () => new Promise((resolve,reject) => window.fixturePending.push({resolve,reject})), scope: 'profile-fixture' });
  return <section ref={root} className="main-profile-section" style={{height:500,overflow:'auto'}}>
    <div className={`main-profile-pull-indicator${state === 'refreshing' ? ' is-refreshing' : ''}`}><span /></div>
    <div className="main-profile-grid" style={{height:1500}}>Profile gesture fixture</div><output>{state}</output>
  </section>;
}
function Fixture() {
  const [mounted,setMounted] = useState(true);
  window.fixtureUnmount = () => setMounted(false);
  return <AuthContext.Provider value={{ user }}><MainContext.Provider value={main}><MemoryRouter initialEntries={['/app/feed']}>
    <div className={`main-shell-root${innerWidth < 600 ? ' is-phone' : ''}`}>
      <header id="main-mobile-topbar-slot" style={{height:50}}>Fixture top bar</header>
      <div style={{height:'calc(100dvh - 110px)', minHeight:0}}>{mounted && (params.has('profile') ? <ProfileGesture /> : <FeedSection />)}</div>
      <header className={`main-chat-head${params.has('look') ? ' is-look-into-chat' : ''}`} style={{height:60}}>
        <button className="main-messages-mobile-back" aria-label="Back to conversations" onClick={() => window.fixtureBacks++}><ChevronLeft size={20} /></button>Fixture DM header
      </header>
    </div>
  </MemoryRouter></MainContext.Provider></AuthContext.Provider>;
}
document.body.classList.add('main-shell-viewport-lock');
document.documentElement.dataset.roraTheme = 'dark';
createRoot(document.getElementById('root')).render(<Fixture />);
