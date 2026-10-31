// Isolated Phase 3 fixture: real client components, memory-only API responses.
// No fixture entry is imported by the application.
import React, { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, useLocation, useNavigate } from 'react-router';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import { MainContext } from '../../src/main/MainContext.jsx';
import UserModerationProvider from '../../src/main/moderation/UserModerationProvider.jsx';
import { useUserModeration } from '../../src/main/moderation/userModerationContext.js';
import MessagesSection from '../../src/main/messages/MessagesSection.jsx';
import SharedVersePostHost from '../../src/main/components/SharedVersePostDialog.jsx';
import SettingsPage from '../../src/main/settings/SettingsPage.jsx';
import { resolveDeepLinkOrigin, deepLinkRestoreState } from '../../src/main/utils/deepLinkReturn.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { dismissNativeTop, nativeDismissDepth } from '../../src/platform/backStack.js';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/theme/lightRefinements.css';
import '../../src/main/main.css';
import '../../src/main/feed/feedBatch.css';
import '../../src/mobile/mobileExperience.css';

const self = { id: 999, username: 'fixture', name: 'Fixture' };
const thread = { id: '991', counterpart: { id: 998, username: 'fixture-peer', name: 'Fixture Peer' }, unreadCount: 0,
  lastMessage: { id: 1040, senderId: 998, body: '[sweep-test] fixture', createdAt: '2026-10-29T00:40:00Z' } };
const sharedContent = { contentType: 'verse_post', contentId: '9991', access: 'member', verseName: 'Fixture Reader', caption: '[sweep-test] shared fixture', media: [] };
const messages = Array.from({ length: 40 }, (_, i) => ({ id: 1001 + i, threadId: '991', senderId: i % 2 ? 998 : 999,
  body: `[sweep-test] fixture row ${i + 1} with a reading position to preserve`, attachments: [],
  meta: i === 23 ? { type: 'shared_content', sharedContent } : {}, createdAt: new Date(Date.UTC(2026, 9, 29, 0, i + 1)).toISOString() }));
const packet = { packetId: 'fixture-9991', packetType: 'post',
  verse: { verseId: 999, verseKey: 'reader', recipeKey: 'reader', verseName: 'Fixture Reader' },
  content: { contentId: '9991', contentType: 'reader_post', authorUsername: 'fixture' },
  meta: { authorUserId: 998, createdAt: '2026-10-29T00:00:00Z' },
  enterVerseUrl: '/verse/fixture-reader/feed', payload: { text: '[sweep-test] isolated post',
    extra: { recipeContent: { title: '[sweep-test] Reader fixture', excerpt: 'Isolated member card' } },
    stats: { likeCount: 0, commentCount: 0 }, actions: [] } };
nativeSessionBoundary.reset(self.id);
window.fixtureCalls = [];
window.fixtureNativeBack = dismissNativeTop;
window.fixtureDismissDepth = nativeDismissDepth;
axios.get = async (url, config) => {
  window.fixtureCalls.push({ method: 'GET', url });
  if (url.includes('/shared-post') || url.endsWith('/packet')) return { data: { access: 'member', packet } };
  if (url.includes('/blocks/relation/')) return { data: { relation: null } };
  if (url === '/rora/main/messages/threads') return { data: { threads: [thread] } };
  if (url.split('?')[0] === '/rora/main/messages/threads/991') return { data: { messages: config?.params?.since ? [] : messages, pagination: { hasMore: false, limit: 40 } } };
  if (url.includes('/look-into')) return { data: { summaries: [] } };
  if (url.endsWith('/contacts')) return { data: { contacts: [] } };
  if (url === '/rora/main/settings') return { data: { settings: {} } };
  if (url === '/rora/main/account/deletion') return { data: { pending: null, blockers: [], willArchive: [], willErase: [], proofMethod: 'password' } };
  return { data: {} };
};
for (const method of ['post', 'put', 'delete', 'patch']) axios[method] = async (url, body) => {
  window.fixtureCalls.push({ method: method.toUpperCase(), url, body });
  if (/\/read$/.test(url)) return { data: { ok: true } };
  throw Error(`Unexpected fixture mutation: ${method} ${url}`);
};

function Fixture() {
  const location = useLocation(), navigate = useNavigate();
  const { openBlock } = useUserModeration();
  useEffect(() => { window.fixtureLocation = location; window.fixtureNavigate = navigate; }, [location, navigate]);
  if (location.pathname.startsWith('/verse/')) return <section style={{ background: '#30402a', minHeight: '100dvh' }}>
    <h1>Isolated Verse destination</h1>
    <button onClick={() => {
      const origin = resolveDeepLinkOrigin(location.state);
      navigate(origin.path, { state: deepLinkRestoreState(origin) });
    }}>Return through Verse origin</button>
    <button onClick={() => openBlock({ id: 998, name: 'Fixture Peer' })}>Open global Block</button>
  </section>;
  if (new URLSearchParams(location.search).get('view') === 'settings') return <SettingsPage />;
  return <div className="main-shell-root is-phone" style={{ height: '100dvh' }}>
    <button id="block-trigger" onClick={() => openBlock({ id: 998, name: 'Fixture Peer' })}>Open global Block</button>
    <MessagesSection />
    <SharedVersePostHost />
  </div>;
}
const noop = () => {};
createRoot(document.getElementById('root')).render(<BrowserRouter>
  <AuthContext.Provider value={{ user: self, logout: noop, refreshUser: noop }}>
    <MainContext.Provider value={{ user: self, clearInboxFocusIntent: noop, setVerseSettingsOpen: noop,
      openProfileForUser: noop, openProfileByUsername: noop, pushInboxFocusIntent: noop, returnToPreviousMainPage: noop }}>
      <UserModerationProvider><Fixture /></UserModerationProvider>
    </MainContext.Provider>
  </AuthContext.Provider>
</BrowserRouter>);
