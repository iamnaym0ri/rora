import MainInboxOverlay from '../../src/main/components/MainInboxOverlay.jsx';
import { MainSupportProvider } from '../../src/main/support/MainSupportContext.jsx';
import VerseEngagementHost from '../../src/main/engagement/VerseEngagementHost.jsx';
import { VerseCommentsSetting, AnonymousAuthorEditor } from '../../src/main/engagement/VerseOwnerControls.jsx';
import MainInboxItem from '../../src/main/components/MainInboxItem.jsx';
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
import '../../src/verses/identityFonts.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/main/feed/feedBatch.css';
import '../../src/mobile/mobileExperience.css';
const noop = () => {}, user = { id: 999, username: 'fixture', name: 'Fixture Owner' };
const svg = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="500" height="350"><rect width="500" height="350" fill="#453659"/><circle cx="250" cy="175" r="100" fill="#887299"/></svg>');
const verse = { verseId: 999, name: 'My-Library', slug: 'fixture-reader', recipeKey: 'reader', heroImageUrl: svg, tagline: 'A world of stories', visibility: 'public', stats: { memberCount: 12, likeCount: 2, commentCount: 6, shareCount: 4 }, publication: { audience: 'public', followsVerseVisibility: true, status: 'published' } };
const packet = { packetId: 'fixture-9991', packetType: 'post', verse: { verseId: 999, verseKey: 'reader', recipeKey: 'reader', verseName: 'Fixture Reader' }, content: { contentId: '9991', contentType: 'reader_post', authorUsername: 'fixture' }, meta: { authorUserId: 880 }, payload: { text: 'Isolated text', extra: { recipeContent: { title: 'Native Reader fixture', excerpt: 'Fixture excerpt' } }, stats: { likeCount: 2, commentCount: 3 }, actions: [{ key: 'like', endpoint: '/fixture/like', active: false }] } };
const joined = { verse_id: 999, verseId: 999, verseType: 'fixture-reader', verseKey: 'fixture-reader', slug: 'fixture-reader', title: 'My-Library', name: 'My-Library', template_key: 'reader', identity: { nativeFontFamily: 'Georgia' }, description: 'A world of stories with a long description that must stay on a single line without changing the card size or floating its bottom row', image: svg, recipe_key: 'reader', catalog_section: 'public', join_mode: 'public', isFavourite: false };
const outsider = { ...joined, verse_id: 1000, verseId: 1000, slug: 'other-reader', verseType: 'other-reader', verseKey: 'other-reader', name: 'Other Reader', title: 'Other Reader', description: '', identity: null };
const aesthetic = { verse_id: 1, verseId: 1, verseType: 'aesthetics', slug: 'aesthetics', name: 'Aesthetics Verse', template_key: 'aesthetics', is_predefined: true, catalog_generation: 'predefined', catalog_section: 'public', join_mode: 'public', image: svg };
const tech = { ...aesthetic, verse_id: 2, verseId: 2, slug: 'tech', verseType: 'tech', template_key: 'tech', name: 'Tech Verse' };
// Match predefined server identities: no compiled font override. This exercises
// Main's class fallback against the same identity token as the native runtime.
const predefinedOnly = new URLSearchParams(window.location.search).has('predefined');
const predefined = ['aesthetics', 'tech', 'anime', 'car'].map((key, index) => ({
  ...aesthetic, verse_id: index + 1, verseId: index + 1, slug: key, verseType: key,
  template_key: key, name: key === 'aesthetics' ? 'Aesthetic' : `${key[0].toUpperCase()}${key.slice(1)}`,
  identity: { name: key === 'aesthetics' ? 'Aesthetic' : `${key[0].toUpperCase()}${key.slice(1)}`, nativeFontFamily: null, fontClass: `verse-font-${key}` },
}));
window.favourite = false;
nativeSessionBoundary.reset(999);
window.calls = []; window.failSetting = false; window.profileOpens = 0; window.uploadCalls = 0;
window.settings = { verseId:999, commentsMembersOnly:false, anonymousAuthor:{name:'Night Owl',picture:null,displayedName:'Night Owl',editable:true}, pendingPicture:null };
window.stats = { ...verse.stats, viewerLiked:false }; window.pictureReleased = false;
window.packet = packet;
const engagement = id => ({verseId:Number(id),slug:id==='999'?'fixture-reader':'other-reader',
  ...(predefinedOnly ? predefined.find(row => row.verseId === Number(id)) : {}), stats:window.stats,
  viewer:{canLike:true,canShare:true,everJoined:id==='999',commentAccess:window.commentAccess||'read_write'},author:{kind:'anonymous',displayName:'Night Owl',username:'Night Owl',tappable:false}});

