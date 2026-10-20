import MainSurfaceModal from '../../src/main/components/MainSurfaceModal.jsx';
import { Capacitor } from '@capacitor/core';
window.fixtureNativeSwipe = () => { Capacitor.isNativePlatform = () => true; };
import PostOpenView, { postOpenState } from '../../src/main/feed/PostOpenView.jsx';
import { MobileBottomSheet } from '../../src/main/mobile/MobileOverlayPrimitives.jsx';
import { useSwipeBack } from '../../src/main/mobile/swipeGestures.js';
import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import { MainContext } from '../../src/main/MainContext.jsx';
import UserModerationProvider from '../../src/main/moderation/UserModerationProvider.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import AppNoticeHost from '../../src/platform/AppNoticeHost.jsx';
import ShareSheetModal from '../../src/main/components/ShareSheetModal.jsx';
import SharedVersePostHost, { openSharedVersePost } from '../../src/main/components/SharedVersePostDialog.jsx';
import SharedPostCard from '../../src/main/messages/components/SharedPostCard.jsx';
import NativeSubmissionRows from '../../src/main/messages/components/NativeSubmissionRows.jsx';
import { verseTitlePresentation } from '../../src/main/utils/verseCardData.js';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/main/feed/feedBatch.css';
import '../../src/mobile/mobileExperience.css';

nativeSessionBoundary.reset(999);
window.calls = []; window.mode = 'success'; window.releaseShares = {}; window.shareOrder = []; window.friendFailures = []; window.access = 'member';
const packet = { packetId: 'fixture-9991', packetType: 'post', verse: { verseId: 999, verseKey: 'reader', recipeKey: 'reader', verseName: 'Fixture Reader' },
  content: { contentId: '9991', contentType: 'reader_post', authorUsername: 'fixture' },
  meta: { authorUserId: 880, createdAt: '2026-10-17T10:00:00Z' },
  payload: { text: 'Isolated post text', extra: { recipeContent: { title: 'Reader preview fixture', excerpt: 'An isolated native Reader excerpt.' } },
    stats: { likeCount: 2, commentCount: 3 }, actions: [{ key: 'like', endpoint: '/fixture/like', active: false }] } };
