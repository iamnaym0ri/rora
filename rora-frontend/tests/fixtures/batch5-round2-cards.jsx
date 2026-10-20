import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import { MainContext } from '../../src/main/MainContext.jsx';
import UserModerationProvider from '../../src/main/moderation/UserModerationProvider.jsx';
import ProfileVerseLibrary from '../../src/main/profileLibrary/ProfileVerseLibrary.jsx';
import VersePostPresentation from '../../src/main/profileLibrary/VersePostPresentation.jsx';
import SharedProfileCard from '../../src/main/components/SharedProfileCard.jsx';
import VersesSection from '../../src/main/sections/VersesSection.jsx';
import JoinedPostChrome from '../../src/main/feed/JoinedPostChrome.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import AppNoticeHost from '../../src/platform/AppNoticeHost.jsx';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/main/feed/feedBatch.css';
import '../../src/mobile/mobileExperience.css';
const noop = () => {}, user = { id: 999, username: 'fixture', name: 'Fixture Owner' };
const svg = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="500" height="350"><rect width="500" height="350" fill="#453659"/><circle cx="250" cy="175" r="100" fill="#887299"/></svg>');
const verse = { verseId: 999, name: 'Fixture Reader', slug: 'fixture-reader', recipeKey: 'reader', heroImageUrl: svg, tagline: 'A world of stories', visibility: 'public', stats: { memberCount: 12, likeCount: 2, commentCount: 6, shareCount: 4 }, publication: { audience: 'public', followsVerseVisibility: true, status: 'published' } };
const packet = { packetId: 'fixture-9991', packetType: 'post', verse: { verseId: 999, verseKey: 'reader', recipeKey: 'reader', verseName: 'Fixture Reader' }, content: { contentId: '9991', contentType: 'reader_post', authorUsername: 'fixture' }, meta: { authorUserId: 880 }, payload: { text: 'Isolated text', extra: { recipeContent: { title: 'Native Reader fixture', excerpt: 'Fixture excerpt' } }, stats: { likeCount: 2, commentCount: 3 }, actions: [{ key: 'like', endpoint: '/fixture/like', active: false }] } };
const joined = { verse_id: 999, verseId: 999, verseType: 'fixture-reader', verseKey: 'fixture-reader', slug: 'fixture-reader', title: 'Fixture Reader', name: 'Fixture Reader', template_key: 'reader', description: 'A world of stories', image: svg, recipe_key: 'reader', catalog_section: 'public', join_mode: 'public', isFavourite: false };
const outsider = { ...joined, verse_id: 1000, verseId: 1000, slug: 'other-reader', verseType: 'other-reader', verseKey: 'other-reader', name: 'Other Reader', title: 'Other Reader' };
nativeSessionBoundary.reset(999);
window.calls = []; window.failSetting = false; window.profileOpens = 0;
axios.get = async (url, config) => {
  window.calls.push({ method: 'get', url, params: config?.params });
  if (url === '/rora/main/verses/hub') return { data: { joined: [joined], directory: [joined, outsider], settingsContext: {} } };
  if (url === '/rora/main/verses/metadata') return { data: { metadata: {} } };
  if (url === '/rora/main/verses/likes') return { data: { likes: [] } };
  if (url === '/verses/mine') return { data: { owned: [{ ...joined, owner_user_id: 999, compiled_payload: { manifest: { recipe: { key: 'reader' }, identity: { name: verse.name }, showcase: { heroImageUrl: svg } } } }] } };
  if (url === '/verses/discover') return { data: { catalogVersion: 1, offset: 0, total: 2, nextOffset: null, verses: [joined, outsider].map(row=>({...row,library_shelves:['public','recipe:reader']})),libraryShelves:[{key:'public',title:'Public'},{key:'recipe:reader',title:'Reader Recipe Verses'}] } };
  if (url.endsWith('/comments')) return { data: { commentAccess: window.commentAccess || 'read_write', comments: Array.from({length: 6}, (_, i) => ({ id: 800+i, verseId: 999, userId: 888, body: `Fixture comment ${i+1}`, displayName: 'Reader', username: 'reader', createdAt: '2026-10-18T12:00:00Z' })) } };
  if (url.endsWith('/packet')) return { data: { access: 'member', packet } };
  if (url.includes('/recipients')) return { data: { query: config?.params?.q || '', friends: [], users: [], hasMore: false } };
  return { data: {} };
};
axios.patch = async (url, body) => {
  window.calls.push({ method: 'patch', url, body });
  if (window.failSetting) throw { response: { status: 503 } };
  return { data: { publication: { ...verse.publication, ...body, followsVerseVisibility: body.audience === 'inherit' } } };
};
axios.post = async (url, body) => {
  window.calls.push({ method: 'post', url, body });
  if (url === '/rora/main/verses/favourite') return { data: { favourite: body.favourite, settings: { favouriteVerseIds: body.favourite ? [999] : [] } } };
  throw Error('No real mutations in fixture');
};
function Fixture() {
  const [view, setView] = useState('profile'), [verseBrowseMode, setVerseBrowseMode] = useState(false);
  const [hidden, setHidden] = useState(false);
  const main = { user, verseBrowseMode, setVerseBrowseMode, toggleVerseBrowseMode: () => setVerseBrowseMode(v => !v), verseBrowseSearch: '', clearVerseHubIntent: noop, setVerseSearchScope: noop, setVerseShellBackground: noop, setVerseSettingsOpen: noop, setVerseTopbarLabel: noop, openProfileForUser: noop, openProfileByUsername: noop };
  return <MainContext.Provider value={main}><UserModerationProvider><main className="main-shell-root is-phone" style={{ minHeight:'100vh',background:'#000',color:'#fff' }}>
    <nav>{['profile','saved','hub','dm','platform','reports'].map(key => <button id={key} key={key} onClick={() => { setHidden(false); setView(key); }}>{key}</button>)}</nav>
    {view === 'hub' ? <VersesSection /> : view === 'dm' ? <SharedProfileCard profile={{username:'fixture',displayName:'Fixture Owner',profilePicture:svg,bannerPicture:svg,canOpenProfile:true}} onOpen={() => window.profileOpens++} />
      : view === 'platform' ? <div className="main-profile-card-placement"><VersePostPresentation verse={{...verse,is_predefined:true}} packet={packet} shared /></div>
      : view === 'reports' ? ['aesthetic','reader','showcase','channel_hub','own','missing'].map(kind => <div key={kind} data-report-case={kind} style={{height:120}}><JoinedPostChrome packet={{...packet,verse:{...packet.verse,recipeKey:kind},content:{...packet.content,contentId:kind === 'missing' ? null : packet.content.contentId},meta:{authorUserId:kind === 'own' ? 999 : 880}}} onSave={noop}><p>{kind}</p></JoinedPostChrome></div>)
      : <section className="main-profile-section is-phone-profile"><ProfileVerseLibrary mode={view === 'saved' ? 'saved' : 'content'}
        verses={hidden ? [] : [verse]} viewer={user} owner={{...user,profilePicture:svg}} onVerseHidden={() => setHidden(true)}
        savedItems={[{id:'saved-fixture',contentId:'9991',contentType:'reader_post',sourceVerseKey:'reader',mediaSnapshot:{packet}}]} /></section>}
  </main><AppNoticeHost /></UserModerationProvider></MainContext.Provider>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{user,loading:false}}><Fixture /></AuthContext.Provider></BrowserRouter>);