axios.get = async (url, config) => {
  window.calls.push({ method: 'get', url, params: config?.params });
  if (url === '/rora/main/verses/engagement') return {data:{items:config.params.ids.split(',').map(engagement)}};
  if (url.endsWith('/engagement-settings')) return {data:structuredClone(window.settings)};
  if (url.endsWith('/share-card')) return {data:{card:{...verse,verseId:Number(url.split('/').at(-2)),memberCount:12,stats:window.stats,author:engagement('999').author}}};
  if (url === '/rora/main/verses/hub') return { data: { joined: predefinedOnly ? predefined : [{ ...joined, isFavourite: window.favourite }, aesthetic, tech], directory: predefinedOnly ? predefined : [joined, outsider, aesthetic, tech], settingsContext: {} } };
  if (url === '/rora/main/verses/metadata') return { data: { metadata: {} } };
  if (url === '/rora/main/verses/likes') return { data: { likes: [] } };
  if (url === '/verses/mine') return { data: { owned: [{ ...joined, isFavourite: window.favourite, owner_user_id: 999, compiled_payload: { manifest: { recipe: { key: 'reader' }, identity: { name: verse.name }, showcase: { heroImageUrl: svg } } } }] } };
  if (url === '/verses/discover') return { data: { catalogVersion: 1, offset: 0, total: 4, nextOffset: null, verses: (predefinedOnly ? predefined : [{ ...joined, isFavourite: window.favourite }, outsider, aesthetic, tech]).map(row=>({...row,library_shelves:['public','recipe:reader']})),libraryShelves:[{key:'public',title:'Public'},{key:'recipe:reader',title:'Reader Recipe Verses'}] } };
  if (url.endsWith('/comments')) return { data: { commentAccess: window.commentAccess || 'read_write', comments: window.commentAccess === 'counts_only' ? [] : Array.from({length: 6}, (_, i) => ({ id: 800+i, verseId: 999, userId: 888, body: `Fixture comment ${i+1}`, displayName: 'Reader', username: 'reader', createdAt: '2026-10-18T12:00:00Z' })) } };
  if (url.endsWith('/packet')) return { data: { access: 'member', packet } };
  if (url.includes('/recipients')) return { data: { query: config?.params?.q || '', friends: [], users: [], hasMore: false } };
  return { data: {} };
};
axios.patch = async (url, body) => {
  window.calls.push({ method: 'patch', url, body });
  if (window.failSetting) throw { response: { status: 503 } };
  if (url.endsWith('/engagement-settings')) {
    if ('commentsMembersOnly' in body) window.settings.commentsMembersOnly = body.commentsMembersOnly;
    if ('anonymousName' in body) window.settings.anonymousAuthor.name = body.anonymousName;
    if (body.removeAnonymousPicture) window.settings.anonymousAuthor.picture = null;
    return {data:structuredClone(window.settings)};
  }
  return { data: { publication: { ...verse.publication, ...body, followsVerseVisibility: body.audience === 'inherit' } } };
};
axios.post = async (url, body) => {
  window.calls.push({ method: 'post', url, body });
  if (url.endsWith('/anonymous-author/picture')) { window.uploadCalls++; window.settings.pendingPicture = {state:'pending_review',url:'/private-unreleased-must-not-display.png'}; return {status:202,data:structuredClone(window.settings)}; }
  if (url.endsWith('/like')) { window.stats.viewerLiked=!window.stats.viewerLiked;window.stats.likeCount+=window.stats.viewerLiked?1:-1; return {data:{liked:window.stats.viewerLiked,likeCount:window.stats.likeCount}}; }
  if (url === '/rora/main/feed/share/external') {window.stats.shareCount++;return {data:{recorded:true}};}
  if (url === '/rora/main/verses/favourite') { window.favourite = body.favourited; return { data: { favourited: body.favourited, favouriteVerseOrder: body.favourited ? ['verse:999'] : [] } }; }
  throw Error('No real mutations in fixture');
};
function Fixture() {
  const [view, setView] = useState('hub'), [verseBrowseMode, setVerseBrowseMode] = useState(false);
  const [hidden, setHidden] = useState(false);
  const main = { user, verseBrowseMode, setVerseBrowseMode, toggleVerseBrowseMode: () => setVerseBrowseMode(v => !v), verseBrowseSearch: '', clearVerseHubIntent: noop, setVerseSearchScope: noop, setVerseShellBackground: noop, setVerseSettingsOpen: noop, setVerseTopbarLabel: noop, openProfileForUser: noop, openProfileByUsername: noop };
  window.fixtureView=setView; window.fixtureBrowse=setVerseBrowseMode;
  return <MainContext.Provider value={main}><UserModerationProvider><MainSupportProvider activeSection="verses"><main className={window.innerWidth < 600 ? 'main-shell-root is-phone' : 'main-shell-root'} style={{ minHeight:'100vh',background:'#000',color:'#fff' }}>
    <nav>{['profile','saved','hub','dm','platform','reports','settings','inbox','empty-inbox'].map(key => <button id={key} key={key} onClick={() => { setHidden(false); setView(key); }}>{key}</button>)}</nav>
    {view === 'empty-inbox' ? <MainInboxOverlay open filter="all" events={[]} hasMore mobileMode onClose={()=>setView('profile')} onLoadMore={()=>window.loadedMore=(window.loadedMore||0)+1} /> : view === 'settings' ? <section className="settings-fixture"><div id="profile-setting"><VerseCommentsSetting verseId={999} /></div><div id="verse-setting"><VerseCommentsSetting verseId={999} /></div><AnonymousAuthorEditor verseId={999} editable /><AnonymousAuthorEditor verseId={1000} editable={false} /></section>
      : view === 'inbox' ? <MainInboxItem event={{id:888,event_type:'verse_comment_reply',identityState:'anonymous',actor_id:null,actor_username:'Night Owl',actor_display_name:'Night Owl',message:'Night Owl replied',navTarget:{route:'verse_card',verseId:999}}} onOpenActor={()=>window.profileOpens++} onOpen={()=>{}} />
      : view === 'hub' ? <VersesSection /> : view === 'dm' ? <SharedProfileCard profile={{username:'fixture',displayName:'Fixture Owner',profilePicture:svg,bannerPicture:svg,canOpenProfile:true}} onOpen={() => window.profileOpens++} />
      : view === 'platform' ? <div className="main-profile-card-placement"><VersePostPresentation verse={{...verse,is_predefined:true}} packet={packet} shared /></div>
      : view === 'reports' ? ['aesthetic','reader','showcase','channel_hub','own','missing'].map(kind => <div key={kind} data-report-case={kind} style={{height:120}}><JoinedPostChrome packet={{...packet,verse:{...packet.verse,recipeKey:kind},content:{...packet.content,contentId:kind === 'missing' ? null : packet.content.contentId},meta:{authorUserId:kind === 'own' ? 999 : 880}}} onSave={noop}><p>{kind}</p></JoinedPostChrome></div>)
      : <section className="main-profile-section is-phone-profile"><ProfileVerseLibrary mode={view === 'saved' ? 'saved' : 'content'}
        verses={hidden ? [] : [verse]} viewer={user} owner={{...user,profilePicture:svg}} onVerseHidden={() => setHidden(true)}
        savedItems={[{id:'saved-fixture',contentId:'9991',contentType:'reader_post',sourceVerseKey:'reader',mediaSnapshot:{packet}}]} /></section>}
  <VerseEngagementHost /></main><AppNoticeHost /></MainSupportProvider></UserModerationProvider></MainContext.Provider>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{user,loading:false}}><Fixture /></AuthContext.Provider></BrowserRouter>);