window.packet = packet;
window.setRecipe = recipe => { packet.verse.recipeKey=recipe; packet.verse.verseKey=recipe; packet.payload.extra.recipeContent.title=recipe+' title'; packet.payload.mediaPresentation={mediaItems:[{url:'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="purple"/></svg>'),kind:'image'}]}; };
window.titlePresentation = verseTitlePresentation;
const people = [{ userId: 881, username: 'alice', displayName: 'Alice' }, { userId: 882, username: 'bob', displayName: 'Bob' }, { userId: 883, username: 'closed', displayName: 'Closed DMs', canSend: false }, ...Array.from({ length: 14 }, (_, index) => ({ userId: 884 + index, username: `friend${index}`, displayName: `Friend ${index}` }))];
axios.get = async (url, config) => {
  window.calls.push({ method: 'get', url, params: config?.params });
  if (url.includes('/actions/')) throw { response: { status: window.mode === 'status-down' ? 503 : 404, data: { code: window.mode === 'status-down' ? 'operation_status_unavailable' : 'operation_not_found' } } };
  if (url.endsWith('/shared-post')) return { data: { access: window.access, readable: true, packet, canSelfJoin: window.canSelfJoin === true, join: { verseId: 999, verseType: 'reader' }, previewPath: '/main/fixture/preview' } };
  if (url.endsWith('/share-card')) return {data:{card:{verseId:'9991',name:'Anonymous Verse',memberCount:12,author:{kind:'anonymous',username:'username',displayName:'username',tappable:false},stats:{likeCount:2,commentCount:3,shareCount:4}}}};
  if (url.endsWith('/packet')) return { data: window.access === 'member' ? { access: 'member', packet } : window.access === 'locked' ? { access: 'locked' } : { access: 'joinable', readable: false, packet: null, verse: { name: 'Public fixture' }, join: { verseId: 999, verseType: 'reader' }, previewPath: '/main/fixture/preview' } };
  if (url.endsWith('/interactions')) return { data: { comments: [], pagination: {hasMore: false} } };
  if (url.includes('/recipients')) return { data: { query: config?.params?.q || '', friends: people, users: config?.params?.q ? people : [], hasMore: false } };
  return { data: {} };
};
axios.post = async (url, body, config) => {
  window.calls.push({ method: 'post', url, body, headers: config?.headers });
  if (url === '/fixture/like') { packet.payload.actions[0].active = !packet.payload.actions[0].active; return {data: {liked: packet.payload.actions[0].active}}; }
  if (url === '/rora/main/moderation/bug-report') return {status:201, data:{reportId:'fixture-only'}};
  if (url === '/rora/main/saved/toggle') { packet.meta.isSaved = !packet.meta.isSaved; return {data:{saved:packet.meta.isSaved}}; }
  if (url === '/rora/main/verses/join') { window.access = 'member'; return { status: 201, data: { joined: true } }; }
  if (url === '/rora/main/feed/share') {
    if (window.mode === 'held') await new Promise(resolve => { window.releaseShares[body.friendId] = resolve; });
    window.shareOrder.push(body.friendId);
    if (window.friendFailures.includes(body.friendId) || !['success', 'held'].includes(window.mode)) throw { response: { status: window.mode === 'denied' ? 403 : 503, data: { code: window.mode === 'denied' ? 'share_recipient_post_access_denied' : 'unavailable' } } };
    return { status: 200, data: { shared: true, committed: true, messageId: `isolated-${body.friendId}`, threadId: 'fixture-thread', deliveredToUserId: body.friendId, operationId: config.headers['Idempotency-Key'] } };
  }
  throw new Error(`No fixture mutation for ${url}`);
};
axios.put = async (url, body) => { window.calls.push({method:'put',url,body}); packet.meta.isSaved = body.saved; return {data:{saved:body.saved}}; };
function Fixture() {
  const [target, setTarget] = useState(null);
  const [focus, setFocus] = useState(false), [sheet, setSheet] = useState(false);
  const [modal, setModal] = useState(null);
  const page = useRef(null);
  useSwipeBack({element: page, onBack: () => { window.backs = (window.backs || 0) + 1; }});
  const [nativeShown, setNativeShown] = useState(false);
  const [nativeState, setNativeState] = useState('sending');
  const files = Array.from({length:5}, (_, i) => ({name:`fixture-${i}.png`,type:'image/png', previewUrl:'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="90" height="90"><rect width="90" height="90" fill="${['red','green','blue','purple','gray'][i]}"/></svg>`)}));
  const nativeRow = {id:'fixture-native-operation',kind:'native_message',state:nativeState,snapshot:{fields:{text:'Fixture caption'},files}};
  const base = { type: 'verse-post', id: '9991', packet, canonicalUrl: 'https://rorasocial.com/s/verse-post/9991', internalShare: { contentId: '9991', contentType: 'verse_post' } };
  return <div className={new URLSearchParams(location.search).has('settings') ? 'main-settings-shell is-phone-settings' : 'main-shell-root is-phone'} style={{ '--mobile-overlay-z': 2147483000, height: '100dvh', background: '#000', color: '#fff' }}>
    <section ref={page} id="swipe-page" style={{position:'absolute',inset:'100px 8px 80px',background:'#111'}}><span style={{position:'absolute',top:'50%'}}>Swipe page fixture</span></section>
    <button style={{position:'relative'}} id="ordinary" onClick={()=>setModal('Information')}>Ordinary modal</button>
    <button style={{position:'relative'}} id="delete" onClick={()=>setModal('Delete post')}>Destructive modal</button>
    <div style={{contain:'layout paint',transform:'translateZ(0)',height:1}}>
      <MainSurfaceModal open={Boolean(modal)} title={modal} onClose={()=>setModal(null)}>
        <label>Subject<input aria-label="Subject" /></label>
        <p style={{height:180}}>Scrollable support form</p>
        <textarea aria-label="Unsaved text" rows={5} />
      </MainSurfaceModal>
    </div>
    <button style={{position:'relative'}} id="focus" onClick={()=>setFocus(true)}>Open Joined renderer</button>
    <button style={{position:'relative'}} id="sheet" onClick={()=>setSheet(true)}>Open input sheet</button>
    {focus ? <PostOpenView state={postOpenState(packet)} onClose={()=>setFocus(false)} onShare={()=>setTarget(base)} onEnterVerse={()=>{}} /> : null}
    <MobileBottomSheet open={sheet} onClose={()=>setSheet(false)} title="Comment fixture" className="main-comments-sheet" containViewport expandable resizeWithHandle footer={<form><textarea aria-label="Comment fixture field" defaultValue=""/><button type="button">Send</button></form>}><p>Scrollable discussion</p></MobileBottomSheet>
    <button style={{position:'relative'}} id="post" onClick={() => setTarget(base)}>Share post</button>
    <button style={{position:'relative'}} id="aesthetic" onClick={() => setTarget({ ...base, packet: { ...packet, verse: { verseKey: 'aesthetics', verseName: 'Aesthetic Verse' }, meta: { ...packet.meta, fromFriend: true }, payload: { ...packet.payload, text: 'Aesthetic caption', mediaPresentation: { contentKind: 'image', mediaItems: [{ kind: 'image', url: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="#4a2d59"/><circle cx="150" cy="150" r="75" fill="#b89bc3"/></svg>'), width: 300, height: 300 }] } } } })}>Share Aesthetic</button>
    <button style={{position:'relative'}} id="verse" onClick={() => setTarget({ ...base, type: 'verse', packet: undefined, internalShare: { contentId: '999', contentType: 'verse' } })}>Share Verse</button>
    <button style={{position:'relative'}} id="profile" onClick={() => setTarget({ type: 'profile', id: '999', username: 'fixture', displayName: 'Fixture User', backgroundUrl: '', canonicalUrl: 'https://rorasocial.com/s/profile/fixture', internalShare: { contentId: '999', contentType: 'profile' } })}>Share profile</button>
    <button style={{position:'relative'}} id="member" onClick={() => openSharedVersePost({ contentType: 'verse_post', contentId: '9991' })}>Open post card</button>
    <button style={{position:'relative'}} id="native" onClick={() => setNativeShown(true)}>Native attachment fixture</button>
    <button style={{position:'relative'}} id="fail-native" onClick={() => setNativeState('unknown')}>Fail fixture</button>
    {nativeShown ? <NativeSubmissionRows entries={[{scope:'fixture',row:nativeRow}]} live={{fixture:{files,row:nativeRow}}}
      onRetry={() => {window.calls.push({method:'retry',id:nativeRow.id});setNativeState('sending');}} onCheck={() => {}} /> : null}
    <SharedPostCard threadId="991" messageId="992" sharedContent={{contentType:'verse_post',contentId:'9991'}} onOpenPost={()=>openSharedVersePost({contentType:'verse_post',contentId:'9991',threadId:'991',messageId:'992'})} />
    <ShareSheetModal open={Boolean(target)} target={target} onClose={() => setTarget(null)} />
    <SharedVersePostHost />
  </div>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{ user: { id: 999 } }}><MainContext.Provider value={{ user: { id: 999 } }}><UserModerationProvider><Fixture /></UserModerationProvider><AppNoticeHost /></MainContext.Provider></AuthContext.Provider></BrowserRouter>);
